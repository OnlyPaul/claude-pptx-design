// Workspace — split layout: chat rail (~360) + viewer dominant.
// The "deck tweaks" panel here exposes VIEWER-LEVEL knobs (notes pane,
// thumb strip, density of the chrome around the deck). It does NOT
// override the deck's own design system — that belongs to whatever
// system the user attached.

const Workspace = ({ deck, onBack, tweaks, setTweak }) => {
  const [tweaksOpen, setTweaksOpen] = React.useState(false);
  const [exportMenu, setExportMenu] = React.useState(false);

  return (
    <div style={{ height: "100%", minHeight: 0, display: "grid", gridTemplateColumns: `${tweaks.chatWidth || 360}px minmax(0, 1fr)`, gridTemplateRows: "100%", position: "relative", overflow: "hidden" }}>
      <Chat onBack={onBack} onExport={() => setExportMenu(true)}/>
      <Viewer
        onExport={() => setExportMenu(true)}
        deckPath={`output/${deck?.slug || "repo-intro"}/presentation.html`}
        density={tweaks.density}
        showNotes={tweaks.notesPane}
        showThumbStrip={tweaks.thumbStrip}
        tweaksOpen={tweaksOpen}
        onToggleTweaks={() => setTweaksOpen(v => !v)}
      />

      {tweaksOpen && (
        <DeckTweaksPanel
          tweaks={tweaks}
          setTweak={setTweak}
          onClose={() => setTweaksOpen(false)}
        />
      )}

      {exportMenu && (
        <ExportSheet onClose={() => setExportMenu(false)} deck={deck}/>
      )}
    </div>
  );
};

const DeckTweaksPanel = ({ tweaks, setTweak, onClose }) => (
  <div className="glass-strong" style={{
    position: "absolute", right: 22, bottom: 22, width: 320, padding: 16,
    zIndex: 100, animation: "fadeUp 240ms ease",
  }}>
    <div style={{ display: "flex", alignItems: "center", marginBottom: 14 }}>
      <Icon name="sliders" size={13} style={{ color: "var(--accent-deep)", marginRight: 8 }}/>
      <span className="mono" style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 600 }}>
        Viewer
      </span>
      <span style={{ flex: 1 }}/>
      <button onClick={onClose} className="btn btn-ghost" style={{ padding: 4 }}>
        <Icon name="close" size={12}/>
      </button>
    </div>
    <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 12, lineHeight: 1.45 }}>
      Chrome around the deck. The deck's own design system is untouched —
      ask Claude in chat to change anything inside the slides.
    </div>
    <TweakRow label="Notes pane">
      <Toggle value={tweaks.notesPane} onChange={(v) => setTweak("notesPane", v)}/>
    </TweakRow>
    <TweakRow label="Thumb strip">
      <Toggle value={tweaks.thumbStrip} onChange={(v) => setTweak("thumbStrip", v)}/>
    </TweakRow>
    <TweakRow label="Density">
      <Segmented value={tweaks.density} onChange={(v) => setTweak("density", v)}
                 options={[{id:"compact",l:"Compact"}, {id:"comfortable",l:"Roomy"}]}/>
    </TweakRow>
    <TweakRow label="Letterbox">
      <Segmented value={tweaks.letterbox || "soft"} onChange={(v) => setTweak("letterbox", v)}
                 options={[{id:"soft",l:"Soft"}, {id:"black",l:"Black"}, {id:"match",l:"Match"}]}/>
    </TweakRow>
  </div>
);

const TweakRow = ({ label, children }) => (
  <div style={{
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "8px 0", borderTop: "0.5px solid var(--rule)", fontSize: 12,
    gap: 8,
  }}>
    <span style={{ color: "var(--ink-soft)" }}>{label}</span>
    {children}
  </div>
);

const Segmented = ({ value, onChange, options }) => (
  <div style={{ display: "inline-flex", padding: 2, borderRadius: 7, background: "rgba(14,17,25,0.06)" }}>
    {options.map(o => (
      <button key={o.id} onClick={() => onChange(o.id)}
              style={{
                appearance: "none", border: 0, cursor: "pointer",
                fontFamily: "inherit", fontSize: 11, fontWeight: 500,
                padding: "4px 9px", borderRadius: 5,
                background: value === o.id ? "#fff" : "transparent",
                color: value === o.id ? "var(--ink)" : "var(--muted)",
                boxShadow: value === o.id ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
              }}>{o.l}</button>
    ))}
  </div>
);

const Toggle = ({ value, onChange }) => (
  <button onClick={() => onChange(!value)}
          style={{
            appearance: "none", border: 0, cursor: "pointer",
            width: 32, height: 18, padding: 2, borderRadius: 999,
            background: value ? "var(--accent-deep)" : "rgba(14,17,25,0.18)",
            transition: "background 140ms ease",
            position: "relative",
          }}>
    <span style={{
      display: "block", width: 14, height: 14, borderRadius: "50%",
      background: "white", boxShadow: "0 1px 2px rgba(0,0,0,0.18)",
      transform: `translateX(${value ? 14 : 0}px)`,
      transition: "transform 140ms cubic-bezier(0.2, 0.7, 0.2, 1)",
    }}/>
  </button>
);

const ExportSheet = ({ onClose, deck }) => (
  <div style={{
    position: "absolute", inset: 0, zIndex: 200,
    background: "rgba(6, 9, 20, 0.55)",
    backdropFilter: "blur(10px)",
    display: "grid", placeItems: "center",
    animation: "fadeUp 220ms ease",
  }} onClick={onClose}>
    <div className="glass-strong" onClick={(e) => e.stopPropagation()} style={{
      width: 520, padding: 28, borderRadius: 16,
    }}>
      <span className="eyebrow">Export</span>
      <h2 className="display" style={{ fontSize: 32, fontWeight: 600, margin: "8px 0 6px", letterSpacing: "-0.02em" }}>
        Ship the deck.
      </h2>
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "0 0 20px", lineHeight: 1.5 }}>
        Three paths. PDF is free; PPTX modes use the existing scripts and pptx skill —
        the agent runs them, you don't touch the terminal.
      </p>
      {[
        { icon: "file",     title: "PDF",                sub: "One page per slide. Slides only — no notes.", pill: "browser print" },
        { icon: "package",  title: "PPTX · screenshots", sub: "Pixel-perfect, not editable. Speaker notes attached.", pill: "export_pptx.mjs" },
        { icon: "edit",     title: "PPTX · editable",    sub: "Native PptxGenJS shapes. Stakeholders can edit downstream.", pill: "pptx skill" },
      ].map((e, i) => (
        <button key={i} className="btn"
                style={{
                  width: "100%", padding: "14px 16px", marginBottom: 8,
                  display: "flex", alignItems: "center", gap: 14,
                  background: "rgba(255,255,255,0.65)", border: "0.5px solid var(--rule)",
                  textAlign: "left",
                }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8, display: "grid", placeItems: "center",
            background: "var(--accent-soft)", color: "var(--accent-deep)", flexShrink: 0,
          }}>
            <Icon name={e.icon} size={16}/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{e.title}</div>
            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>{e.sub}</div>
          </div>
          <span className="chip">{e.pill}</span>
          <Icon name="arrow" size={14} style={{ color: "var(--muted)" }}/>
        </button>
      ))}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose} className="btn btn-ghost" style={{ fontSize: 12 }}>Cancel</button>
      </div>
    </div>
  </div>
);

window.Workspace = Workspace;
