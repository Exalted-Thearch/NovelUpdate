const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_SOLVER_TIMEOUT_MS = 45000;
const DEFAULT_POLL_INTERVAL_MS = 750;

function allowedHostsFromEnv() {
  return (process.env.TURNSTILE_ALLOWED_HOSTS || 'www.novelupdates.com,novelupdates.com')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

function assertAllowedTarget(targetUrl, allowedHosts) {
  const parsed = new URL(targetUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Turnstile target must use HTTPS');
  }
  if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
    throw new Error(`Turnstile target host is not allowlisted: ${parsed.hostname}`);
  }
  return parsed;
}

async function fetchJson(url, { timeoutMs, signal } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, timeoutMs);

  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.error || `Solver API returned HTTP ${response.status}`;
      throw new Error(message);
    }
    return payload;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

/**
 * Checks the local mock bridge. This does not contact the solver or request tokens.
 */
export async function checkTurnstileBridge({
  baseUrl = process.env.TURNSTILE_BRIDGE_URL || 'http://127.0.0.1:8787',
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const payload = await fetchJson(new URL('/health', baseUrl), { timeoutMs });
  if (payload?.ok !== true) {
    throw new Error('Bridge returned an unhealthy response');
  }
  return payload;
}

/**
 * Requests a short-lived Turnstile response from a separately running,
 * locally hosted solver. This function is deliberately not called by fetchPage().
 * The target hostname must be explicitly allowlisted.
 */
export async function requestTurnstileToken({
  targetUrl,
  sitekey,
  action,
  cdata,
  solverUrl = process.env.TURNSTILE_SOLVER_URL || 'http://127.0.0.1:5000',
  allowedHosts = allowedHostsFromEnv(),
  timeoutMs = DEFAULT_SOLVER_TIMEOUT_MS,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
} = {}) {
  if (!targetUrl || !sitekey) {
    throw new Error('targetUrl and sitekey are required');
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('timeoutMs must be a positive number');
  }
  if (!Number.isFinite(pollIntervalMs) || pollIntervalMs < 100) {
    throw new Error('pollIntervalMs must be at least 100ms');
  }

  assertAllowedTarget(targetUrl, allowedHosts);

  const solverBase = new URL(solverUrl);
  if (!['127.0.0.1', 'localhost', '::1'].includes(solverBase.hostname)) {
    throw new Error('Solver API must be hosted on localhost; do not expose its unauthenticated API publicly');
  }

  const deadline = Date.now() + timeoutMs;
  const submitUrl = new URL('/turnstile', solverBase);
  submitUrl.search = new URLSearchParams({
    url: targetUrl,
    sitekey,
    ...(action ? { action } : {}),
    ...(cdata ? { cdata } : {}),
  }).toString();

  const submitted = await fetchJson(submitUrl, {
    timeoutMs: Math.min(DEFAULT_TIMEOUT_MS, timeoutMs),
  });
  if (!submitted?.task_id) {
    throw new Error('Solver API did not return a task_id');
  }

  const resultUrl = new URL('/result', solverBase);
  resultUrl.searchParams.set('id', submitted.task_id);

  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    const response = await fetch(resultUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(Math.max(1, Math.min(DEFAULT_TIMEOUT_MS, remaining))),
    });
    const result = await response.json().catch(() => null);

    if (response.status === 422 || result?.value === 'CAPTCHA_FAIL') {
      throw new Error('Turnstile solver reported CAPTCHA_FAIL');
    }
    if (!response.ok) {
      throw new Error(result?.error || `Solver result API returned HTTP ${response.status}`);
    }
    if (result?.value && result.value !== 'CAPTCHA_NOT_READY') {
      return {
        token: result.value,
        elapsedTime: result.elapsed_time ?? null,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, Math.min(pollIntervalMs, Math.max(0, deadline - Date.now()))));
  }

  throw new Error('Timed out waiting for the Turnstile solver result');
}
