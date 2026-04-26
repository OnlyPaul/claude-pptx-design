# Pitfalls Research

**Domain:** Electron desktop app wrapping Claude Code ACP + local HTTP server + Python/uv subprocesses
**Researched:** 2026-04-26
**Confidence:** HIGH

---

## Critical Pitfalls

### Pitfall 1: Zombie ACP and Python Subprocesses on Quit

**What goes wrong:**
When the user closes the Electron window (or the OS sends SIGTERM), `app.quit()` fires but child processes spawned with `child_process.spawn()` — the ACP adapter, the local HTTP server, the Python verifier — are not killed. They outlive the parent because Electron does not automatically send SIGTERM to its spawned children on exit. On macOS the OS eventually reaps them; on Windows they can persist indefinitely, holding port bindings and Playwright Chromium instances that block the next app launch.

**Why it happens:**
Developers register `app.on('before-quit')` or `app.on('window-all-closed')` but forget that the Electron main process exits before those handlers complete if child-kill is async. Also, spawning with `detached: false` (the default) does not guarantee child death when the parent dies on Windows — only a job object or explicit kill does.

**How to avoid:**
- Keep a registry of every spawned child process (ACP adapter, HTTP server, Python subprocesses) in the main process.
- On `app.on('before-quit')`, synchronously iterate the registry and call `child.kill('SIGTERM')` (macOS/Linux) or `child.kill()` (Windows, which maps to `TerminateProcess`). Follow with a 2s timeout and then `child.kill('SIGKILL')` for any still-running.
- For the Python Playwright subprocess chain: `uv run playwright` spawns Chromium as a grandchild. Kill the `uv` process group (`child_process.spawn(..., { detached: true })` plus `process.kill(-child.pid, 'SIGKILL')`) to reach the grandchildren.
- On Windows, use a Job Object via the `node-windows-job-object` package or set `process.env.NODE_OPTIONS` so that all spawned Node children inherit the job and die with the parent.

**Warning signs:**
- `ps aux | grep claude-agent-acp` shows entries after app quit.
- Port already in use error on second launch of the app.
- Playwright Chromium processes visible in Activity Monitor / Task Manager after app close.
- `lsof -i :<random-port>` returns a PID after the app has exited.

**Phase to address:** Foundational — child-process registry and teardown must be in place before the first integration of any subprocess. Retrofitting it is painful.

---

### Pitfall 2: ACP Session Leaks on Deck Navigation

**What goes wrong:**
The PRD specifies one ACP session per active deck with an idle TTL before teardown. If the TTL logic races with rapid gallery-open-close sequences (e.g., the user clicks Back → gallery → another deck → Back in quick succession), multiple ACP sessions can be live simultaneously: old session still in TTL window, new session just spawned. Each session holds an open stdio pipe to the `claude-agent-acp` process and an open JSON-RPC connection. Memory and file-descriptor consumption grows unbounded. The Claude Code process also accumulates context, which costs tokens on the next message.

**Why it happens:**
TTL is typically implemented with a `setTimeout`. If a new deck is opened before the TTL fires, the timeout handle is cleared — but the clearance happens in the renderer via IPC, not atomically in main. The race is: renderer sends `OPEN_DECK` IPC → main spawns new session → renderer sends `CLEAR_TTL` IPC → main finds the old session by the wrong key because the new session already replaced it in the map.

**How to avoid:**
- Own session lifecycle entirely in the main process. Never let the renderer drive session spawn/kill timing — only deck identity signals flow via IPC.
- Use a session key of `<deck-slug>` not an auto-increment. Before spawning a new session for slug X, check if one is alive; if yes, reuse it and cancel any pending TTL kill.
- Write an explicit state machine: `IDLE` → `WARMING` → `ACTIVE` → `TTL_PENDING` → `KILLED`. Transitions are only valid in the defined direction; log any unexpected transition.
- Add a `MAX_LIVE_SESSIONS = 1` guard that kills the oldest session if a second would be created.

**Warning signs:**
- Main-process memory grows across deck switches without returning to baseline.
- `ps aux | grep claude-agent-acp` shows more than one process.
- IPC message queue for the old deck's session fires after the new deck is active.
- Log lines from two different session IDs interleaved in the main-process log.

**Phase to address:** Foundational — session lifecycle must be fully specified (state machine + tests) before building gallery navigation.

---

### Pitfall 3: stdio Deadlock from Unread ACP Output

**What goes wrong:**
The ACP adapter writes JSON-RPC responses to its stdout. The Electron main process reads that stdout via `child.stdout.on('data', ...)`. If the renderer is slow to consume IPC messages, or if the main process is in a synchronous JS call, the Node.js read buffer for the child's stdout fills up. The OS pipe buffer (typically 64KB on Linux, up to 64KB on macOS, 4KB default on Windows) fills. The ACP child blocks trying to write its response. This is a classic stdio deadlock: child blocks writing, parent blocks waiting for the child to become responsive. For large streaming responses (a 30-slide deck generation produces many tool-call results), this is a realistic failure mode.

**Why it happens:**
Developers treat `child.stdout` as a reliable push stream and don't account for backpressure. The problem surfaces under load (large decks, fast LLM streaming) and is invisible during dev with small decks.

**How to avoid:**
- Never do synchronous processing in the `data` handler — queue immediately, process asynchronously.
- Use `child.stdout.pipe(transform)` with an explicit `Transform` stream that accumulates JSON-RPC frames (Content-Length delimited or newline-delimited, per ACP framing spec). Keep the pipe reading continuously; never pause it.
- If bridging to renderer IPC, use a bounded queue with backpressure signaling: if IPC queue depth exceeds a threshold, drop non-critical messages (e.g., intermediate reasoning tokens) rather than blocking the read stream.
- Test with a large synthetic ACP response (10MB of JSON) to verify the read pipeline never stalls.

**Warning signs:**
- ACP child process CPU drops to 0% mid-generation and never recovers.
- No IPC messages arrive in the renderer after a burst of activity.
- `child.stdout.readableLength` is near its `highWaterMark` (logged periodically).
- Deck generation stalls at the same token count every time with large decks.

**Phase to address:** Foundational — ACP stdio framing and read pipeline architecture must be set before any streaming UI is built. Fixing it later requires rewriting the IPC bridge.

---

### Pitfall 4: Reload Storm Destroying Iframe State

**What goes wrong:**
The file watcher on `output/<slug>/` fires a WebSocket/SSE event to the viewer on every write. The agent writes `presentation.html` frequently during generation — sometimes multiple times per second as it builds out slides. Each event triggers an `iframe.src = ...` reload. The deck iframe state (current slide index, Tweaks mode, fullscreen) is lost on every reload. The user sees a white flash on each reload and the slide resets to slide 1. With a debounce window too short (e.g., 100ms), a 20-slide deck generation causes 15–20 reloads in the user's face.

**Why it happens:**
The obvious implementation is "watcher fires → reload". The debounce is added as an afterthought with a conservative short window. Developers test with small decks (1–2 writes) and miss the storm pattern.

**How to avoid:**
- Set the debounce window to 800ms–1200ms trailing-edge. This means the viewer reloads only after writes have stopped for ~1s — a natural pause after the agent finishes a batch of edits. The ~1s success criterion from PRD §7 is about the *maximum* delay from last write to reload, not from first write.
- Before reloading, save `iframe.contentWindow.document.querySelector('deck-stage').index` and restore it via `stage.goTo(savedIndex)` after the new page's `DOMContentLoaded` fires.
- Prefer a `postMessage` "hot swap" for minor edits rather than full reload where possible (write changed slide content into the existing iframe's DOM). This is complex but eliminates the white flash entirely for the common "agent tweaks one slide" case.
- If full reload is used, apply a fade-out/fade-in CSS transition on the iframe container so the white flash is masked.
- Never reload during an active EDITMODE write (see Pitfall 7).

**Warning signs:**
- DevTools timeline shows multiple `iframe.src` assignments within a 1s window during generation.
- User reports "deck keeps jumping back to slide 1."
- Tweaks panel re-disables itself mid-session (because the `__edit_mode_available` message is lost on reload).
- Console shows multiple `DOMContentLoaded` events from the iframe in quick succession.

**Phase to address:** Early — debounce strategy and slide-state restoration must be spec'd before the live-reload feature is implemented. The choice of debounce window has UX consequences that need validation with real deck generation.

---

### Pitfall 5: EDITMODE Block Race — Agent Overwrites User's Tweak

**What goes wrong:**
The user adjusts a Tweak (e.g., switches color theme). The app receives `__edit_mode_set_keys` and writes the merged `/*EDITMODE-BEGIN*/ … /*EDITMODE-END*/` JSON block back to `presentation.html`. Simultaneously (or 200ms later), the agent is iterating on a different part of the deck and writes a new version of `presentation.html` from scratch — without the `EDITMODE` block the user just wrote, because the agent's in-context version of the file predates the Tweaks write. The user's Tweak is silently discarded.

**Why it happens:**
The agent holds the deck content in its context window and edits it autonomously. The app writes the EDITMODE block via a filesystem side-channel. Neither party knows about the other's write because there's no lock or coordination mechanism. The window is narrow but real: Tweaks are most likely to be used while the agent is actively iterating.

**How to avoid:**
- Lock the deck file during a Tweaks write: set a main-process flag `editmodePending: true` before writing, clear it after. While `editmodePending` is true, suppress live-reload events (don't trigger an iframe reload from the watcher).
- After the Tweaks write completes, send the updated file content to the ACP session as a synthetic context message: "User applied Tweaks. Current deck content: [content]. Do not overwrite this." This keeps the agent's in-context view consistent.
- Better: disable the Tweaks button (and reject `__edit_mode_set_keys` messages) while the agent is actively generating (ACP session status = `RUNNING`). Show a toast: "Tweaks locked while agent is writing. Try again when done."
- Never allow the agent to write a deck file that lacks the `/*EDITMODE-BEGIN*/` marker if one was previously present. Parse the written file in the watcher callback; if the marker is missing but was present in the prior version, re-inject it before triggering the reload.

**Warning signs:**
- User reports Tweaks "not sticking" across generations.
- Diff between two successive versions of `presentation.html` shows the EDITMODE block disappearing.
- The file watcher fires within 500ms of a Tweaks write.
- Agent log shows a `Write(presentation.html)` tool call with content that doesn't include `EDITMODE`.

**Phase to address:** Early — EDITMODE write-back is a foundational feature of TWEAKS-04. The concurrency design must be decided before implementing either Tweaks persistence or live-reload.

---

### Pitfall 6: `uv` Not in PATH Inside Electron-Spawned Shell

**What goes wrong:**
On macOS, `uv` is typically installed via `curl | sh` or Homebrew. The install adds `~/.cargo/bin` or `~/.local/bin` to the user's shell PATH via `~/.zshrc` or `~/.bash_profile`. When Electron spawns a child process, it inherits the environment of the process that launched Electron — typically a launchd agent or Finder, which does not source `.zshrc`. So `which uv` inside `child_process.spawn('uv', ...)` fails with `ENOENT`. On Windows, the `uv` installer adds to `%APPDATA%\Local\Programs\uv\` and requires a new shell session for the PATH change to propagate; the app launched immediately after install will not find `uv`.

**Why it happens:**
Developers test by launching Electron from a terminal (`npm run electron`), which has the full shell PATH including `uv`. The packaged app is double-clicked from Finder/Explorer with a stripped PATH.

**How to avoid:**
- At startup, resolve the full PATH explicitly: read `/etc/paths` and `/etc/paths.d/*` on macOS, check `HKCU\Software\Microsoft\Windows\CurrentVersion\App Paths` on Windows. Supplement with a hard-coded list of common install locations: `~/.local/bin`, `~/.cargo/bin`, `/usr/local/bin`, `/opt/homebrew/bin` on macOS; `%APPDATA%\Local\Programs\uv\` on Windows.
- Expose a `resolveToolPath(toolName)` utility in main that searches known locations before falling back to `which`/`where`. Use this for every subprocess spawn: `uv`, `node`, `python3`.
- During bootstrap, detect `uv` using the resolved path and store the absolute path in app config. All subsequent `uv run ...` calls use the stored absolute path, not the bare name.
- Add a smoke test in the bootstrap screen: spawn `<resolved-uv-path> --version` and display the result. Failure is surfaced as a bootstrap error with the explicit install path shown.

**Warning signs:**
- Bootstrap passes on dev machine (launched from terminal) but fails after building and double-clicking the `.app`/`.exe`.
- `child_process.spawn('uv', ['--version'])` throws `ENOENT` in the packaged app's main-process log.
- Windows: `uv` found in bootstrap (just installed) but not found after app restart without shell refresh.
- The BOOT-07 requirement (`uv run` for all Python tooling) silently falls back to system `python3` or fails.

**Phase to address:** Foundational — PATH resolution strategy must be implemented before any Python subprocess is called. The bootstrap screen is the earliest consumer and the right place to validate and store resolved paths.

---

### Pitfall 7: Bootstrap False Positive — Wrong Python / Node / Chromium Version

**What goes wrong:**
The bootstrap checker runs `python3 --version` and gets `3.9.7` — below the 3.10+ requirement — but reports a green check because the version parsing regex matches `3.` without checking the minor. Or: the system has `node` version 18 (below 20) installed via a system package manager and the check passes because `node --version` exits 0. Or: `uv run playwright install chromium` was run once but the Playwright version was later upgraded; the installed Chromium is now the wrong revision and `playwright.chromium.launch()` throws "Executable doesn't exist" at runtime rather than at bootstrap.

**Why it happens:**
Developers write version checks as "is it present?" rather than "is the version correct?". The Playwright-Chromium version mismatch is particularly subtle: `playwright --version` and `playwright chromium` executable presence are both true, but the installed Chromium revision doesn't match the Playwright package version.

**How to avoid:**
- Parse `node --version` output with a semver comparator against the floor (`>=20.0.0`); do the same for `python3 --version` (`>=3.10.0`) and `uv --version`.
- For Playwright Chromium, do not check for the executable's presence via filesystem path alone. Instead run `uv run python -c "from playwright.sync_api import sync_playwright; p = sync_playwright().start(); b = p.chromium.launch(); b.close(); p.stop()"` and treat any exception as a failed check. This catches both "not installed" and "wrong revision" in one call.
- For Node, check the version returned by the _resolved_ node binary (not whatever `node` is on PATH), because the app may need to invoke Node subprocesses from within itself.
- Bootstrap version checks must be re-run at every launch (BOOT-05), not cached from first launch. Caching version results is a common shortcut that masks regressions.

**Warning signs:**
- Bootstrap shows all green but the first agent run fails with a Python import error or Playwright "Executable not found" error.
- `uv run python --version` returns a different version than `python3 --version` in the terminal.
- After a `npm install` that bumped Playwright, verifier fails with "browser was not downloaded."
- A Playwright version upgrade in `pyproject.toml` passes `uv sync` but Chromium is not re-downloaded.

**Phase to address:** Foundational — bootstrap checks must be implemented with correct version semantics from day one. The BOOT-01/BOOT-02 milestone is the right gate.

---

### Pitfall 8: Bootstrap Interactive Prompt Blocking the GUI Thread

**What goes wrong:**
The bootstrap screen triggers `uv sync` or `uv run playwright install chromium`. On some systems `uv` itself prompts for confirmation ("Would you like to create a virtual environment at .venv? [y/N]"). On macOS, installing via Homebrew (`brew install node`) may require a password prompt that appears as a separate Terminal window. On Windows, the Node installer `.msi` raises a UAC dialog. These prompts block the spawned subprocess which blocks the bootstrap GUI from advancing — the progress indicator spins forever and the user has no idea what to do.

**Why it happens:**
The bootstrap flow is designed assuming automated installs. In practice, installer prompts are common on first-time setups, corporate-managed machines, and after system updates. The Electron main process waits for the child to exit, which never happens because the child is waiting for stdin input that no one is providing.

**How to avoid:**
- Pass non-interactive flags to every installer invocation:
  - `uv sync --no-interaction`
  - `uv run playwright install chromium --with-deps` (avoids a second confirmation)
  - Homebrew: `HOMEBREW_NO_AUTO_UPDATE=1 brew install node --quiet`
  - Windows Node/Python: use `winget install --silent` or the `/quiet /norestart` MSI flags.
- For any subprocess that still might block, set a 60-second timeout. If it times out, kill the subprocess and surface an error: "Installation timed out — try running `<command>` in your terminal and then relaunch the app."
- Expose the subprocess's stderr/stdout in the bootstrap log view in real time (stream via IPC) so the user can see if there is a prompt they need to handle manually.
- Test the bootstrap flow on a fresh VM with nothing pre-installed, not just the dev machine.

**Warning signs:**
- Bootstrap progress indicator spins indefinitely on "Installing dependencies..."
- `child.stdout` produces no data for > 30 seconds mid-install.
- Main-process log shows the subprocess is alive but writing nothing.
- Manual run of the install command in a terminal shows a confirmation prompt.

**Phase to address:** Foundational — every installer invocation in the bootstrap must be audited for interactive prompts before the first user-facing build. This is the riskiest UX surface per PROJECT.md.

---

### Pitfall 9: Local File Server Path Traversal and Port Collision

**What goes wrong:**
**Path traversal:** The local HTTP server serves files rooted at `output/`. A naively-written handler uses `path.join(outputRoot, requestedPath)` and resolves the result without checking that it stays within `outputRoot`. A request for `/../../../etc/passwd` or `/../electron/main.js` escapes the root. Because the server is localhost-only, this is exploitable by any other process on the machine (including malicious web pages via `localhost` fetch if CORS is not locked).

**Port collision:** The app picks a random port at launch. If a second instance of the app is launched (double-click while already running), it picks a different random port, but the file watcher WebSocket path is hardcoded in the iframe src. The second instance's viewer connects to the wrong server. Worse: if another app on the system is already listening on the chosen port, `server.listen()` throws and the entire viewer fails to load.

**Why it happens:**
Path traversal: developers trust `path.join` without remembering it does not resolve symlinks or normalize `..` sequences until after the join. Port collision: random ports seem safe but collide more than developers expect, especially on developer machines running many services.

**How to avoid:**
- Path traversal: after joining and resolving (`path.resolve`), assert that the result starts with `outputRoot + path.sep`. Reject any request that fails this check with a 403.
- Port collision: on `server.listen()` error `EADDRINUSE`, retry with a new random port up to 5 times. Store the bound port in the main-process app config and pass it to the renderer via IPC. Never hardcode it in a URL.
- Single-instance lock: call `app.requestSingleInstanceLock()` at startup. If the lock is not granted, focus the existing window and exit. This prevents the double-instance scenario entirely.
- Bind explicitly to `127.0.0.1` (IPv4 loopback), not `0.0.0.0` and not `::1` (IPv6). The deck iframe requests `http://127.0.0.1:<port>/...`; if the server binds to `::1`, requests to `127.0.0.1` will fail on systems where IPv4 and IPv6 loopback are not aliased.

**Warning signs:**
- Requesting `http://127.0.0.1:<port>/../package.json` in the browser returns file contents.
- Second app launch shows viewer with no content.
- Viewer iframe fails to load on systems where `localhost` resolves to `::1` by default (common on modern macOS after Sonoma DNS changes).
- `server.listen()` throws `EADDRINUSE` in main-process logs.

**Phase to address:** Foundational — the HTTP server implementation must include path containment and single-instance lock from the first commit. Security is cheapest to add at creation.

---

### Pitfall 10: Deck Iframe CSP Blocking Google Fonts and `deck-stage.js` ES Imports

**What goes wrong:**
The Electron renderer's `Content-Security-Policy` is set conservatively (as it should be). The deck iframe loads `presentation.html` from `http://127.0.0.1:<port>/`. The deck HTML includes a `<link>` to a Google Font or Fontshare CDN font. The CSP on the renderer's `webview` or `BrowserView` frame blocks external font fetches because it does not include `font-src https://fonts.gstatic.com https://api.fontshare.com`. The deck renders with fallback fonts, silently. The user sees the wrong design. The PPTX export also captures the wrong font if generated from within the app.

Separately, `deck-stage.js` is a module with no `type="module"` — it's a plain IIFE. If the HTTP server serves it with `Content-Type: text/plain` (because the extension mapping is incomplete), browsers in strict mode will refuse to execute it.

**Why it happens:**
CSP is added to the Electron `webPreferences` or `<meta>` tag as a blanket policy and font CDN domains are overlooked because they're considered "just fonts." MIME type issues arise because Electron's built-in HTTP handler doesn't know `.js` → `application/javascript` unless explicitly told.

**How to avoid:**
- Set `Content-Security-Policy` on the renderer's main window to allow `font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com https://api.fontshare.com data:`. Allow `style-src` similarly.
- For the iframe specifically (served from the local HTTP server), set the HTTP response header `Content-Security-Policy` on each response from the local server, scoped per content type. The iframe inherits the embedding frame's CSP unless the HTTP server sends its own; sending its own is safer.
- Set explicit `Content-Type` headers in the local HTTP server for every file extension: `.js` → `application/javascript`, `.css` → `text/css`, `.html` → `text/html`, `.png` → `image/png`, etc. Do not rely on Electron's default MIME inference.
- Run the bootstrap verifier (`uv run playwright install chromium`) and use the verifier to check that fonts load inside the iframe — `document.fonts.check('48px "Clash Display"')` must return true.

**Warning signs:**
- Browser DevTools shows CSP violation for `fonts.gstatic.com` or `api.fontshare.com` in the renderer console.
- Deck renders with Arial or system-ui instead of the authored font.
- `deck-stage.js` returns as `text/plain` and the console shows "Refused to execute script" errors.
- PPTX screenshots capture wrong fonts, causing a visible quality difference vs. browser view.

**Phase to address:** Early — CSP must be configured alongside the viewer/iframe implementation. The font issue will surface immediately the first time any deck with a CDN font is loaded.

---

### Pitfall 11: ACP Auth-Not-Configured Surfaces as a Cryptic Error

**What goes wrong:**
The user installs the app, completes bootstrap (all deps green), opens a new deck prompt, and types their intent. The ACP adapter spawns, receives the first message, and immediately exits with a non-zero code because `ANTHROPIC_API_KEY` is not set or the Claude Code auth token is missing (`~/.claude/credentials.json` does not exist or is expired). The app shows a generic "Agent disconnected" error or — worse — nothing at all, because the `close` event fires before the first `data` event and the renderer has no handler for pre-first-message exits.

**Why it happens:**
Auth failure is rare in development (developer is always authenticated) and is not exercised in testing. The ACP adapter may emit its auth error to stderr rather than as a JSON-RPC error response, so the app's JSON-RPC response parser never sees it.

**How to avoid:**
- Add an auth check to the bootstrap screen (BOOT-04 scope extends here). Check for `~/.claude/credentials.json` existence and non-expired `expiresAt` field, or check for `ANTHROPIC_API_KEY` env var. Surface any failure as a named bootstrap step: "Claude Code auth — ✗ Not configured. Run `claude` in your terminal and sign in, then relaunch."
- In the ACP adapter's stdio bridge, always listen to `child.stderr` in parallel with `child.stdout`. Buffer the first 2KB of stderr. If the child exits with non-zero before any stdout is received, surface the stderr buffer as the error message to the user.
- Implement a 10-second timeout from ACP child spawn to first JSON-RPC message. If exceeded, kill the child, read stderr, and show: "Agent failed to start. Possible cause: authentication not configured."
- Test the unauth'd failure mode explicitly: launch the app with `ANTHROPIC_API_KEY` unset and `~/.claude/credentials.json` removed.

**Warning signs:**
- ACP child exits immediately (within 2s of spawn) with no stdout data.
- `child.stderr` contains "authentication" or "API key" text.
- Renderer shows no error but chat never streams any tokens.
- Main-process log shows `close` event firing with `code: 1` right after spawn.

**Phase to address:** Foundational — auth error handling must be in place before the first end-to-end test with a real ACP session. Failing silently here is a showstopper for new users.

---

### Pitfall 12: Cross-Platform Playwright Chromium Version Skew Between Python and Node

**What goes wrong:**
The project uses Playwright in two runtimes: Python (via `uv run` for `scripts/verify.py`) and Node (for `scripts/export_pptx.mjs`). Each Playwright SDK pins its own expected Chromium revision. If the Python Playwright version (from `pyproject.toml`) and the Node Playwright version (from `package.json`) are not kept at the exact same version, they reference different Chromium revisions. `playwright install chromium` installs the Node version's Chromium. The Python verifier tries to launch the Python version's expected binary, which may not exist. The verifier fails with "Executable doesn't exist" at runtime, not at bootstrap.

Additionally, the Chromium binary is ~600MB. If both Python and Node install their own copies, the user's disk is unexpectedly hit with 1.2GB. The bootstrap screen must make clear that only one `playwright install chromium` is needed (the Python one, since `pyproject.toml` pins the Python version).

**Why it happens:**
The Playwright Chromium binary path includes the Playwright revision hash in the directory name (e.g., `~/.cache/ms-playwright/chromium-1134/`). Different Playwright versions use different hashes and do not share the binary even if the underlying Chromium version is the same.

**How to avoid:**
- Pin both Python and Node Playwright to the exact same version. Update `pyproject.toml` and `package.json` together in one commit with a comment: "Must stay in sync — same Chromium revision required."
- Add a CI/bootstrap check: compare `uv run python -c "import playwright; print(playwright.__version__)"` output with `node -e "require('playwright/package.json').version" 2>/dev/null` — if they differ, flag as a dependency warning.
- In the bootstrap, run only `uv run playwright install chromium` (Python side). For `scripts/export_pptx.mjs`, use the Python-installed Chromium path by reading `uv run python -c "from playwright._impl._driver import compute_driver_executable; print(compute_driver_executable())"` and passing the Chromium path explicitly to the Node Playwright API via `chromium.launch({ executablePath: '...' })`.
- Document the 600MB disk cost clearly in the bootstrap screen: "Downloading Chromium browser (~600MB) — this is a one-time download used by the verifier and PPTX export."

**Warning signs:**
- `scripts/verify.py` fails with "Executable doesn't exist" after a `npm install` that upgraded Playwright.
- Bootstrap shows Playwright Chromium as green (Node version was re-installed) but verifier fails (Python version points to a different path).
- `du -sh ~/.cache/ms-playwright/` shows two chromium-XXXX directories.
- `uv run python -c "import playwright; print(playwright.__version__)"` and `node -e "require('playwright/package.json').version"` return different values.

**Phase to address:** Foundational — the `pyproject.toml` / `uv.lock` / `package.json` lockfile setup (BOOT-06) must pin both versions and the bootstrap must test the Python-side Chromium launch before marking the check green.

---

### Pitfall 13: AI-Slop Verifier Bypass via Desktop App Interposition

**What goes wrong:**
The "no quality regression" rule (PRD §7, PROJECT.md) requires that the desktop app not interpose on the agent's authoring loop. A subtle violation: if the app rewrites `presentation.html` for Tweaks persistence (TWEAKS-04) or for live-reload triggering, and that rewrite garbles the deck HTML (e.g., truncates the file on a disk-full error, corrupts the EDITMODE block with a partial write, or introduces a BOM), the verifier subagent will run against the corrupted deck and may report a false PASS (if the corruption makes a slide disappear) or false FAIL (if the slide count changes). In either case, the verifier's guarantee is undermined — the desktop app has effectively interposed on the loop.

**Why it happens:**
Filesystem writes from the app (Tweaks persistence) and from the agent (Claude Code's `Write` tool) share no lock. The app uses `fs.writeFileSync` (or `fs.promises.writeFile`) which is atomic on POSIX for small files but not guaranteed on Windows (no `O_TMPFILE`-style atomic replace). A crash mid-write leaves a partial file.

**How to avoid:**
- Use an atomic write pattern for all app-side deck mutations: write to a `.tmp` file in the same directory, then `fs.rename` (atomic on same-filesystem POSIX; atomic on Windows NTFS with `MoveFileEx(MOVEFILE_REPLACE_EXISTING)`).
- After every app-side write to `presentation.html`, validate the result: parse the speaker-notes JSON block, count `<section>` elements, check for the `<deck-stage>` tag. If validation fails, restore from the pre-write backup.
- Keep a backup copy (`presentation.html.bak`) before every Tweaks write. If the post-write validation fails, restore the backup and alert the user: "Tweaks could not be saved — deck file may be corrupted."
- Log all app-side deck mutations to the observability pipeline (see Pitfall 14) so they can be correlated with agent write events in post-mortem analysis.

**Warning signs:**
- Verifier reports a slide count different from what the user sees in the viewer.
- `presentation.html` is smaller than its previous backup.
- EDITMODE block is present but contains invalid JSON (detectable with `JSON.parse`).
- Verifier oscillates between PASS and FAIL across iterations with no agent edit between runs.

**Phase to address:** Early — Tweaks write-back (TWEAKS-04) must implement atomic writes and post-write validation from day one. This is a data-integrity contract, not a polish item.

---

### Pitfall 14: No Unified Logging Path Across Four Runtimes

**What goes wrong:**
The system has four log sources: (1) Electron main process (`console.log`/`console.error`), (2) Electron renderer (`console.log` visible in DevTools), (3) ACP adapter stderr/stdout, (4) Python subprocess stdout/stderr (`uv run python` + `uv run playwright`). A user reports "deck generation failed" with no error shown in the UI. The developer has no place to look: main-process logs go to stderr of the Electron launch (not visible to a packaged user), renderer logs require opening DevTools, Python logs are discarded because no one pipes `child.stderr` to a log file.

**Why it happens:**
Each runtime's logging is wired independently and only during development. In production builds, `console.log` is suppressed by Electron's default behavior; Python subprocess stderr is never captured; ACP stderr is read only for error-state detection.

**How to avoid:**
- Implement a central log sink in the main process: a rotating file logger (e.g., `electron-log` or a custom implementation using `fs.appendFile`) that writes timestamped, level-prefixed, source-tagged entries to `~/Library/Logs/<AppName>/main.log` (macOS) or `%APPDATA%\<AppName>\logs\main.log` (Windows).
- Route all `console.log/warn/error` calls in main through this logger (override or wrap them at startup).
- Pipe `child.stderr` and `child.stdout` (non-JSON-RPC content) from the ACP adapter to the log file with the tag `[acp]`.
- Pipe `stderr` from every Python subprocess (`uv run ...`) to the log file with the tag `[python]`.
- Expose a "Copy log path" button in the app's help/about screen so users can share logs when reporting issues.
- In the renderer, send `console.error` calls to main via IPC so they appear in the same log file with the tag `[renderer]`.

**Warning signs:**
- Developer has to reproduce a user-reported bug before they can see any log output.
- "Why did it fail?" debugging requires attaching a debugger to a packaged app.
- ACP sessions silently terminate with no log entry explaining why.
- Python verifier exits non-zero but no log shows the error message.

**Phase to address:** Foundational — logging infrastructure must be in place before the first end-to-end integration test. Debugging without logs is prohibitively expensive at every subsequent phase.

---

### Pitfall 15: Cold-Start Latency Hiding Behind an Empty Chat Pane

**What goes wrong:**
The user types their deck intent and presses Enter. The ACP adapter takes 3–5 seconds to start (Node process spawn + Claude Code CLI initialization + ACP handshake + first LLM call). During this time the chat pane shows nothing — no spinner, no "connecting" state, no partial output. The user assumes the Enter key didn't register and submits again. This creates a double-session or a double-message, which sends `/deck <prompt>` twice to the same session, causing the agent to generate two decks or start an unexpected second generation workflow.

**Why it happens:**
The ACP spawn is async from the renderer's perspective. The first observable event (a JSON-RPC notification) arrives seconds later. The renderer does nothing between "user submitted" and "first token arrives."

**How to avoid:**
- Immediately on form submit: disable the composer, show an animated "Connecting to agent..." indicator in the chat pane, and log a timestamp in the main process.
- Break the cold-start into observable sub-steps in the UI: "Starting agent (1/3)..." → "Handshaking (2/3)..." → "Sending message (3/3)..." → first token streams. Each step is wired to actual IPC events from main.
- If the first JSON-RPC message is not received within 10 seconds, surface an error: "Agent is taking longer than expected. Check that Claude Code is installed correctly."
- Consider pre-warming the ACP session 2–3 seconds after the gallery is shown (before the user clicks "Create new"), so by the time the user submits, the session is already up. This reduces perceived latency from 4s to <1s.

**Warning signs:**
- User submits twice and two deck generations start.
- First message in the chat is a user duplicate.
- Main-process log shows ACP `spawn` and first `data` event separated by >5s.
- `process.hrtime` measurement from spawn to first JSON-RPC message exceeds 5s on a cold start.

**Phase to address:** Early — loading state design must be specified before the first chat-pane implementation. The double-submit bug is particularly damaging and is a direct consequence of missing intermediate states.

---

### Pitfall 16: Distribution Code Signing Gaps Blocking Install on End-User Machines

**What goes wrong:**
**macOS:** An unsigned or ad-hoc signed `.app` shows "Apple cannot verify this app is free from malware" on Gatekeeper-enabled systems (all macOS 10.15+ by default). The user must right-click → Open as a workaround, which many non-technical users will not know to do. Notarization (submitting the app to Apple's notarization service) requires an Apple Developer account ($99/year) and takes 5–30 minutes per build. If notarization is not planned from the start, the signing certificate, entitlements, and build pipeline changes required are a significant retrofit.

**Windows:** An unsigned `.exe` triggers SmartScreen ("Windows protected your PC"). A code-signed `.exe` with an EV certificate eliminates SmartScreen for established publishers; an OV certificate reduces it; no certificate means persistent warnings. EV code signing certificates require a hardware token (HSM or USB token) and are expensive ($300–$500/year). The build pipeline must integrate with the token.

**Why it happens:**
Signing is treated as "something we'll do before release." In practice, distribution builds tested without signing give false confidence. The signing infrastructure (certificates, entitlements, notarization service account, CI secrets) has a long lead time.

**How to avoid:**
- Decide signing strategy before building the first distributable (even for internal testing). Use `electron-builder` with `afterSign` hook for macOS notarization.
- For macOS: acquire an Apple Developer account early. Set up the `APPLE_ID`, `APPLE_TEAM_ID`, `APPLE_APP_SPECIFIC_PASSWORD` CI secrets. Add `hardened-runtime: true` and the required entitlements (`com.apple.security.cs.allow-jit` for any JIT-compiled code in the Electron renderer, `com.apple.security.network.client` for network access).
- Test the full notarization flow on a non-developer-account macOS machine (i.e., Gatekeeper at default settings) before public release.
- For Windows: plan the OV/EV certificate acquisition timeline (can take 1–2 weeks for identity verification). Use `electron-builder`'s `win.certificateFile` / `win.certificatePassword` pipeline integration.
- Include a "download unsigned build" path for power users (with explicit warning) but always ship signed builds as the primary artifact.

**Warning signs:**
- First `electron-builder` distributable shows Gatekeeper warning when tested on a non-developer machine.
- Build pipeline produces `.app` without a `CodeSignature` directory.
- Windows installer triggers SmartScreen on every launch.
- `codesign -v --deep <app>` exits non-zero.

**Phase to address:** Late (distribution phase) — but the Apple Developer account, certificate acquisition, and entitlements design should be addressed no later than the first milestone that produces a distributable. The 1–2 week lead time for certificates can block a release if left too late.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Skip atomic writes for Tweaks persistence, use `fs.writeFileSync` directly | Simpler code | Corrupted deck file on crash or concurrent write; verifier guarantee broken | Never — atomic write is a one-line `fs.rename` after temp-file write |
| Cache bootstrap version check results between launches | Faster startup | Missed regression (user uninstalls Chromium, app doesn't notice) | Never — re-run on every launch per BOOT-05 |
| Pick a fixed local server port (e.g., 3737) instead of a random port | Simpler IPC (no need to pass port) | Collision on second instance or with other apps; second launch fails silently | Never — random port + single-instance lock is the correct model |
| Read `uv`, `node`, `python3` from PATH rather than resolving absolute paths | Simpler bootstrap code | Works in dev (terminal launch), fails in production (Finder/Explorer launch) | Never — always resolve absolute paths |
| Debounce live-reload at 100ms | Reactive feel during generation | Reload storm on multi-write; iframe state lost repeatedly | Only if hot-swap DOM diffing is implemented (no full reload on minor edits) |
| Let ACP adapter stderr go to `/dev/null` | Simplifies stdio bridge | Auth errors and crash reasons are invisible; user gets "agent disconnected" with no explanation | Never — always capture stderr to the log sink |
| Skip Playwright version sync between Python and Node | Fewer constraints to manage | Version skew → verifier fails with cryptic "Executable doesn't exist" after any npm update | Never — pin both to the same version and enforce in bootstrap |
| Ship without code signing for "internal" builds | Faster iteration | Gatekeeper/SmartScreen warnings on first real-user test; signing retrofit is expensive | Only for dev builds shared among the developer team, never for external users |

---

## Integration Gotchas

Common mistakes when connecting to the external services and protocols this app uses.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| ACP JSON-RPC over stdio | Assuming each `data` event is a complete message | ACP messages may be split across multiple `data` events; accumulate bytes and split on the framing delimiter (Content-Length header or newline, per ACP spec) |
| ACP session spawn | Inheriting the Electron renderer's `process.env` for the child | Explicitly construct the child's `env`: copy `process.env`, add resolved `PATH`, add `ANTHROPIC_API_KEY` if present, remove Electron-specific vars like `ELECTRON_RUN_AS_NODE` |
| `uv run <script>` from main process | Passing a relative `cwd` or no `cwd` | Always pass `cwd: <absolute-path-to-repo-root>` so `uv` finds `pyproject.toml` and `.venv/` correctly |
| Playwright Chromium from Python via `uv run` | Checking Chromium presence via `which chromium` or filesystem glob | Use `uv run python -c "from playwright.sync_api import sync_playwright; ..."` — Playwright manages its own binary registry and does not use system PATH |
| File watcher (chokidar or `fs.watch`) | Using `fs.watch` on macOS for the `output/` directory | `fs.watch` on macOS coalesces rapid events; use `chokidar` with `awaitWriteFinish: { stabilityThreshold: 500 }` to avoid triggering on partially-written files |
| postMessage Tweaks bridge across `file://` vs `http://` origins | Calling `contentWindow.postMessage(msg, '*')` | Always specify the explicit target origin (`http://127.0.0.1:<port>`) — using `'*'` leaks messages to any cross-origin listener; using the wrong origin silently drops messages |
| Electron `webview` vs `BrowserView` vs `<iframe>` for the deck | Using `<webview>` (deprecated Electron API) | Use a `BrowserView` or a sandboxed `<iframe>` served from the local HTTP server; `<webview>` has quirks with CSP and will be removed in a future Electron major version |

---

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Gallery thumbnail generation via Playwright screenshot per deck at launch | Gallery opens in <1s for 2 decks; opens in 8–10s for 20 decks | Pre-generate thumbnails and cache as `output/<slug>/thumbnail.png`; regenerate only when `presentation.html` mtime changes | >5 decks in the gallery |
| Sending every ACP stream token as a separate IPC message | Works fine for short messages; noticeable jitter for long streaming responses | Batch tokens into 50ms IPC flush intervals in main; renderer renders batch all at once | Deck generation with >500 tokens/s throughput |
| Full `presentation.html` reload for every file watcher event | 1 reload = acceptable; 20 reloads in 10s = unusable | 800ms trailing debounce; hot-swap for slide-content changes | Agent writing >5 times in a 2-second window |
| Verifier Playwright Chromium cold start per verify run | 2-slide deck: 1.5s overhead (acceptable); 30-slide deck: 1.5s overhead (still fine) | No action needed for current scale | Only matters if verify is called >5 times in a session |
| Large screenshot PNGs (`deviceScaleFactor: 2`) held in memory during PPTX build | Works for 10 slides (~30MB); may OOM on 30+ slides at 4K scale | Reduce `deviceScaleFactor` to 1 for preview; keep 2 only for export. Free each PNG buffer after adding to PPTX | 30-slide deck at `deviceScaleFactor: 2` (~90–150MB in memory) |

---

## Security Mistakes

Domain-specific security issues beyond general web security.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Local HTTP server bound to `0.0.0.0` instead of `127.0.0.1` | Other devices on the local network can access deck files and the WebSocket channel | Always bind to `127.0.0.1` explicitly in `server.listen(port, '127.0.0.1', ...)` |
| Path traversal in local HTTP server | Any process on the machine can read arbitrary files via `http://127.0.0.1:<port>/../../etc/passwd` | After `path.resolve`, assert result is within `outputRoot`; return 403 otherwise |
| `nodeIntegration: true` in the deck iframe's web preferences | A malicious deck (or a compromised CDN font) gains access to Node.js APIs and the filesystem | Keep `nodeIntegration: false` and `contextIsolation: true` on all `BrowserView` / renderer windows; the deck iframe is untrusted third-party content |
| Passing user-supplied deck path directly to `child_process.spawn` args | Path injection if the deck slug contains shell metacharacters | Always use `child_process.spawn(cmd, [arg1, arg2])` array form (never `spawn('cmd ' + arg)`) so arguments are passed literally without shell interpretation |
| EDITMODE JSON block written back to disk with user-supplied keys unvalidated | A deck's Tweaks UI could supply arbitrary JSON keys that corrupt the deck structure or inject script tags | Schema-validate the `edits` object from `__edit_mode_set_keys` before merging: only known string/number/boolean values allowed; reject any key containing `<script` or JSON nesting depth > 2 |
| ACP subprocess spawned with `shell: true` | Shell injection via crafted deck paths or user prompts that contain shell metacharacters | Always `spawn(cmd, args)` with `shell: false`; never use `exec()` with interpolated user input |

---

## UX Pitfalls

Common user experience mistakes specific to this product.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Showing a raw JSON-RPC error when auth fails | User sees `{"code":-32001,"message":"Unauthorized"}` and has no idea what to do | Catch pre-first-message child exits and stderr; map known exit codes to human-readable messages with a clear next step |
| Bootstrap that installs deps without showing progress | User sees a spinner for 5–10 minutes with no feedback during `uv sync` or Chromium download | Stream installer stdout/stderr to a live log view in the bootstrap screen; show download percentage for Chromium |
| Blocking gallery on the first deck load (waiting for thumbnail) | User waits for thumbnails before seeing the gallery UI | Show the gallery skeleton immediately; load thumbnails lazily and fade them in |
| Tweaks button enabled before the deck iframe finishes loading | User clicks Tweaks, the postMessage fires before `deck-stage.js` is ready, and the activation is silently dropped | Gate the Tweaks button on both `__edit_mode_available` message AND `iframe.onload`; debounce re-activation if the iframe reloads |
| No visual indicator distinguishing "agent is thinking" from "agent is stuck" | User cannot tell if the 60s silence is normal reasoning or a crash | Implement a heartbeat: if no IPC message from the ACP session for 30s, show "Agent is still working..." with a cancel option |
| Allowing the user to type in the composer while agent is actively generating | User sends a mid-generation message, creating a confusing interleaved session | Disable the composer during active agent generation; show "Agent is working — your message will be sent when it's done" with a cancel button |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **ACP bridge:** Appears to stream tokens, but `data` events are not accumulated — split messages are silently dropped if the ACP server sends a large response in multiple chunks.
- [ ] **Bootstrap:** All checks show green on the dev machine but fail on a fresh machine because `uv` is found via terminal PATH, not the packaged-app PATH.
- [ ] **Live reload:** Works for 1–2 file writes but storms on rapid generation — debounce not in place.
- [ ] **Tweaks persistence:** EDITMODE block is written back to disk, but write is not atomic — partial writes possible on crash.
- [ ] **Process teardown:** App quits cleanly in dev but leaves zombie processes in the packaged build because `before-quit` handler is async and not awaited.
- [ ] **Local file server:** Serves files correctly but path traversal check is absent — any process on the machine can read outside `output/`.
- [ ] **Auth failure mode:** ACP session appears to start (child spawns) but exits silently — no user-facing error is shown.
- [ ] **Font loading:** Deck renders with correct fonts in the viewer when launched from terminal (internet available, no CSP issues) but fails silently in the packaged build due to missing CSP `font-src` directive.
- [ ] **Playwright version sync:** Both Python and Node Playwright appear healthy independently, but they reference different Chromium revisions — verifier fails after the first `npm update`.
- [ ] **Code signing:** Distributable builds pass internal tests (developer machines skip Gatekeeper) but trigger "unidentified developer" warnings on first real-user install.

---

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Zombie subprocess leak discovered post-ship | MEDIUM | Add `before-quit` cleanup in a hotfix; ship a patch. Advise affected users to restart. |
| ACP session leak causing memory growth | MEDIUM | Add `MAX_LIVE_SESSIONS` guard and session state machine in a patch; no data loss. |
| stdio deadlock discovered in production | HIGH | Requires rewrite of IPC bridge; may need emergency disable of streaming UI; significant user-visible regression. |
| Reload storm breaking UX | LOW | Increase debounce window via a config value; ship as a hotfix without architecture change. |
| EDITMODE race causing lost Tweaks | MEDIUM | Restore from `presentation.html.bak` (if backup was implemented); otherwise manual re-apply from deck re-generation. |
| `uv` not found in packaged build | MEDIUM | Publish emergency patch with updated PATH resolution; add known install locations. |
| Bootstrap false positive (wrong version) | LOW | Update version comparison logic; re-run bootstrap on next launch; no data loss. |
| Path traversal discovered | HIGH | Emergency patch to add containment check; notify users; audit logs for access outside `output/`. |
| CSP blocking fonts | LOW | Add `font-src` directive; ship patch; no data loss. |
| Playwright version skew | MEDIUM | Pin both versions in one commit; re-run `uv run playwright install chromium`; ship patch. |
| Auth failure shows no error | LOW | Add stderr capture and error mapping in a patch. |
| Code signing gaps at release | HIGH | Apple: 3–5 day notarization turnaround; Windows: 1–2 week EV cert turnaround. Ship unsigned with explicit warning while fix is in progress. |

---

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Zombie processes on quit | Foundational (before first subprocess integration) | Quit app in packaged build; verify `ps aux` shows no lingering children |
| ACP session leaks | Foundational (before gallery navigation is built) | Rapid deck-switch stress test; check `ps aux` count stays at 1 |
| stdio deadlock | Foundational (ACP stdio bridge implementation) | Send 10MB synthetic JSON-RPC response; verify stream completes in <10s |
| Reload storm | Early (live-reload feature implementation) | Simulate 20 rapid file writes; verify iframe reloads exactly once |
| EDITMODE race | Early (Tweaks write-back implementation) | Simultaneous agent write + user Tweak; verify EDITMODE block survives |
| `uv` not in PATH | Foundational (bootstrap implementation) | Build packaged app; double-click from Finder/Explorer on fresh VM |
| Bootstrap false positives | Foundational (BOOT-01/BOOT-02) | Install wrong Python version; verify bootstrap reports red |
| Bootstrap interactive prompts | Foundational (BOOT-02) | Fresh VM install; verify no subprocess hangs |
| Playwright version skew | Foundational (BOOT-06 pyproject.toml setup) | Upgrade Node Playwright; verify Python verifier still finds Chromium |
| Path traversal + port collision | Foundational (HTTP server implementation) | Request `/../package.json`; verify 403. Launch twice; verify second instance focuses first. |
| CSP / MIME types | Early (viewer/iframe implementation) | Load CDN-font deck; verify DevTools shows no CSP violations |
| Auth-not-configured | Foundational (ACP bridge implementation) | Remove `~/.claude/credentials.json`; verify user sees actionable error |
| AI-slop verifier bypass | Early (Tweaks write-back + atomic write) | Crash app mid-Tweaks write; verify `presentation.html` is valid HTML with correct slide count |
| Missing logging | Foundational (before any subprocess) | Trigger a Python subprocess failure; verify stack trace appears in log file |
| Cold-start latency / double submit | Early (chat pane implementation) | Submit form; verify composer is disabled immediately; verify no duplicate messages |
| Code signing gaps | Late (distribution phase, before first external user) | Test `.app`/`.exe` on non-developer machine with Gatekeeper/SmartScreen at default settings |

---

## Sources

- PROJECT.md and PRD.md (2026-04-26) — product constraints, success criteria, and architecture decisions
- ARCHITECTURE.md (2026-04-26) — existing deck pipeline, component contracts, and anti-patterns
- STACK.md (2026-04-26) — runtime versions, dependency surface, and existing tech debt
- CONCERNS.md (2026-04-26) — existing bugs, fragile areas, and missing features in the current codebase
- Electron documentation: `app.requestSingleInstanceLock`, `before-quit`, `webPreferences`, `BrowserView` security model
- Node.js documentation: `child_process.spawn` signal behavior on Windows vs. POSIX, pipe buffer limits
- Playwright documentation: Chromium revision management, `playwright install chromium` binary location scheme
- ACP (Agent Client Protocol) specification: stdio JSON-RPC framing, session lifecycle
- macOS Gatekeeper / notarization documentation: entitlements, hardened runtime requirements
- Windows SmartScreen / code signing documentation: OV vs. EV certificate SmartScreen behavior

---
*Pitfalls research for: Electron + Claude Code ACP + Python/uv desktop app (claude-pptx-design)*
*Researched: 2026-04-26*
