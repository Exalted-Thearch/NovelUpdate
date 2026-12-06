const DEFAULT_TIMEOUT_MS = 3000;

/**
 * Checks connectivity to the separately hosted Python bridge.
 * This is a health check only; it does not request or process challenge tokens.
 */
export async function checkTurnstileBridge({
  baseUrl = process.env.TURNSTILE_BRIDGE_URL || 'http://127.0.0.1:8787',
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(new URL('/health', baseUrl), {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Bridge health check failed with HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (payload?.ok !== true) {
      throw new Error('Bridge returned an unhealthy response');
    }

    return payload;
  } finally {
    clearTimeout(timeout);
  }
}
