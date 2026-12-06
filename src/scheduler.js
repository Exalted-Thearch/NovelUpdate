import cron from 'node-cron';
import { rescrapeBatch } from './detailScraper.js';
import { migrate } from './migrate.js';
import db from './db.js';
import logger from './logger.js';

async function getSlugsWithStatus(statuses) {
  const query = `SELECT slug FROM novels WHERE status IN (${statuses.map(() => '?').join(',')})`;
  const rows = db.prepare(query).all(...statuses);
  return rows.map(r => r.slug);
}

// Weekly — Ongoing + Unknown novels
cron.schedule('0 3 * * 0', async () => {
  logger.info('[CRON] Weekly re-scrape: Ongoing + Unknown started.');
  try {
    const slugs = await getSlugsWithStatus(['Ongoing', 'Unknown']);
    if (slugs.length > 0) {
      await rescrapeBatch(slugs);
      await migrate(slugs);
    }
  } catch (err) {
    logger.error('[CRON] Weekly re-scrape failed:', err);
  }
});

// Monthly — Hiatus novels
cron.schedule('0 4 1 * *', async () => {
  logger.info('[CRON] Monthly re-scrape: Hiatus started.');
  try {
    const slugs = await getSlugsWithStatus(['Hiatus']);
    if (slugs.length > 0) {
      await rescrapeBatch(slugs);
      await migrate(slugs);
    }
  } catch (err) {
    logger.error('[CRON] Monthly re-scrape failed:', err);
  }
});

logger.info('Scheduler started. Crons are active.');
