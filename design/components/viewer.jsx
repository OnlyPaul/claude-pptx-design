// Viewer pane — fills the dominant right side of the workspace.
// Header (slide picker / present / export), live deck preview, optional
// notes drawer, and the existing Tweaks bridge.

const SLIDES = [
  { kind: "cover",    theme: "dark",  number: "01 / 08", note: "Welcome — this short deck walks through claude-pptx-design, the repo we're standing in right now. The goal is simple: in about five minutes you'll know what this thing is, how to set it up, and how to ask Claude Code to build you a polished slide deck without leaving the terminal." },
  { kind: "headline", theme: "paper", number: "02 / 08", title: "claude.ai/design", note: "Here's the one-line positioning. This repo is a local, open-source equivalent of the slide-deck workflow that runs on claude.ai/design — same fixed canvas, same component, same speaker-notes JSON convention, same QC verifier loop." },
  { kind: "headline", theme: "paper", number: "03 / 08", title: "two minutes.", note: "Setup is three commands and a doctor script. Run scripts/doctor.sh first — it tells you exactly what's missing." },
  { kind: "code",     theme: "paper", number: "04 / 08", note: "The entry point is the slash command /deck. You type it, then describe the deck you want — slide count, audience, tone." },
  { kind: "flag",     theme: "paper", number: "05 / 08", note: "The flag I'm using right now is --use-speak-notes — and it's not just a JSON tag. It flips the entire content strategy. With notes on, slides become more visual and less verbal." },
  { kind: "headline", theme: "paper", number: "06 / 08", title: "present.", note: "Two tools complete the loop. The slide-verifier subagent loads the deck in headless Chromium, screenshots every slide, captures console errors, and flags AI-slop tropes." },
  { kind: "grid3",    theme: "paper", number: "07 / 08", title: "PowerPoint.", note: "Three export paths cover most needs. PDF is free — open the deck in any browser, hit Cmd-P, save as PDF." },
  { kind: "title",    theme: "dark",  number: "08 / 08", title: "Open Claude Code", note: "That's the tour. To start your first deck, open this folder in Claude Code and type slash deck followed by a brief — slide count, audience, tone." },
];

const Viewer = ({ onExport, deckPath = "output/repo-intro/presentation.html",
                  density = "comfortable", showNotes: showNotesProp,
                  showThumbStrip: showThumbStripProp, tweaksOpen, onToggleTweaks }) => {
  const [idx, setIdx] = React.useState(0);
  const [showNotes, setShowNotes] = React.useState(true);
  const [showThumbs, setShowThumbs] = React.useState(true);
  const [reloadFlash, setReloadFlash] = React.useState(false);

  const notesEffective  = showNotesProp  ?? showNotes;
  const thumbsEffective = showThumbStripProp ?? showThumbs;

  React.useEffect(() => {
    const t = setInterval(() => {
      setReloadFlash(true);
      setTimeout(() => setReloadFlash(false), 800);
    }, 12000);
    return () => clearInterval(t);
  }, []);

  const slide = SLIDES[idx];
  const next = () => setIdx(i => Math.min(SLIDES.length - 1, i + 1));
  const prev = () => setIdx(i => Math.max(0, i - 1));

  return (
    <div style={{
      height: "100%", minHeight: 0, display: "grid",
      gridTemplateRows: "44px minmax(0, 1fr) auto",
      background: "linear-gradient(180deg, #1a1d28 0%, #0f1220 100%)",
      position: "relative",
    }}>
      {/* Viewer toolbar */}
      <div style={{
        padding: "0 14px", display: "flex", alignItems: "center", gap: 8,
        borderBottom: "0.5px solid var(--rule)",
        background: "rgba(255,255,255,0.04)",
        backdropFilter: "blur(20px) saturate(1.4)",
        borderBottomColor: "rgba(255,255,255,0.08)",
      }}>
        <Icon name="folder" size={13} style={{ color: "rgba(255,255,255,0.55)" }}/>
        <span className="mono" style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", letterSpacing: "0.05em" }}>
          {deckPath}
        </span>
        {reloadFlash && (
          <span className="chip" style={{
            padding: "2px 8px", fontSize: 10,
            color: "#7be3a8", borderColor: "rgba(70,192,138,0.35)",
            background: "rgba(70,192,138,0.12)",
            animation: "fadeUp 240ms ease",
          }}>
            <span className="dot" style={{ background: "var(--ok)", width: 5, height: 5 }}/> reloaded
          </span>
        )}

        <span style={{ flex: 1 }}/>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button className="btn" style={{ padding: "5px 7px", color: "rgba(255,255,255,0.7)", background: "rgba(255,255,255,0.04)", border: "0.5px solid rgba(255,255,255,0.1)" }} onClick={prev} disabled={idx === 0}>
            <Icon name="back" size={12}/>
          </button>
          <span className="mono" style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", padding: "0 6px", minWidth: 48, textAlign: "center" }}>
            {String(idx + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
          </span>
          <button className="btn" style={{ padding: "5px 7px", color: "rgba(255,255,255,0.7)", background: "rgba(255,255,255,0.04)", border: "0.5px solid rgba(255,255,255,0.1)" }} onClick={next} disabled={idx === SLIDES.length - 1}>
            <Icon name="arrow" size={12}/>
          </button>
        </div>

        <span style={{ width: 1, height: 18, background: "rgba(255,255,255,0.1)", margin: "0 4px" }}/>

        <button className="btn"
                style={{ padding: "5px 9px", fontSize: 11.5,
                  color: notesEffective ? "#fff" : "rgba(255,255,255,0.7)",
                  background: notesEffective ? "rgba(255,255,255,0.14)" : "transparent",
                  border: "0.5px solid rgba(255,255,255,0.12)" }}
                onClick={() => setShowNotes(v => !v)}
                title="Toggle notes">
          <Icon name="notes" size={12}/> Notes
        </button>
        <button className="btn"
                style={{ padding: "5px 9px", fontSize: 11.5,
                  color: tweaksOpen ? "#fff" : "rgba(255,255,255,0.7)",
                  background: tweaksOpen ? "rgba(255,255,255,0.14)" : "transparent",
                  border: "0.5px solid rgba(255,255,255,0.12)" }}
                onClick={onToggleTweaks}
                title="Toggle Tweaks">
          <Icon name="sliders" size={12}/> Tweaks
        </button>
        <button className="btn" style={{ padding: "5px 9px", fontSize: 11.5, color: "rgba(255,255,255,0.7)", background: "transparent", border: "0.5px solid rgba(255,255,255,0.12)" }} title="Present">
          <Icon name="fullscreen" size={12}/> Present
        </button>

        <span style={{ width: 1, height: 18, background: "rgba(255,255,255,0.1)", margin: "0 4px" }}/>

        <button className="btn btn-primary" style={{ padding: "5px 11px", fontSize: 11.5 }} onClick={onExport}>
          <Icon name="download" size={12}/> Export
        </button>
      </div>

      {/* Stage */}
      <div style={{
        position: "relative", overflow: "hidden", minHeight: 0,
        display: "grid",
        gridTemplateColumns: notesEffective ? "1fr 320px" : "1fr 0",
        transition: "grid-template-columns 240ms cubic-bezier(0.2, 0.7, 0.2, 1)",
      }}>
        <div style={{ position: "relative", padding: density === "compact" ? "20px" : "32px", overflow: "hidden" }}>
          <SlideStage slide={slide} idx={idx} reloadFlash={reloadFlash}/>
        </div>
        <NotesPane slide={slide} idx={idx} total={SLIDES.length} visible={notesEffective}/>
      </div>

      {/* Thumb strip */}
      {thumbsEffective && (
        <div style={{
          padding: "10px 14px", display: "flex", gap: 8, alignItems: "center",
          borderTop: "0.5px solid rgba(255,255,255,0.08)",
          background: "rgba(255,255,255,0.04)",
          backdropFilter: "blur(16px) saturate(1.3)",
          overflowX: "auto",
        }}>
          {SLIDES.map((s, i) => (
            <button key={i}
                    onClick={() => setIdx(i)}
                    style={{
                      appearance: "none", border: 0, padding: 0, cursor: "pointer",
                      width: 88, flexShrink: 0, borderRadius: 4,
                      overflow: "hidden", aspectRatio: "16/9",
                      outline: idx === i ? "1.5px solid var(--accent)" : "0.5px solid rgba(255,255,255,0.12)",
                      outlineOffset: idx === i ? "2px" : "0",
                      transition: "outline 140ms ease, transform 80ms ease",
                      background: "white",
                    }}>
              <Thumb {...s} title={s.title || ""}/>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// The slide stage — a 16:9 frame that scales to fit the available area
const SlideStage = ({ slide, idx, reloadFlash }) => {
  const ref = React.useRef(null);
  const innerRef = React.useRef(null);
  const [scale, setScale] = React.useState(1);

  React.useEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const targetW = 1920, targetH = 1080;
      const s = Math.min(w / targetW, h / targetH);
      setScale(s);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ width: "100%", height: "100%", position: "relative", overflow: "hidden" }}>
      <div ref={innerRef} style={{
        position: "absolute", top: "50%", left: "50%",
        width: 1920, height: 1080,
        transform: `translate(-50%, -50%) scale(${scale})`,
        transformOrigin: "center center",
        boxShadow: "0 0 0 0.5px rgba(0,0,0,0.1), 0 24px 60px rgba(0,0,0,0.18), 0 4px 12px rgba(0,0,0,0.08)",
        borderRadius: 8 / scale, overflow: "hidden",
        background: "white",
        transition: "filter 240ms ease",
        filter: reloadFlash ? "brightness(1.04)" : "none",
      }}>
        <FullSlide slide={slide} idx={idx}/>
      </div>
      {/* Reload bloom */}
      {reloadFlash && (
        <div style={{
          position: "absolute", inset: 0,
          background: "radial-gradient(ellipse at center, rgba(110,138,255,0.22), transparent 60%)",
          pointerEvents: "none",
          animation: "fadeUp 600ms ease",
        }}/>
      )}
    </div>
  );
};

// Render a slide at full 1920×1080 (we scale the wrapper). Mirrors the
// repo's deck-stage system — Bricolage display, Plex Mono accents, etc.
const FullSlide = ({ slide, idx }) => {
  // The deck inside the viewer represents an example user output. It uses
  // its OWN design system (here: a sober cream/ink editorial system with
  // a deep ink accent) — independent of the shell's blue accent.
  const themes = {
    dark:  { bg: "#14140e", ink: "#f0ece1", muted: "#a09a8a", accent: "#d6b56a", code: "#0a0a06" },
    paper: { bg: "#f0ece1", ink: "#1c1f17", muted: "#6b6f5e", accent: "#1c1f17", code: "#1c1f17" },
  };
  const p = themes[slide.theme] || themes.paper;

  const wrap = (children) => (
    <div style={{
      width: 1920, height: 1080, padding: "96px 128px",
      background: p.bg, color: p.ink, position: "relative",
      fontFamily: "'IBM Plex Sans', sans-serif",
      display: "flex", flexDirection: "column",
    }}>
      {children}
    </div>
  );

  if (slide.kind === "cover") {
    return wrap(<>
      <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", textTransform: "uppercase", color: p.muted, marginBottom: 56 }}>
        Repository introduction · April 2026
      </div>
      <h1 style={{
        fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 168, fontWeight: 600,
        lineHeight: 0.92, margin: 0, letterSpacing: "-0.035em", textWrap: "balance",
        marginTop: "auto",
      }}>
        claude-pptx-<span style={{ color: p.accent }}>design</span>
      </h1>
      <p style={{ fontSize: 44, lineHeight: 1.3, color: p.muted, margin: "40px 0 0", maxWidth: 1400 }}>
        Designing 1920×1080 slide decks from inside Claude Code — verified, exported, done.
      </p>
      <div style={{ position: "absolute", bottom: 64, left: 128, right: 128, fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, letterSpacing: "0.08em", textTransform: "uppercase", color: p.muted, display: "flex", justifyContent: "space-between" }}>
        <span>github / claude-pptx-design</span>
        <span>{slide.number}</span>
      </div>
    </>);
  }
  if (slide.kind === "title") {
    return wrap(<>
      <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", textTransform: "uppercase", color: p.muted, marginBottom: 56 }}>
        Your turn
      </div>
      <h1 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 168, fontWeight: 600, lineHeight: 0.92, margin: 0, letterSpacing: "-0.035em", marginTop: "auto" }}>
        Open Claude Code.<br/>Type <span style={{ color: p.accent }}>/deck</span>.
      </h1>
      <p style={{ fontSize: 44, lineHeight: 1.3, color: p.muted, margin: "40px 0 0", maxWidth: 1400 }}>
        Add <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 36 }}>--use-speak-notes</span> if you're presenting live. Everything else — palette, fonts, density, QC — is on the house.
      </p>
      <div style={{ position: "absolute", bottom: 64, left: 128, right: 128, fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, letterSpacing: "0.08em", textTransform: "uppercase", color: p.muted, display: "flex", justifyContent: "space-between" }}>
        <span>docs/claude-design-slide-deck-workflow.md</span>
        <span>{slide.number}</span>
      </div>
    </>);
  }
  if (slide.kind === "headline") {
    const headlineText = {
      "claude.ai/design": ["The local twin of", "claude.ai/design."],
      "two minutes.":     ["Get running in", "two minutes."],
      "present.":         ["Verify, then", "present."],
      "PowerPoint.":      ["From browser to", "PowerPoint."],
    }[slide.title] || ["The local twin of", "claude.ai/design."];
    return wrap(<>
      <div style={{ position: "absolute", top: 96, right: 128, fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, letterSpacing: "0.15em", color: p.muted }}>
        {slide.number} · positioning
      </div>
      <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", textTransform: "uppercase", color: p.muted, marginBottom: 56 }}>
        What this repo is
      </div>
      <h2 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 132, fontWeight: 600, lineHeight: 1.0, margin: 0, letterSpacing: "-0.025em", textWrap: "balance" }}>
        {headlineText[0]} <span style={{ color: p.accent }}>{headlineText[1]}</span>
      </h2>
      <p style={{ fontSize: 44, lineHeight: 1.3, color: p.muted, margin: "56px 0 0", maxWidth: 1400 }}>
        Same <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 36 }}>{"<deck-stage>"}</span> component. Same speaker-notes JSON. Same verifier loop. Running entirely from your terminal — no hosted canvas, no sign-in, no upload.
      </p>
    </>);
  }
  if (slide.kind === "code") {
    return wrap(<>
      <div style={{ position: "absolute", top: 96, right: 128, fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, letterSpacing: "0.15em", color: p.muted }}>
        {slide.number} · the entry point
      </div>
      <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", textTransform: "uppercase", color: p.muted, marginBottom: 56 }}>
        The slash command
      </div>
      <h2 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 132, fontWeight: 600, lineHeight: 1.0, margin: 0, letterSpacing: "-0.025em" }}>
        Type <span style={{ color: p.accent }}>/deck</span>, describe the deck.
      </h2>
      <pre style={{
        fontFamily: "'IBM Plex Mono', monospace", fontSize: 30, lineHeight: 1.55,
        background: p.code, color: "#f0ebde", padding: "40px 48px", borderRadius: 4,
        margin: "56px 0 0", maxWidth: 1500,
      }}>
{"> "}/deck 10-slide pitch about our analytics product,
{"  "}exec audience, follow brand-kit.md
      </pre>
    </>);
  }
  if (slide.kind === "flag") {
    return wrap(<>
      <div style={{ position: "absolute", top: 96, right: 128, fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, letterSpacing: "0.15em", color: p.muted }}>
        {slide.number} · the flag in use right now
      </div>
      <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", textTransform: "uppercase", color: p.muted, marginBottom: 56 }}>
        Speaker-notes mode
      </div>
      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 56, color: p.accent, fontWeight: 500 }}>
        --use-speak-notes
      </div>
      <h2 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 96, fontWeight: 600, lineHeight: 1.0, margin: "32px 0 0", letterSpacing: "-0.025em" }}>
        Slides go <span style={{ color: p.accent }}>visual</span>. Detail moves into <span style={{ color: p.accent }}>narration</span>.
      </h2>
      <p style={{ fontSize: 44, lineHeight: 1.3, color: p.muted, margin: "40px 0 0", maxWidth: 1400 }}>
        A JSON array of teleprompter scripts — one entry per slide — auto-attaches to PPTX exports and renders live in the viewer's side panel.
      </p>
    </>);
  }
  if (slide.kind === "grid3") {
    return wrap(<>
      <div style={{ position: "absolute", top: 96, right: 128, fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, letterSpacing: "0.15em", color: p.muted }}>
        {slide.number} · ship it
      </div>
      <div className="mono" style={{ fontSize: 24, letterSpacing: "0.18em", textTransform: "uppercase", color: p.muted, marginBottom: 56 }}>
        Three export paths
      </div>
      <h2 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 132, fontWeight: 600, lineHeight: 1.0, margin: 0, letterSpacing: "-0.025em" }}>
        From browser to <span style={{ color: p.accent }}>PowerPoint</span>.
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 32, marginTop: 64 }}>
        {[
          { num: "01 · PDF", title: "Cmd-P → save", body: "One page per slide via the deck-stage @page rule. Free, fast, slides only.", pill: "browser" },
          { num: "02 · PPTX · pixel", title: "Screenshots mode", body: "One Node script. Pixel-perfect, not editable. Speaker notes attached.", pill: "export_pptx.mjs" },
          { num: "03 · PPTX · native", title: "Editable mode", body: "Vendored pptx skill rebuilds with PptxGenJS shapes. Stakeholders can edit.", pill: "pptx skill" },
        ].map((c, i) => (
          <div key={i} style={{
            background: "rgba(28, 42, 31, 0.04)", border: "1px solid rgba(28, 42, 31, 0.14)",
            padding: "48px 44px", minHeight: 360, display: "flex", flexDirection: "column",
          }}>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, color: p.accent, letterSpacing: "0.12em", marginBottom: 20 }}>{c.num}</div>
            <h3 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 44, fontWeight: 500, margin: "0 0 16px", letterSpacing: "-0.01em" }}>{c.title}</h3>
            <p style={{ fontSize: 26, color: p.muted, lineHeight: 1.45, margin: 0 }}>{c.body}</p>
            <span style={{
              fontFamily: "'IBM Plex Mono', monospace", fontSize: 24, padding: "6px 16px",
              border: "1px solid rgba(28, 42, 31, 0.14)", borderRadius: 999,
              color: p.muted, marginTop: "auto", alignSelf: "flex-start",
            }}>{c.pill}</span>
          </div>
        ))}
      </div>
    </>);
  }
  return wrap(<div>—</div>);
};

const NotesPane = ({ slide, idx, total, visible }) => {
  if (!visible) return <div/>;
  return (
    <aside style={{
      borderLeft: "0.5px solid var(--rule)",
      background: "rgba(20, 17, 13, 0.93)",
      color: "#f0ebde",
      padding: "24px 22px",
      display: "flex", flexDirection: "column",
      backdropFilter: "blur(12px)",
      overflow: "hidden",
    }}>
      <div className="mono" style={{
        fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase",
        color: "#a89e8a", marginBottom: 14,
        display: "flex", alignItems: "center", gap: 8,
      }}>
        <Icon name="notes" size={11}/>
        <span>Speaker notes</span>
        <span style={{ flex: 1 }}/>
        <span>Slide {idx + 1} / {total}</span>
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.6, color: "#e8dfc8", overflow: "auto", flex: 1, fontFamily: "'Inter', sans-serif" }}>
        {slide.note}
      </div>
      <div style={{
        marginTop: 16, paddingTop: 14, borderTop: "0.5px solid rgba(255,255,255,0.08)",
        fontSize: 11, color: "#8a8473", display: "flex", alignItems: "center", gap: 8,
      }}>
        <Icon name="keyboard" size={11}/>
        <span className="mono">F</span> <span>present</span>
        <span style={{ width: 1, height: 10, background: "rgba(255,255,255,0.1)" }}/>
        <span className="mono">←/→</span> <span>nav</span>
      </div>
    </aside>
  );
};

window.Viewer = Viewer;
window.SLIDES = SLIDES;
