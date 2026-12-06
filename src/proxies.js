import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import logger from './logger.js';
import PQueue from 'p-queue';
import net from 'net';

const blacklist = new Map(); // proxy -> timestamp

export function loadProxies() {
  try {
    const proxyFile = path.resolve(process.cwd(), 'proxies.txt');
    if (!fs.existsSync(proxyFile)) return [];
    const content = fs.readFileSync(proxyFile, 'utf-8');
    return content.split('\n').map(line => line.trim()).filter(Boolean);
  } catch (err) {
    logger.warn('Failed to load proxies.txt');
    return [];
  }
}

export async function validateProxies(list) {
  logger.info(`Validating ${list.length} proxies... This may take a few minutes.`);
  const valid = [];
  const queue = new PQueue({ concurrency: 150 }); // Validate 150 at a time so Node.js doesn't crash

  await Promise.all(list.map(proxy => queue.add(async () => {
    try {
      let agent;
      if (proxy.startsWith('socks5://') || proxy.startsWith('socks4://')) {
        agent = new SocksProxyAgent(proxy);
      } else {
        agent = new HttpsProxyAgent(proxy.startsWith('http') ? proxy : `http://${proxy}`);
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        await axios.get('https://www.novelupdates.com', {
          httpsAgent: agent,
          timeout: 5000,
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: controller.signal
        });
        valid.push(proxy);
      } catch (err) {
        // If we get a response, the proxy connected. But if it's 407, it requires a password, which we don't have.
        if (err.response && err.response.status !== 407) {
          valid.push(proxy);
        }
      } finally {
        clearTimeout(timeoutId);
      }
    } catch { 
      // dead proxy
    }
  })));

  logger.info(`Found ${valid.length} valid proxies.`);
  return valid;
}

export function isBlacklisted(proxy) {
  const ts = blacklist.get(proxy);
  if (!ts) return false;
  if (Date.now() - ts > 5 * 60 * 1000) {
    blacklist.delete(proxy); // unblacklist after 5 min
    return false;
  }
  return true;
}

export function blacklistProxy(proxy) {
  blacklist.set(proxy, Date.now());
  logger.warn(`Blacklisted free proxy: ${proxy}`);
}

export function getProxy(proxies) {
  if (!proxies || proxies.length === 0) {
    throw new Error('No valid proxies available.');
  }

  const available = proxies.filter(p => !isBlacklisted(p));
  if (available.length === 0) {
    // If all valid proxies are currently rate-limited/blacklisted, pick a random one
    return proxies[Math.floor(Math.random() * proxies.length)];
  }

  return available[Math.floor(Math.random() * available.length)];
}
