// New-deck composer — Claude-style first-message surface that secretly
// prepends `/deck` to the user's input. Includes flag chips for the
// --use-speak-notes / --no-notes toggle and slide-count hint.

const STARTERS = [
  { icon: "presentation", label: "10-slide pitch about our analytics product, exec audience, follow our brand kit" },
  { icon: "notes", label: "20-minute keynote on the H2 roadmap, with speaker notes" },
  { icon: "spark", label: "6-slide explainer on butter history for a curious general audience" },
  { icon: "deck", label: "12-slide Q1 retrospective for the board — use design-systems/internal.md" },
];

const Composer = ({ onSubmit, onBack }) => {
  const [text, setText] = React.useState("");
  const [notes, setNotes] = React.useState("auto"); // auto | on | off
  const [system, setSystem] = React.useState("auto"); // auto | path | none
  const taRef = React.useRef(null);

  React.useEffect(() => { taRef.current?.focus(); }, []);

  const flags = [];
  if (notes === "on")  flags.push("--use-speak-notes");
  if (notes === "off") flags.push("--no-notes");
  const command = `/deck ${flags.join(" ")}${flags.length ? " " : ""}${text || "…"}`;

  const submit = () => {
    if (!text.trim()) return;
    onSubmit({ text, flags });
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
    if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div style={{ height: "100%", overflow: "auto", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "20px 28px", display: "flex", alignItems: "center", gap: 8 }}>
        <button className="btn btn-ghost" onClick={onBack}>
          <Icon name="back" size={14}/> Library
        </button>
      </div>

      <div style={{
        flex: 1, display: "flex", flexDirection: "column", justifyContent: "center",
        padding: "0 64px 80px", maxWidth: 920, margin: "0 auto", width: "100%",
      }}>
        <div className="fade-up" style={{ marginBottom: 12 }}>
          <span className="eyebrow">New presentation</span>
        </div>
        <h1 className="display fade-up" style={{
          fontSize: 64, fontWeight: 600, lineHeight: 1.0, margin: 0,
          letterSpacing: "-0.03em", textWrap: "balance", animationDelay: "60ms",
        }}>
          What do you want <br/>to <span style={{ color: "var(--accent-deep)" }}>present</span>?
        </h1>
        <p className="fade-up" style={{
          fontSize: 19, lineHeight: 1.45, color: "var(--muted)",
          margin: "24px 0 40px", maxWidth: 620, animationDelay: "120ms",
        }}>
          Describe the deck — slide count, audience, the design system to follow,
          anything. Claude plans, writes, and verifies it. You don't need to
          know the slash command.
        </p>

        {/* Composer card */}
        <div className="glass-strong fade-up" style={{
          padding: 4, animationDelay: "180ms",
          borderRadius: 16,
        }}>
          <div style={{ position: "relative", padding: "20px 22px 14px" }}>
            <textarea
              ref={taRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKey}
              placeholder="A 10-slide pitch about our analytics product. Exec audience. Follow our brand kit at design-systems/acme.md. Slide 4 is the live demo screenshot."
              rows={4}
              style={{
                appearance: "none", border: 0, outline: "none", resize: "none",
                background: "transparent", width: "100%", fontFamily: "inherit",
                fontSize: 18, lineHeight: 1.5, color: "var(--ink)",
                fontWeight: 400,
              }}
            />
          </div>

          <div style={{
            display: "flex", alignItems: "center", gap: 6, padding: "10px 14px",
            borderTop: "0.5px solid var(--rule)",
            background: "rgba(245,246,249,0.6)",
            borderRadius: "0 0 14px 14px",
          }}>
            <FlagToggle
              label="Speaker notes"
              value={notes}
              onChange={setNotes}
              options={[{id:"auto",l:"Auto"}, {id:"on",l:"On"}, {id:"off",l:"Off"}]}
            />
            <button
              onClick={() => {}}
              style={{
                appearance: "none", cursor: "pointer", fontFamily: "inherit",
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "6px 11px", borderRadius: 999,
                border: "0.5px dashed var(--rule-strong)",
                background: "rgba(110,138,255,0.06)",
                color: "var(--accent-deep)", fontSize: 11.5, fontWeight: 500,
              }}>
              <Icon name="sparkle" size={11}/> Attach design system
            </button>
            <span style={{ flex: 1 }}/>
            <span className="mono" style={{ fontSize: 11, color: "var(--muted-soft)", marginRight: 8 }}>
              ⌘↵
            </span>
            <button className="btn btn-primary" onClick={submit}
                    style={{ padding: "8px 14px", fontSize: 13 }}
                    disabled={!text.trim()}>
              <Icon name="send" size={13} stroke={2}/>
              Start
            </button>
          </div>
        </div>

        {/* Command preview — show users what's actually sent */}
        <div className="fade-up" style={{
          marginTop: 14, display: "flex", alignItems: "center", gap: 10,
          fontSize: 12, color: "var(--muted)", animationDelay: "240ms",
        }}>
          <Icon name="terminal" size={13}/>
          <span>First message to Claude Code:</span>
          <code className="mono" style={{
            fontSize: 12, padding: "3px 9px", borderRadius: 6,
            background: "rgba(14,17,25,0.05)", color: "var(--ink-soft)",
            border: "0.5px solid var(--rule)",
            maxWidth: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {command}
          </code>
        </div>

        {/* Starters */}
        <div className="fade-up" style={{ marginTop: 56, animationDelay: "320ms" }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>Or start from a brief</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {STARTERS.map((s, i) => (
              <button key={i}
                      onClick={() => { setText(s.label); taRef.current?.focus(); }}
                      style={{
                        appearance: "none", cursor: "pointer", textAlign: "left",
                        background: "rgba(255,255,255,0.55)",
                        border: "0.5px solid var(--rule)",
                        borderRadius: 10,
                        padding: "14px 16px",
                        display: "flex", alignItems: "flex-start", gap: 12,
                        transition: "background 140ms ease, border-color 140ms ease, transform 80ms ease",
                        fontFamily: "inherit",
                      }}
                      onMouseOver={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.85)"; e.currentTarget.style.borderColor = "var(--accent-edge)"; }}
                      onMouseOut={(e)  => { e.currentTarget.style.background = "rgba(255,255,255,0.55)"; e.currentTarget.style.borderColor = "var(--rule)"; }}>
                <Icon name={s.icon} size={16} style={{ color: "var(--accent-deep)", flexShrink: 0, marginTop: 2 }}/>
                <span style={{ fontSize: 13.5, lineHeight: 1.45, color: "var(--ink-soft)" }}>
                  {s.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const FlagToggle = ({ label, value, onChange, options }) => (
  <div style={{
    display: "inline-flex", alignItems: "center", gap: 4,
    padding: "3px 4px 3px 10px", borderRadius: 999,
    border: "0.5px solid var(--rule)",
    background: "rgba(14,17,25,0.02)",
    fontSize: 12,
  }}>
    <span style={{ color: "var(--muted)", fontWeight: 500 }}>{label}</span>
    {options.map(o => (
      <button key={o.id}
              onClick={() => onChange(o.id)}
              style={{
                appearance: "none", border: 0, cursor: "pointer",
                fontFamily: "inherit", fontSize: 11, fontWeight: 500,
                padding: "4px 9px", borderRadius: 999,
                background: value === o.id ? "var(--ink)" : "transparent",
                color: value === o.id ? "#fff" : "var(--muted)",
                transition: "background 140ms ease, color 140ms ease",
              }}>
        {o.l}
      </button>
    ))}
  </div>
);

window.Composer = Composer;
