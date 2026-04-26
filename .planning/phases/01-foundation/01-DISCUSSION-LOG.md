# Phase 1: Foundation — Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in `01-CONTEXT.md` — this log preserves the discussion.

**Date:** 2026-04-26
**Phase:** 01-foundation
**Mode:** discuss (default, interactive)
**Areas selected for discussion:** Repo layout & coexistence; Phase 1 dependency boundary; Renderer scaffold depth & uv migration scope; Packaging + bootstrap-path persistence

---

## Selection turn

**Q:** Phase 1: Foundation — which implementation decisions do you want to discuss?
*(multiSelect)*

Options presented:
1. Repo layout & coexistence
2. Phase 1 dependency boundary
3. Renderer scaffold depth & uv migration scope
4. Packaging + bootstrap-path persistence

**Selected:** All four.

---

## Area 1 — Repo layout & coexistence

### Q1: Where should the Electron app source live relative to the existing repo tree?

Options presented:
- **Root-level, single package.json** *(Recommended)* — Forge `vite-typescript` template scaffolds at root; existing scripts/, assets/, design/ stay where they are.
- `app/` subfolder, two package.json trees — cleaner separation, two installs/lockfiles.
- npm workspaces (`packages/desktop` + `packages/cli`) — most flexible, heaviest restructure.

**Selected:** Root-level, single package.json.

### Q2: Within the root, how should main / preload / renderer code be split?

Options presented:
- **`src/main/`, `src/preload/`, `src/renderer/`** *(Recommended)* — three sibling folders, three tsconfigs.
- `electron/` + `src/` split — main+preload at top-level `electron/`, `src/` is the React renderer.
- Forge template default (`src/main.ts`, `src/preload.ts`, `src/renderer/`) — minimal deviation from upstream.

**Selected:** `src/main/`, `src/preload/`, `src/renderer/` with three tsconfigs.

---

## Area 2 — Phase 1 dependency boundary

### Q1: Which deps should Phase 1 install?

Options presented:
- **Only SHELL-01 deps** *(Recommended)* — `electron`, `react`, `react-dom`, `tailwindcss`, Forge + Vite + TS + signing deps. Phase 2 adds its transport deps later.
- Pre-install Phase 2 transport deps too — bigger Phase 1 PR, deps sit unused.
- SHELL-01 + only the ACP adapter — compromise to verify the highest-risk dep early.

**Selected:** Only SHELL-01 deps.

---

## Area 3 — Renderer scaffold depth & uv migration scope

### Q1: What should `npm run start` actually display in Phase 1?

Options presented:
- **Empty branded window** *(Recommended)* — frameless, dark aurora-palette background, app name centered. Verifies the visual stack without making Phase 3 design choices early.
- Hello-world default — generic Forge+React+Tailwind boilerplate.
- Aurora chrome preview shell — migrate enough of `design/app.html` to render the frameless+aurora chrome with placeholders.

**Selected:** Empty branded window.

### Q2: How aggressive should Phase 1's uv migration be?

Options presented:
- **Full migration in Phase 1** *(Recommended)* — `pyproject.toml` + `uv.lock`, rewrite `scripts/doctor.sh`, switch `npm run verify` to `uv run python`.
- Doctor + lockfile only — leave `npm run verify` invoking `python3` for now.
- Migration plus markitdown wiring — also rewrite the vendored `.claude/skills/pptx/` markitdown invocations.

**Selected:** Full migration in Phase 1.

---

## Area 4 — Packaging + bootstrap-path persistence

### Q1: What's the packaging scope for Phase 1?

Options presented:
- **Universal macOS + signed; Windows unsigned Squirrel; local only** *(Recommended)* — universal binary via `@electron/universal`, signed + notarized.
- arm64-only macOS first; Windows unsigned Squirrel; local only — skip `@electron/universal` for now.
- Add CI workflow + auto-update wiring in Phase 1 — substantially more work.

**Selected:** arm64-only macOS first; Windows unsigned Squirrel; local only.

> Note: user explicitly chose to defer universal macOS to a later phase, prioritizing fast iteration on the dev machine. Trade noted in CONTEXT.md `<deferred>`: Intel Mac users cannot run Phase-1 packaged builds.

### Q2: BOOT-07 — what gets resolved in Phase 1 and how is it stored?

Options presented:
- **JSON config at `app.getPath('userData')/config.json`, refreshed every launch** *(Recommended)* — `{ version: 1, paths: { uv, node, npm, python3, claude }, resolvedAt }`; resolution runs every `app.whenReady()`.
- Same JSON, but written only on first launch + on doctor pass — risk of stale paths between doctor runs.
- Defer to Phase 3 — only resolve `uv` inline for SC #2, no persisted schema.

**Selected:** JSON config at `<userData>/config.json`, refreshed every launch.

---

## Deferred ideas captured

- Universal macOS binary (x64 + arm64) — later phase
- CI workflow (`.github/workflows/build.yml`) — later phase
- Auto-update via `update-electron-app` — later phase
- Vendored `.claude/skills/pptx/` markitdown → `uv run` migration — out of scope
- Windows code signing — out of v1 scope per SC #3 wording

## Claude's-discretion items captured

- Renderer styling details (font, exact dark-bg hex within aurora range)
- `tsconfig.base.json` extension pattern
- `npm run typecheck` script
- Vite config details (port, source-map mode, hot-reload)
- `electron-devtools-installer` dev-only gate

---

*Discussion log saved: 2026-04-26*
