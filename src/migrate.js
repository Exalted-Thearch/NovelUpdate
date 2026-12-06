import { MongoClient } from 'mongodb';
import db from './db.js';
import logger from './logger.js';
import dotenv from 'dotenv';

dotenv.config();

const BATCH = 500;

function getCacheTTL(status) {
  switch (status) {
    case 'Ongoing':   return 7  * 24 * 60 * 60 * 1000;  // 7 days
    case 'Hiatus':    return 30 * 24 * 60 * 60 * 1000;  // 30 days
    case 'Completed': return 365 * 24 * 60 * 60 * 1000; // 1 year
    case 'Dropped':   return 365 * 24 * 60 * 60 * 1000; // 1 year
    default:          return 7  * 24 * 60 * 60 * 1000;  // 7 days
  }
}

export async function migrate(slugFilter = null) {
  if (!process.env.MONGO_URI) {
    logger.error('MONGO_URI is not set in .env');
    return;
  }

  const client = new MongoClient(process.env.MONGO_URI);
  try {
    await client.connect();
    const mongo = client.db('novelupdates');

    // --- Migrate novels_index ---
    logger.info('Starting migration of novels_index...');
    const indexRows = slugFilter
      ? db.prepare(`SELECT * FROM novels WHERE slug IN (${slugFilter.map(() => '?').join(',')})`).all(...slugFilter)
      : db.prepare('SELECT * FROM novels').all();

    for (let i = 0; i < indexRows.length; i += BATCH) {
      const batch = indexRows.slice(i, i + BATCH);
      const ops = batch.map(row => ({
        updateOne: {
          filter: { slug: row.slug },
          update: {
            $set: {
              slug:        row.slug,
              title:       row.title,
              url:         row.url,
              status:      row.status,
              language:    row.language,
              type:        row.type,
              releaseYear: row.release_year,
              updatedAt:   new Date(),
            }
          },
          upsert: true
        }
      }));
      await mongo.collection('novels_index').bulkWrite(ops);
      logger.info(`[INDEX] Migrated ${Math.min(i + BATCH, indexRows.length)}/${indexRows.length}`);
    }

    // --- Migrate novel_details ---
    logger.info('Starting migration of novel_details...');
    const detailRows = slugFilter
      ? db.prepare(`SELECT * FROM novel_details WHERE slug IN (${slugFilter.map(() => '?').join(',')})`).all(...slugFilter)
      : db.prepare('SELECT * FROM novel_details').all();

    for (let i = 0; i < detailRows.length; i += BATCH) {
      const batch = detailRows.slice(i, i + BATCH);
      const ops = batch.map(row => ({
        updateOne: {
          filter: { slug: row.slug },
          update: {
            $set: {
              slug:               row.slug,
              title:              row.title,
              cover:              row.cover,
              description:        row.description,
              aliases:            JSON.parse(row.aliases || '[]'),
              genres:             JSON.parse(row.genres  || '[]'),
              tags:               JSON.parse(row.tags    || '[]'),
              author:             row.author,
              status:             row.status,
              type:               row.type,
              language:           row.language,
              originalPublishers: JSON.parse(row.original_publishers || '[]'),
              englishPublishers:  JSON.parse(row.english_publishers  || '[]'),
              totalChapters:      row.total_chapters,
              releaseYear:        row.release_year,
              nuUrl:              row.nu_url,
              cachedAt:           new Date(Date.now() + getCacheTTL(row.status)),
            }
          },
          upsert: true
        }
      }));
      await mongo.collection('novels_detail').bulkWrite(ops);
      logger.info(`[DETAIL] Migrated ${Math.min(i + BATCH, detailRows.length)}/${detailRows.length}`);
    }

  } catch (err) {
    logger.error('Error during migration:', err);
  } finally {
    await client.close();
    logger.info('[MIGRATE] Migration process complete.');
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname || process.argv[1] === import.meta.filename) {
  migrate().catch(err => {
    logger.error('Fatal error in migrate:', err);
    process.exit(1);
  });
}
