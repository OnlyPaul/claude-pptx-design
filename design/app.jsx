// App root — owns top-level navigation between Doctor / Gallery / Composer / Workspace,
// plus the global Tweaks state.

const DEFAULT_TWEAKS = /*EDITMODE-BEGIN*/{
  "chrome": "frameless",
  "wallpaper": "aurora",
  "glassBlur": 24,
  "chatWidth": 360,
  "showActivity": true,
  "density": "comfortable",
  "notesPane": true,
  "thumbStrip": true,
  "letterbox": "soft",
  "accent": "#6e8aff",
  "screen": "gallery"
}/*EDITMODE-END*/;

const App = () => {
  const [tweaks, setTweak] = window.useTweaks ? window.useTweaks(DEFAULT_TWEAKS) : [DEFAULT_TWEAKS, () => {}];
  const [screen, setScreen] = React.useState("doctor"); // doctor | gallery | composer | workspace
  const [activeDeck, setActiveDeck] = React.useState(null);

  // Sync with tweak-driven screen jumps
  React.useEffect(() => {
    if (tweaks.screen && tweaks.screen !== screen) setScreen(tweaks.screen);
    // eslint-disable-next-line
  }, [tweaks.screen]);

  // Apply wallpaper tweak
  React.useEffect(() => {
    const desk = document.querySelector(".desktop");
    if (!desk) return;
    const wps = {
      aurora: "radial-gradient(ellipse 70% 60% at 18% 22%, rgba(110, 138, 255, 0.42), transparent 60%), radial-gradient(ellipse 60% 50% at 82% 78%, rgba(176, 102, 220, 0.30), transparent 60%), radial-gradient(ellipse 50% 40% at 60% 50%, rgba(70, 200, 220, 0.10), transparent 70%), linear-gradient(135deg, #060914 0%, #0e1224 50%, #050810 100%)",
      slate:  "radial-gradient(ellipse 80% 60% at 20% 20%, rgba(120, 140, 170, 0.18), transparent 60%), radial-gradient(ellipse 70% 50% at 85% 90%, rgba(40, 60, 90, 0.35), transparent 60%), linear-gradient(135deg, #0c1018 0%, #161c2a 50%, #080b15 100%)",
      plum:   "radial-gradient(ellipse 70% 60% at 22% 24%, rgba(190, 110, 220, 0.32), transparent 60%), radial-gradient(ellipse 60% 50% at 80% 80%, rgba(70, 60, 180, 0.32), transparent 60%), linear-gradient(135deg, #0c0816 0%, #160e26 50%, #08050f 100%)",
    };
    desk.style.background = wps[tweaks.wallpaper] || wps.aurora;
  }, [tweaks.wallpaper]);

  // Apply glass blur
  React.useEffect(() => {
    document.documentElement.style.setProperty("--glass-blur", `${tweaks.glassBlur}px`);
  }, [tweaks.glassBlur]);

  const goScreen = (s) => { setScreen(s); setTweak("screen", s); };

  return (
    <>
      <div className={"window " + (tweaks.chrome === "macos" ? "chrome-macos" : "chrome-frameless")}>
        <Titlebar
          chrome={tweaks.chrome}
          screen={screen}
          deck={activeDeck}
          onHome={() => { setActiveDeck(null); goScreen("gallery"); }}
        />
        <div className="content">
          {screen === "doctor"    && <Doctor onDone={() => goScreen("gallery")}/>}
          {screen === "gallery"   && (
            <Gallery
              onCreate={() => goScreen("composer")}
              onOpen={(d) => { setActiveDeck(d); goScreen("workspace"); }}
              healthBanner="Chromium isn't on its current pin (1.43 → 1.47). Verifier still works."
            />
          )}
          {screen === "composer"  && (
            <Composer
              onBack={() => goScreen("gallery")}
              onSubmit={({ text }) => {
                setActiveDeck({ slug: "new-deck", title: text.slice(0, 40) });
                goScreen("workspace");
              }}
            />
          )}
          {screen === "workspace" && (
            <Workspace
              deck={activeDeck || window.FAKE_DECKS[0]}
              onBack={() => goScreen("gallery")}
              tweaks={tweaks}
              setTweak={setTweak}
            />
          )}
        </div>
      </div>

      {window.AppTweaks && <window.AppTweaks tweaks={tweaks} setTweak={setTweak}/>}
    </>
  );
};

const Titlebar = ({ chrome, screen, deck, onHome }) => {
  const labels = {
    doctor: "First-launch checkup",
    gallery: "Library",
    composer: "New presentation",
    workspace: deck ? `output/${deck.slug || "new-deck"}/` : "Workspace",
  };
  return (
    <div className="titlebar" style={chrome === "macos" ? {} : { gridTemplateColumns: "1fr auto 1fr" }}>
      <div className="traffic" style={{ paddingLeft: chrome === "macos" ? 4 : 0 }}>
        {chrome === "macos" ? (
          <>
            <span className="light r"/>
            <span className="light y"/>
            <span className="light g"/>
          </>
        ) : (
          <>
            <button onClick={onHome} className="tb-btn" title="Library">
              <Icon name="home" size={13}/>
            </button>
            {screen !== "gallery" && (
              <button onClick={onHome} className="tb-btn" style={{ marginLeft: -4, fontSize: 12 }}>
                Library
              </button>
            )}
          </>
        )}
      </div>
      <div className="titlebar-center">
        <span style={{ fontSize: 10 }}>●</span>
        <span>claude-pptx-design</span>
        <span style={{ opacity: 0.4 }}>·</span>
        <span style={{ textTransform: "none", letterSpacing: 0, color: "var(--ink-soft)", fontFamily: "var(--sans-font)", fontSize: 12, fontWeight: 500 }}>
          {labels[screen]}
        </span>
      </div>
      <div className="titlebar-right">
        {chrome !== "macos" && (
          <>
            <button className="tb-btn" title="Doctor"><Icon name="stethoscope" size={13}/></button>
            <button className="tb-btn" title="Settings"><Icon name="settings" size={13}/></button>
          </>
        )}
      </div>
    </div>
  );
};

// ---------- Doctor screen ----------
const DEPS = [
  { key: "node",    label: "Node.js",           detail: "≥ 20",                        cmd: "node --version",                status: "ok",        version: "v20.11.1" },
  { key: "python",  label: "Python",            detail: "≥ 3.10",                      cmd: "python3 --version",             status: "ok",        version: "3.12.4" },
  { key: "uv",      label: "uv",                detail: "Astral's package manager",    cmd: "uv --version",                  status: "installing" },
  { key: "venv",    label: "Project venv",      detail: "uv sync · creates .venv/",    cmd: "uv sync",                       status: "queued" },
  { key: "playwright", label: "Playwright Chromium", detail: "Headless QC browser",     cmd: "uv run playwright install chromium", status: "queued" },
  { key: "node_modules", label: "Node deps",   detail: "pptxgenjs, playwright (node)", cmd: "npm install",                   status: "ok",        version: "342 packages" },
  { key: "soffice", label: "LibreOffice",       detail: "Optional · PDF post-process", cmd: "soffice --version",             status: "skipped" },
];

const Doctor = ({ onDone }) => {
  const [stages, setStages] = React.useState(DEPS);

  React.useEffect(() => {
    let cancel = false;
    const timeline = [
      { i: 2, status: "ok", version: "0.4.18", delay: 1400 },
      { i: 3, status: "installing", delay: 600 },
      { i: 3, status: "ok", version: "23 packages", delay: 1600 },
      { i: 4, status: "installing", delay: 400 },
      { i: 4, status: "ok", version: "Chromium 124.0", delay: 2000 },
    ];
    let acc = 0;
    timeline.forEach(step => {
      acc += step.delay;
      setTimeout(() => {
        if (cancel) return;
        setStages(prev => prev.map((d, idx) => idx === step.i ? { ...d, status: step.status, version: step.version || d.version } : d));
      }, acc);
    });
    return () => { cancel = true; };
  }, []);

  const allDone = stages.every(s => s.status === "ok" || s.status === "skipped");
  const total = stages.filter(s => s.status !== "skipped").length;
  const done  = stages.filter(s => s.status === "ok").length;
  const pct = Math.round(done / total * 100);

  return (
    <div style={{ height: "100%", display: "grid", gridTemplateColumns: "1fr 480px" }}>
      <div style={{ padding: "64px 56px 40px", overflow: "auto", display: "flex", flexDirection: "column" }}>
        <div className="fade-up" style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 12,
            background: "linear-gradient(135deg, rgba(110,138,255,0.18), rgba(70,192,138,0.18))",
            border: "0.5px solid var(--accent-edge)",
            display: "grid", placeItems: "center", color: "var(--accent-deep)",
          }}>
            <Icon name="stethoscope" size={22} stroke={1.5}/>
          </div>
          <div>
            <div className="eyebrow">First launch · 0.3.0</div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>This will only take a moment.</div>
          </div>
        </div>
        <h1 className="display fade-up" style={{
          fontSize: 64, fontWeight: 600, lineHeight: 1.0, margin: 0,
          letterSpacing: "-0.03em", textWrap: "balance", animationDelay: "60ms",
        }}>
          Checking your<br/>system <span style={{ color: "var(--accent-deep)" }}>vitals</span>.
        </h1>
        <p className="fade-up" style={{
          fontSize: 17, lineHeight: 1.55, color: "var(--muted)", margin: "20px 0 0", maxWidth: 460,
          animationDelay: "120ms",
        }}>
          The doctor inspects what's installed, then quietly fetches anything missing — Node, Python, <span className="mono" style={{ fontSize: 14, color: "var(--ink-soft)" }}>uv</span>, the project venv, headless Chromium for QC. Nothing bundled. Everything explicit.
        </p>

        <div className="fade-up" style={{ marginTop: 36, display: "flex", alignItems: "center", gap: 14, animationDelay: "180ms" }}>
          <div style={{
            flex: 1, height: 6, borderRadius: 999,
            background: "rgba(14,17,25,0.08)",
            overflow: "hidden",
          }}>
            <div style={{
              height: "100%", width: `${pct}%`,
              background: "linear-gradient(90deg, var(--accent) 0%, var(--ok) 100%)",
              transition: "width 600ms cubic-bezier(0.2, 0.7, 0.2, 1)",
            }}/>
          </div>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-soft)", minWidth: 80, textAlign: "right" }}>
            {done} / {total} healthy
          </span>
        </div>

        <div style={{ marginTop: "auto", paddingTop: 36, display: "flex", gap: 10, animationDelay: "240ms" }} className="fade-up">
          <button className="btn btn-primary" onClick={onDone} disabled={!allDone}
                  style={{ opacity: allDone ? 1 : 0.5 }}>
            {allDone ? <>Continue <Icon name="arrow" size={13} stroke={2}/></> : "Setting up…"}
          </button>
          <button className="btn btn-ghost" onClick={onDone} style={{ fontSize: 12 }}>
            Skip for now
          </button>
        </div>
      </div>

      <div style={{
        background: "rgba(8, 11, 22, 0.92)",
        borderLeft: "0.5px solid rgba(255,255,255,0.08)",
        padding: "32px 28px",
        overflow: "auto",
        backdropFilter: "blur(12px)",
      }}>
        <div className="mono" style={{
          fontSize: 10, letterSpacing: "0.18em", textTransform: "uppercase",
          color: "#9098ad", marginBottom: 18,
          display: "flex", alignItems: "center", gap: 8,
        }}>
          <Icon name="terminal" size={11}/> scripts/doctor.sh
        </div>
        {stages.map((d, i) => <DepRow key={d.key} dep={d} index={i}/>)}
      </div>
    </div>
  );
};

const DepRow = ({ dep, index }) => {
  const status = {
    ok:         { icon: "check", color: "#7ec97e", label: "ok" },
    installing: { icon: "spin",  color: "#e7c66a", label: "installing" },
    queued:     { icon: "chevd", color: "#8a8473", label: "queued" },
    skipped:    { icon: "x",     color: "#5d5b54", label: "skipped" },
  }[dep.status];

  return (
    <div className="fade-up" style={{
      padding: "12px 0", borderBottom: "0.5px solid rgba(255,255,255,0.06)",
      display: "grid", gridTemplateColumns: "20px 1fr auto", gap: 12, alignItems: "center",
      animationDelay: `${index * 60 + 100}ms`,
    }}>
      <div style={{
        width: 18, height: 18, borderRadius: "50%",
        display: "grid", placeItems: "center",
        background: `${status.color}22`,
        color: status.color,
        animation: dep.status === "installing" ? "spin 1.4s linear infinite" : "none",
      }}>
        <Icon name={status.icon} size={11} stroke={2.5}/>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{
          fontSize: 13, color: "#f0ebde", fontWeight: 500,
          display: "flex", alignItems: "baseline", gap: 8,
        }}>
          <span>{dep.label}</span>
          {dep.version && (
            <span className="mono" style={{ fontSize: 10.5, color: "#a89e8a", letterSpacing: "0.05em" }}>
              {dep.version}
            </span>
          )}
        </div>
        <div className="mono" style={{ fontSize: 10.5, color: "#8a8473", marginTop: 2 }}>
          {dep.cmd}
        </div>
      </div>
      <span className="mono" style={{
        fontSize: 10, color: status.color, letterSpacing: "0.08em", textTransform: "uppercase",
      }}>
        {status.label}
      </span>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById("root")).render(<App/>);
