import Database from 'better-sqlite3';
import logger from './logger.js';

const db = new Database('progress.db');
db.pragma('journal_mode = WAL');

logger.info('Initializing SQLite Database...');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS novels (
    slug           TEXT PRIMARY KEY,
    title          TEXT NOT NULL,
    url            TEXT NOT NULL,
    status         TEXT DEFAULT 'Unknown',
    language       TEXT,
    type           TEXT,
    release_year   TEXT,
    index_scraped  INTEGER DEFAULT 0,
    detail_scraped INTEGER DEFAULT 0,
    scraped_at     INTEGER
  );

  CREATE TABLE IF NOT EXISTS novel_details (
    slug                TEXT PRIMARY KEY,
    title               TEXT,
    cover               TEXT,
    description         TEXT,
    aliases             TEXT,
    genres              TEXT,
    tags                TEXT,
    author              TEXT,
    status              TEXT,
    type                TEXT,
    language            TEXT,
    original_publishers TEXT,
    english_publishers  TEXT,
    total_chapters      TEXT,
    release_year        TEXT,
    nu_url              TEXT,
    cached_at           INTEGER
  );

  CREATE TABLE IF NOT EXISTS scrape_progress (
    key   TEXT PRIMARY KEY,
    value TEXT
  );
`);

export default db;
