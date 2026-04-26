# External Integrations

**Analysis Date:** 2026-04-26

## APIs & External Services

**Headless browser automation:**
- Playwright + Chromium — drives every page-load, screenshot, and DOM probe in this repo
  - SDK/Client (Node): `playwright ^1.45.0` (`package.json`), used in `scripts/export_pptx.mjs` (`import { chromium } from 'playwright'`)
  - SDK/Client (Python): `playwright` package (unpinned, installed via `pip3`), used in `scripts/verify.py` (`from playwright.async_api import async_playwright`)
  - Auth: none (local browser binary)
  - Browser binary: downloaded by `playwright install chromium`; the install is shared by both Node and Python sides

**PPTX generation:**
- PptxGenJS — local library, no network call
  - SDK/Client: `pptxgenjs ^3.12.0` (`package.json`), used in `scripts/export_pptx.mjs` (`import pptxgen from 'pptxgenjs'`)
  - Also referenced (not directly imported in this repo's code) by the vendored skill at `.claude/skills/pptx/SKILL.md` for editable-mode exports
  - Auth: none

**Anthropic Claude — host runtime:**
- Claude Code (Anthropic CLI) is the runtime that loads `.claude/commands/deck.md`, dispatches the `slide-verifier` subagent in `.claude/agents/slide-verifier.md`, and orchestrates Bash/Read/Write tool calls per the allowlist in `.claude/settings.json`
- Codex (Anthropic) configured via `.codex/config.toml`
- No direct Anthropic SDK usage in repo source; the `README.md` "Caveats" section explicitly notes: "`window.claude.complete` (in-artifact) — Not available — use Anthropic SDK directly" — i.e. there is no embedded LLM client

**CDN-loaded libraries (design mockup only):**
- React 18.3.1 + ReactDOM 18.3.1 from `https://unpkg.com/react@18.3.1/...`
- Babel-Standalone 7.29.0 from `https://unpkg.com/@babel/standalone@7.29.0/babel.min.js`
- Google Fonts CSS from `https://fonts.googleapis.com/css2?family=Bricolage+Grotesque...&family=Fraunces...&family=Inter...&family=IBM+Plex+Mono...`
- All four are loaded by `design/app.html` only; they do not affect generated decks or PPTX exports

## Data Storage

**Databases:**
- None. The project has no persistent server state.

**File Storage:**
- Local filesystem only
  - Generated decks: `output/<slug>/presentation.html` (gitignored — see `.gitignore` line `output/`)
  - PPTX artifacts: `output/<slug>/<deck-name>.pptx` (gitignored — `*.pptx`)
  - Verifier screenshots: `output/<slug>/screenshots/slide-NN.png` (written by `scripts/verify.py`)
  - PPTX export screenshots: `output/<slug>/screenshots/export-NN.png` (written by `scripts/export_pptx.mjs`)
  - Verifier report: `output/<slug>/screenshots/_report.json` (structured JSON findings, see `scripts/verify.py:147-178`)

**Caching:**
- Browser-side `localStorage` only — `assets/deck-stage.js` persists current slide index per deck (key prefix `deck-stage:slide:`); README notes the Tweaks panel persists edits to `localStorage` rather than back to disk
- No server-side cache

## Authentication & Identity

**Auth Provider:**
- None — this is a local-only tool. There is no login surface, no user model, no session, and no remote API requiring auth.
- The Anthropic CLI host (Claude Code / Codex) handles its own auth outside this repo.

## Monitoring & Observability

**Error Tracking:**
- None. No Sentry, Bugsnag, OpenTelemetry, or equivalent.

**Logs:**
- `console.log` / `console.error` to stdout/stderr from Node (`scripts/export_pptx.mjs`) and Python `print(...)` from the verifier (`scripts/verify.py`)
- The verifier additionally writes a structured JSON report to `output/<slug>/screenshots/_report.json` capturing console errors, page errors, overflow slides, small-text findings, and pass/fail status (see `scripts/verify.py:147-178`)
- Doctor uses ANSI-colored stdout (`scripts/doctor.sh`)
- GSD harness: `.claude/hooks/gsd-statusline.js` and `.claude/hooks/gsd-context-monitor.js` provide local UI/observability for the agent workflow, not the application

## CI/CD & Deployment

**Hosting:**
- None — local execution only. No `Dockerfile`, no IaC files, no `vercel.json`/`netlify.toml`/`fly.toml`, no `.github/workflows/`, no `Procfile`.

**CI Pipeline:**
- None detected.

## Environment Configuration

**Required env vars:**
- None for `scripts/export_pptx.mjs`, `scripts/verify.py`, or `scripts/doctor.sh` — all inputs are positional CLI arguments or filesystem paths
- `.gitignore` reserves `.env`, `.env.local`, `.env.*.local` for future use (none currently committed; presence not detected at repo root)

**Secrets location:**
- No secrets in repo. `.gitignore` proactively excludes `.env*` files.
- The GSD harness reads no API keys from the application stack; if Anthropic API auth is needed it is handled by the Claude Code / Codex CLI outside this repo.

## Webhooks & Callbacks

**Incoming:**
- None. There is no HTTP server in this repo.

**Outgoing:**
- None from application code. The only outbound HTTP at runtime is:
  - Playwright downloading Chromium during install (one-time, via `playwright install chromium`)
  - The `design/app.html` mockup loading React/Babel/Google Fonts from CDNs at view time

## Inter-Process Communication

**Browser → host (presenter):**
- `assets/viewer.html` listens for `postMessage` events from the embedded deck iframe; `assets/deck-stage.js` posts `{slideIndexChanged: N}` on slide navigation. This is the speaker-notes side panel bridge described in `README.md`.

**Tweaks bridge:**
- `assets/viewer.html` ↔ deck iframe via `postMessage`, with state persisted to `localStorage` (no write-back to disk — explicit limitation noted in `README.md` "Caveats").

**Custom DOM events:**
- `<deck-stage>` dispatches a bubbling, composed `slidechange` `CustomEvent` on every navigation (see `assets/deck-stage.js:22-34`); listeners can be installed on the element or on `document`.

---

*Integration audit: 2026-04-26*
