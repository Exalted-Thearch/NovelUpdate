import Database from 'better-sqlite3';
import path from 'path';

console.log('Opening database...');
const db = new Database(path.resolve(process.cwd(), 'progress.db'));

// CRITICAL: We must enable WAL mode on this connection to read the .db-wal file!
db.pragma('journal_mode = WAL');

// Force a manual WAL checkpoint to merge the -wal file into the main .db file
console.log('Forcing SQLite WAL checkpoint...');
db.pragma('wal_checkpoint(TRUNCATE)');

const count = db.prepare('SELECT count(*) as count FROM novels').get();
console.log(`\nSuccess! Your database is now synced.`);
console.log(`Total scraped novels in your database: ${count.count}`);

const progress = db.prepare("SELECT value FROM scrape_progress WHERE key = 'last_index_page'").get();
console.log(`Last scraped page: ${progress ? progress.value : 'None'}`);

console.log('\n--- SAMPLE DATA (FIRST 3 NOVELS) ---');
const sampleNovels = db.prepare('SELECT * FROM novels LIMIT 3').all();
console.log(JSON.stringify(sampleNovels, null, 2));
console.log('------------------------------------\n');

db.close();
console.log('Database successfully closed and synchronized!');
