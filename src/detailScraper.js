import { fetchPage, initBrowser, closeBrowser, ChallengeError } from './fetcher.js';
import { parseDetailPage } from './parser.js';
import db from './db.js';
import logger from './logger.js';
import { sleep } from './utils.js';
import PQueue from 'p-queue';

const MAX_CONSECUTIVE_CHALLENGES = 3;

export async function rescrapeBatch(slugsFilter = null) {
  const queue = new PQueue({ concurrency: 1 });

  await initBrowser();

  const query = slugsFilter
    ? `SELECT slug, url FROM novels WHERE slug IN (${slugsFilter.map(() => '?').join(',')})`
    : `SELECT slug, url FROM novels WHERE detail_scraped = 0`;

  const rows = slugsFilter
    ? db.prepare(query).all(...slugsFilter)
    : db.prepare(query).all();

  logger.info(`Found ${rows.length} novels to scrape details for.`);

  const insertDetail = db.prepare(`
    INSERT INTO novel_details (
      slug, title, cover, description, aliases, genres, tags,
      author, status, type, language,
      original_publishers, english_publishers,
      total_chapters, release_year, nu_url, cached_at
    ) VALUES (
      @slug, @title, @cover, @description, @aliases, @genres, @tags,
      @author, @status, @type, @language,
      @original_publishers, @english_publishers,
      @total_chapters, @release_year, @nu_url, @cached_at
    )
    ON CONFLICT(slug) DO UPDATE SET
      title = @title, cover = @cover, description = @description,
      aliases = @aliases, genres = @genres, tags = @tags,
      author = @author, status = @status,
      type = @type, language = @language,
      original_publishers = @original_publishers,
      english_publishers = @english_publishers,
      total_chapters = @total_chapters, release_year = @release_year,
      nu_url = @nu_url, cached_at = @cached_at
  `);

  const markScraped = db.prepare(`UPDATE novels SET detail_scraped = 1, scraped_at = ? WHERE slug = ?`);
  const saveProgress = db.prepare(`
    INSERT INTO scrape_progress (key, value) VALUES ('last_detail_slug', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);

  let count = 0;
  let consecutiveChallenges = 0;
  let circuitBroken = false;

  for (const { slug, url } of rows) {
    queue.add(async () => {
      if (circuitBroken) return;
      try {
        const fullUrl = url.startsWith('http') ? url : `https://www.novelupdates.com/series/${slug}/`;
        const html = await fetchPage(fullUrl, []);
        if (!html) throw new Error('No HTML returned');

        const detail = parseDetailPage(html, slug, fullUrl);

        const saveTx = db.transaction(() => {
          insertDetail.run(detail);
          markScraped.run(Date.now(), slug);
          saveProgress.run(slug);
        });
        saveTx();

        consecutiveChallenges = 0;
        count++;
        if (count % 50 === 0) {
          logger.info(`Scraped details: ${count}/${rows.length}`);
        }
      } catch (err) {
        logger.error(`Error scraping detail for ${slug}: ${err.message}`);
        if (err instanceof ChallengeError) {
          consecutiveChallenges++;
          if (consecutiveChallenges >= MAX_CONSECUTIVE_CHALLENGES) {
            circuitBroken = true;
            logger.error(`Circuit breaker triggered after ${consecutiveChallenges} consecutive challenges. Stopping batch.`);
            queue.clear();
            return;
          }
        }
      } finally {
        if (!circuitBroken) {
          await sleep(3000 + Math.random() * 5000);
        }
      }
    });
  }

  await queue.onIdle();
  await closeBrowser();
  logger.info(`Finished scraping details. Total successful: ${count}/${rows.length}`);
}

async function main() {
  await rescrapeBatch();
}

if (process.argv[1] === new URL(import.meta.url).pathname || process.argv[1] === import.meta.filename) {
  main().catch(err => {
    logger.error('Fatal error in detail scraper:', err);
    process.exit(1);
  });
}
