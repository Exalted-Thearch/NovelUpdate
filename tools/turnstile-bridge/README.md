# Turnstile bridge smoke test

This folder contains a **local-only mock** for connectivity checks and an isolated Node.js client for a separately hosted solver API. Neither is invoked by the scraper.

The mock does not solve challenges or generate tokens. The optional client in `src/turnstileBridge.js` can submit a task to a local solver API and poll its result, but is not called by the scraper. It does not touch `progress.db`, MongoDB, Puppeteer, or the scraper's Chrome profile.

## Requirements

- Python 3.9+
- Node.js 18+ (the project uses the built-in `fetch` API)

## Run

Terminal 1:

```bash
python tools/turnstile-bridge/mock_service.py
```

Terminal 2:

```bash
node scripts/testTurnstileBridge.js
```

Expected output:

```text
Python bridge reachable: turnstile-bridge-mock
```

The service binds only to `127.0.0.1`. Set `TURNSTILE_BRIDGE_PORT` if
port 8787 is already in use. The Node client can use a different local bridge
address through `TURNSTILE_BRIDGE_URL`.

## Optional solver client (not enabled by the scraper)

`requestTurnstileToken()` in `src/turnstileBridge.js` is an opt-in client for the upstream API shape. It requires an HTTPS target hostname listed in `TURNSTILE_ALLOWED_HOSTS` and a solver URL on localhost. It returns the token only in memory; callers must not log or persist it.

**Important:** the upstream `api_solver.py` implementation stores task results in `results.json`, including the returned value. Do not use it with live challenge tokens until you have changed and reviewed that upstream behavior so tokens are held only in memory and removed after retrieval/expiry. The upstream API also has no authentication; keep it bound to localhost. The Node client does not make the upstream service itself safe.

The upstream project is [Theyka/Turnstile-Solver](https://github.com/Theyka/Turnstile-Solver), licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Preserve attribution and the license notice for any adapted or redistributed code, mark modifications, and keep use non-commercial unless you obtain separate permission.

Use Cloudflare's [official Turnstile test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) on a page you control for integration tests. This client is deliberately not wired into `fetchPage()` or either scraper.
