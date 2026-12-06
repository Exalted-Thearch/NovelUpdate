# Turnstile bridge smoke test

This folder provides a **local-only mock** to verify Node.js ↔ Python HTTP
communication before any browser or scraper changes are considered.

It does not solve Cloudflare challenges, generate tokens, or connect to
NovelUpdates. It is safe to run without touching `progress.db`, MongoDB,
Puppeteer, or the scraper's Chrome profile.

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

## Next step

After the smoke test passes, review the upstream solver's API, supported
runtime, and non-commercial license terms before deciding whether a separate
adapter is appropriate. Keep any authorised challenge testing isolated from
the production scraper and use a controlled test page. Do not persist challenge
tokens or log them.
