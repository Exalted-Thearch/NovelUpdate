# NovelUpdates Scraper

This is a standalone scraper project to extract series from NovelUpdates, stage them in a local SQLite database (`progress.db`), and migrate them into MongoDB Atlas for a separate bot/application to consume.

## Setup

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Configuration:**
   - Copy `.env.example` to `.env` and provide your `MONGO_URI`.
   - Populate `proxies.txt` with HTTP/HTTPS/SOCKS5 proxies (one per line). Free proxies will be validated automatically.
   - If using TOR for reliable IP rotation, ensure the TOR service is running locally on port 9050.

## Workflow Execution

### 1. Index Scrape
Scrapes the master series list to build the baseline SQLite `novels` table.
```bash
npm run index
```

### 2. Detail Scrape
Iterates through all series missing detail information, fetches their specific pages, and stores results in the SQLite `novel_details` table. Uses `p-queue` for concurrency control.
```bash
npm run detail
```

### 3. Migration
Pushes data from the staging SQLite tables into MongoDB `novels_index` and `novels_detail` collections.
```bash
npm run migrate
```

### 4. Scheduler
Runs a `node-cron` instance in the background to automatically re-scrape "Ongoing" and "Unknown" series weekly, and "Hiatus" series monthly.
```bash
npm run schedule
```

## Optional Python bridge smoke test

The optional local bridge verifies Node.js-to-Python HTTP communication without
changing the scraper's browser flow or contacting NovelUpdates.

1. Start the mock service: `python tools/turnstile-bridge/mock_service.py`
2. In another terminal, run: `npm run test:turnstile-bridge`

See [tools/turnstile-bridge/README.md](tools/turnstile-bridge/README.md) for details.
This mock does not solve challenges or produce Turnstile tokens.


## Turnstile integration status

The bridge is currently a **connectivity smoke test only**. It is not a CAPTCHA
solver and is not called by `fetchPage()`, `indexScraper.js`, or
`detailScraper.js`. Keep it that way unless a separately authorised,
controlled test environment is available.

The upstream [Theyka/Turnstile-Solver](https://github.com/Theyka/Turnstile-Solver)
repository is licensed CC BY-NC 4.0. Its code is restricted to non-commercial
use under that license, so do not vendor, modify, or deploy it for a commercial
workflow without separate permission from the copyright holder. The project
also uses browser automation to obtain challenge tokens; that is not a
reliable or supported replacement for a site's normal access path.

For testing a Turnstile integration on a site you control, use Cloudflare's
official [dummy test sitekeys and secret keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
They provide deterministic pass/fail behavior without attempting to solve a
real challenge. Never use test credentials in production.

The bridge should remain bound to localhost, should not expose an unauthenticated
API on a public interface, and must not log or persist challenge tokens.
