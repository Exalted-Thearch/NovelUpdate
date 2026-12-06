import { loadProxies, validateProxies } from './proxies.js';
import { fetchPage, initBrowser, closeBrowser } from './fetcher.js';
import { parseIndexPage } from './parser.js';
import db from './db.js';
import logger from './logger.js';
import { sleep } from './utils.js';
import PQueue from 'p-queue';

async function main() {
  // Bypassing proxy validation since we are using the local home IP
  const proxies = [];

  const queue = new PQueue({ concurrency: 2 }); // Dropped concurrency to 2 to be safe on home IP

  logger.info("Initializing background browser...");
  await initBrowser();

  const startPage = parseInt(db.prepare("SELECT value FROM scrape_progress WHERE key = 'last_index_page'").get()?.value || '1', 10);
  
  // Need a mechanism to detect last page, or just loop until empty
  let page = startPage;
  let emptyPages = 0;
  let consecutiveErrors = 0;

  const insertNovel = db.prepare(`
    INSERT INTO novels (slug, title, url, status, language, type, release_year)
    VALUES (@slug, @title, @url, @status, @language, @type, @release_year)
    ON CONFLICT(slug) DO UPDATE SET
      title = @title,
      url = @url,
      status = @status,
      language = @language,
      type = @type,
      release_year = @release_year
  `);

  const saveProgress = db.prepare(`
    INSERT INTO scrape_progress (key, value)
    VALUES ('last_index_page', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);

  while (emptyPages < 3 && page <= 100) {
    // URL updated to sort by Highest Rated (srate) in Descending order (desc)
    const url = `https://www.novelupdates.com/series-finder/?sf=1&sh=&sgt=all&st=1&sort=srate&order=desc&pg=${page}`;
    const currentPage = page;
    
    queue.add(async () => {
      logger.info(`Fetching index page ${currentPage}...`);
      try {
        const html = await fetchPage(url, proxies);
        if (!html) throw new Error('No HTML returned');

        const novels = parseIndexPage(html);
        if (novels.length === 0) {
          logger.warn(`Page ${currentPage} returned 0 novels.`);
          emptyPages++;
          return;
        }

        emptyPages = 0; // reset
        
        const insertMany = db.transaction((novels) => {
          for (const novel of novels) {
            insertNovel.run({
              ...novel,
              release_year: null // Index page doesn't have release year accurately in the search box typically
            });
          }
        });

        insertMany(novels);
        logger.info(`Saved ${novels.length} novels from page ${currentPage}.`);
        saveProgress.run(currentPage.toString());
        consecutiveErrors = 0; // reset on success
      } catch (err) {
        logger.error(`Error processing page ${currentPage}: ${err.message}`);
        consecutiveErrors++;
        if (consecutiveErrors >= 5) {
          logger.error('Too many consecutive proxy errors. Exiting to prevent skipping pages indefinitely.');
          process.exit(1);
        }
      }
    });

    page++;
    if (queue.size > 20) {
      await queue.onEmpty(); // Backpressure
    }
    await sleep(200); // small delay to stagger requests
  }

  await queue.onIdle();
  await closeBrowser();
  logger.info('Index scraping complete.');
}

main().catch(err => {
  logger.error('Fatal error in index scraper:', err);
  process.exit(1);
});
