import Database from 'better-sqlite3';
import path from 'path';

console.log('Opening database...');
const db = new Database(path.resolve(process.cwd(), 'progress.db'));
db.pragma('journal_mode = WAL');

console.log('Clearing old data from tables...');
db.prepare('DELETE FROM novels').run();
db.prepare('DELETE FROM novel_details').run();
db.prepare('DELETE FROM scrape_progress').run();

// Run a vacuum to physically free up the disk space and shrink the file size back down
console.log('Running VACUUM to shrink database...');
db.exec('VACUUM;');

db.close();
console.log('Database successfully wiped! You are ready to start completely fresh.');
