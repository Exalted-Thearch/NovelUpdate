import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { sleep } from './utils.js';
import logger from './logger.js';

puppeteer.use(StealthPlugin());

let globalBrowser = null;
let browserLaunchPromise = null;

export class ChallengeError extends Error {}

export async function initBrowser() {
  if (globalBrowser) return globalBrowser;
  if (!browserLaunchPromise) {
    browserLaunchPromise = puppeteer.launch({
      headless: false,
      channel: 'chrome',
      userDataDir: './chrome_data',
      defaultViewport: null,
      args: ['--window-size=1280,900'],
    }).then(browser => {
      globalBrowser = browser;
      browserLaunchPromise = null;
      return browser;
    }).catch(err => {
      browserLaunchPromise = null;
      throw err;
    });
  }
  return browserLaunchPromise;
}

export async function closeBrowser() {
  if (browserLaunchPromise) {
    await browserLaunchPromise.catch(() => {});
  }
  if (globalBrowser) {
    await globalBrowser.close().catch(() => {});
    globalBrowser = null;
  }
}

async function waitForChallengeToClear(page, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const title = await page.title().catch(() => '');
    if (!/just a moment|attention required/i.test(title)) return true;
    await sleep(1000);
  }
  return false;
}

export async function fetchPage(url, _proxies, retries = 2) {
  if (!globalBrowser) await initBrowser();

  for (let i = 0; i < retries; i++) {
    let page = null;
    try {
      page = await globalBrowser.newPage();
      page.setDefaultNavigationTimeout(30000);

      const response = await page.goto(url, { waitUntil: 'domcontentloaded' });

      if (response && response.status() === 429) {
        throw new ChallengeError(`Rate limited by server (HTTP 429)`);
      }

      if (!(await waitForChallengeToClear(page))) {
        const status = response ? response.status() : 'unknown';
        throw new ChallengeError(`Challenge not cleared (HTTP ${status})`);
      }

      await page.waitForSelector('.search_main_box_nu, .w-blog-content', { timeout: 15000 });

      const html = await page.content();
      await page.close();
      return html;
    } catch (err) {
      if (page) await page.close().catch(() => {});
      logger.debug(`Puppeteer error fetching ${url}: ${err.message}`);
      if (i === retries - 1) throw err;
      await sleep(10000 + Math.random() * 10000);
    }
  }
}
