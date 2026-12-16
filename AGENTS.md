# AI Brain Website — Codex & Autonomous Agent Directives

Authoritative engineering guide for OpenAI Codex (CLI / Web), Antigravity, and other coding agents working on `https://aibrainstartup.com`.

## 1. User Communication Rules
- Respond to the user in **Hindi (Devanagari script)** using **standard Arabic numerals (`1, 2, 3...`)**, never Devanagari numerals.
- Keep technical terms, code snippets, file paths, API routes, git commits, URLs, and identifiers in original English.
- Report only verified file paths, symbol names, command outputs, and test results directly observed after your final edit.

## 2. Repository Architecture & File Ownership
- **Hand-authored root pages:** `index.html` (EN), `hi.html` (HI), `day.html` (`/day` standalone Day Mode preview), `admin.html`, `resume.html`.
- **Hand-authored investor portal (`invest/`):** `invest.html` (overview + tiers), `invest/deck.html`, `invest/terms.html`, `invest/wire.html`, `invest/policy.html`, `invest/disclosures.html` (`invest/tech.html` 301-redirects to `/architecture` via `vercel.json`).
- **Template-built subpages (`scripts/build_pages.py`):** `about.html`, `architecture.html`, `docs.html`, `compare.html`, `benchmarks.html`, `research.html`, `research/*.html`, `contact.html`, `privacy-policy.html`, `terms-of-service.html`, `404.html`. Edit those in `scripts/build_pages.py`, never by hand in the generated `.html` files.
- **Styles & client scripts:** `home.css`, `pages.css`, `invest.css`, `admin.css`, `day.css`, `home.js`, `invest.js`, `admin.js`, `day.js` (+ `print.js`).
- **Serverless Vercel Functions (`api/`):**
  - `api/_lib.js`: origin allowlist (`originAllowed`, `readJson`), bot filter (`looksLikeBot`), IP burst + Blob hourly rate limiting (`rateLimited`), private Blob JSON I/O (`readPrivate`, `savePrivate`), Resend alert (`notify`).
  - `api/waitlist.js` (`POST /api/waitlist`) & `api/contact.js` (`POST /api/contact`): save to private Blob and fall back to Resend email (`notify`); return HTTP `503` if both fail.
  - `api/invest.js` (`POST /api/invest`, `GET /api/invest`): logs investor request with `status: 'pending_verification'` + email notification; returns `503` if both fail. **Must never decrement slot counts.**
  - `api/invest-slots.js` (`GET /api/invest-slots`): returns live 22-slot round state; exports `updateSlotsState(nextTaken)` for admin-only verified slot updates.
  - `api/wire-coords.js` (`POST /api/wire-coords`): serves State Bank of India settlement wire coordinates strictly on verified, same-origin, rate-limited `POST` requests.
  - `api/admin.js` (`GET / POST /api/admin`): `ADMIN_TOKEN` bearer-auth endpoint for viewing `waitlist`, `contact`, `invest`, and managing verified `slots` (`Slot Ledger`).
  - `api/cleanup.js` (`GET /api/cleanup`): Vercel Cron cleanup (`CRON_SECRET`) deleting `ratelimit/` blobs > 24h old.

## 3. Mandatory Build & Asset Sync Rule
After **any** edit to `.css`, `.js`, or `scripts/build_pages.py`, always run:
```bash
python3 scripts/build_pages.py
```
It runs `scripts/minify.py` (`*.min.css` / `*.min.js` + `node --check`), updates `?v=<hash>` across every page (including `day.html`, `admin.html`, `invest*.html`), refreshes `<style id="inlineHomeCss">` in `index.html` and `hi.html`, regenerates template pages, and updates `sitemap.xml`.

## 4. Non-Negotiable Security, CSP & Product Invariants
- **Strict CSP (`vercel.json`):** `default-src 'self'`; zero unhashed inline `<script>` tags or `on*=` attributes; self-hosted `/fonts/*.woff2` only.
  - Current early bootstrap inline script on all interactive HTML pages:
    `<script>document.documentElement.classList.add('js');try{if(localStorage.getItem('ai_theme')==='day')document.documentElement.dataset.theme='day'}catch(e){}</script>`
  - Its CSP hash in `vercel.json` is `'sha256-g4bz/xvgx4AKUbV0NOcUtvdepZ+IPJGBPKzT3fHkazA='`. If you ever modify that inline script, recompute its base64 SHA-256 hash and update `Content-Security-Policy` in `vercel.json` (and remember Python `.format()` escaping `{{`/`}}` in `scripts/build_pages.py`).
- **Zero Static Bank Secrets:** Never commit or write raw account numbers, IFSC, or SWIFT strings (`40318275832`, `SBIN0015203`, `SBININBB`, `SBININBB154`) in any `.html` file (`tests/test_audit_fixes.py` fails on any leak). All wire coordinates must load dynamically via `POST /api/wire-coords`.
- **Slot Ledger Integrity:** Public `POST /api/invest` and client JS (`invest.js`) must never mutate slot counts or persist slot overrides in `localStorage`. Keep `#bankVerifyPrompt` and `<noscript>` in `invest.html` and `invest/wire.html`.
- **Locked Product Decisions (Do Not Revert):**
  - Hero (`index.html`, `hi.html`): keep ONLY the `PRE-SEED OPEN` pill and 2 CTAs (`Invest in Pre-Seed →`, `View pitch deck`).
  - `/invest` tier names must remain **`Founding Angel`**, **`Syndicate Partner`**, **`Strategic Anchor`**, **`Sovereign Partner`**, linking directly to `/invest/wire?tier=15k|25k|50k|100k`.
  - Keep global `#themeBtn` Day/Night toggle (`[data-theme="day"]` light editorial mode, Night default for zero CLS impact).
  - Keep `hi.html` linking `href="/invest/terms"`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` in `vercel.json`, and `X-Robots-Tag: noindex, nofollow` on `/day`, `/day.html`, `/admin`, `/404`, `/404.html`.

## 5. Mandatory Verification Gate Before Completing Any Task
Run these checks in order after final edits and fix any failure before committing or replying:
1. `for f in api/*.js home.js invest.js admin.js day.js home.min.js invest.min.js admin.min.js day.min.js tests/test_api_endpoints.js; do node --check "$f" || exit 1; done`
2. `python3 scripts/build_pages.py`
3. `python3 tests/test_audit_fixes.py`
4. `node tests/test_api_endpoints.js`
5. `python3 tests/test_chrome_cdp.py`
6. `python3 tests/test_responsive_viewports.py`
7. `python3 tests/forensic_responsive_deep_audit.py && rm -f tests/forensic_responsive_results.json`
8. Keep working tree clean (never commit `tests/forensic_responsive_results.json` or scratch files) and push to `origin main` only when ready to deploy to Vercel production. If network access is available after deploy, verify HTTP `200`, security headers, live API behavior, and Google PageSpeed Insights (`Mobile` & `Desktop` target `100/100/100/100`, `TBT 0 ms`, `CLS 0`).
