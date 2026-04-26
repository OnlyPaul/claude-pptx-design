// Chat pane — narrow rail (~360px) with full transparency: tool calls,
// file diffs, subagent spawns shown inline. claude.ai/code feel.

const TURNS = [
  { kind: "user", text: "make slide 4 less dense — the code block is fighting the headline" },
  { kind: "thinking", text: "Looking at slide 4. The pre block has 4 lines plus the lede paragraph below it. I'll trim the comments off the bash lines and shorten the lede." },
  { kind: "tool", name: "Read", target: "output/repo-intro/presentation.html", lines: "lines 290-340" },
  { kind: "tool", name: "Edit", target: "output/repo-intro/presentation.html", patch: { add: 4, remove: 7 } },
  { kind: "assistant", text: "Trimmed inline comments off the bash lines and tightened the lede to one sentence. Slide 4 now breathes — the code block sits below the headline instead of competing with it." },
  { kind: "subagent", name: "slide-verifier", status: "running", detail: "Loading deck in headless Chromium…" },
  { kind: "subagent", name: "slide-verifier", status: "passed", detail: "8 / 8 slides clean · no overflow · no AI-slop tropes flagged" },
  { kind: "file", path: "output/repo-intro/presentation.html", action: "Modified", at: "just now" },
  { kind: "user", text: "pull in our brand kit at design-systems/acme.md and re-skin slide 1" },
  { kind: "thinking", text: "Reading the design system file first so I match the actual tokens — Fraunces display, the `--brand-orange` accent, paper background. Then I'll only touch slide 1's tokens, not the layout." },
  { kind: "tool", name: "Read", target: "design-systems/acme.md", lines: "full file" },
  { kind: "tool", name: "Edit", target: "output/repo-intro/presentation.html", patch: { add: 6, remove: 4 } },
  { kind: "assistant", text: "Slide 1 is now on Acme tokens — Fraunces headline, brand orange accent, paper background. Other slides untouched; the rest of the deck still reads in its original system. Tell me if you want it propagated." },
];

const Chat = ({ onBack, onExport }) => {
  const [input, setInput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const scrollRef = React.useRef(null);

  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, []);

  return (
    <div style={{
      height: "100%", display: "grid", gridTemplateRows: "auto 1fr auto",
      background: "linear-gradient(180deg, rgba(255,255,255,0.65), rgba(245,246,249,0.55))",
      backdropFilter: "blur(16px) saturate(1.4)",
      borderRight: "0.5px solid var(--rule)",
    }}>
      {/* Header */}
      <div style={{
        padding: "14px 18px", borderBottom: "0.5px solid var(--rule)",
        display: "flex", alignItems: "center", gap: 10,
        background: "rgba(255,255,255,0.55)",
      }}>
        <button onClick={onBack} className="btn btn-ghost"
                style={{ padding: "5px 10px", fontSize: 12 }}>
          <Icon name="back" size={13}/>
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{
            fontSize: 13, fontWeight: 600, color: "var(--ink)",
            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
          }}>repo-intro</div>
          <div className="mono" style={{
            fontSize: 10.5, color: "var(--muted)", letterSpacing: "0.05em",
            display: "flex", alignItems: "center", gap: 6,
          }}>
            <span className="dot green" style={{ width: 5, height: 5 }}/>
            ACP · claude-sonnet-4-5
          </div>
        </div>
        <button className="btn btn-ghost" style={{ padding: 6 }} title="Settings">
          <Icon name="settings" size={14}/>
        </button>
      </div>

      {/* Transcript */}
      <div ref={scrollRef} style={{ overflow: "auto", padding: "20px 18px 8px" }}>
        {TURNS.map((t, i) => <Turn key={i} turn={t}/>)}
        {streaming && <ThinkingIndicator/>}
      </div>

      {/* Composer */}
      <div style={{
        padding: 12, borderTop: "0.5px solid var(--rule)",
        background: "rgba(255,255,255,0.55)",
      }}>
        <div style={{
          background: "rgba(255,255,255,0.85)",
          border: "0.5px solid var(--rule-strong)",
          borderRadius: 12,
          padding: "10px 12px",
        }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Iterate on the deck…"
            rows={2}
            style={{
              appearance: "none", border: 0, outline: "none", resize: "none",
              background: "transparent", width: "100%",
              fontFamily: "inherit", fontSize: 13, lineHeight: 1.45,
              color: "var(--ink)",
            }}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
            <button className="btn btn-ghost" style={{ padding: 5 }} title="Attach">
              <Icon name="paperclip" size={13}/>
            </button>
            <span className="chip" style={{ padding: "3px 8px" }}>
              <Icon name="folder" size={11}/> output/repo-intro
            </span>
            <span style={{ flex: 1 }}/>
            <button className="btn btn-primary"
                    style={{ padding: "6px 12px", fontSize: 12 }}
                    onClick={() => {
                      if (!input.trim()) return;
                      setStreaming(true);
                      setInput("");
                      setTimeout(() => setStreaming(false), 1800);
                    }}>
              <Icon name="send" size={12} stroke={2}/>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Turn = ({ turn }) => {
  if (turn.kind === "user") {
    return (
      <div style={{
        margin: "8px 0 18px", display: "flex", justifyContent: "flex-end",
      }}>
        <div style={{
          maxWidth: "85%", padding: "10px 14px", borderRadius: 14,
          background: "var(--ink)", color: "#fff",
          fontSize: 13, lineHeight: 1.5,
          boxShadow: "0 1px 0 rgba(255,255,255,0.08) inset, 0 1px 2px rgba(0,0,0,0.12)",
        }}>{turn.text}</div>
      </div>
    );
  }
  if (turn.kind === "thinking") {
    return (
      <div style={{ margin: "16px 0", paddingLeft: 22, position: "relative" }}>
        <div style={{
          position: "absolute", left: 0, top: 4,
          width: 14, height: 14,
        }}>
          <Icon name="sparkle" size={14} stroke={1.5} style={{ color: "var(--muted)" }}/>
        </div>
        <div style={{
          fontSize: 12, lineHeight: 1.5, color: "var(--muted)",
          fontStyle: "italic",
        }}>
          {turn.text}
        </div>
      </div>
    );
  }
  if (turn.kind === "assistant") {
    return (
      <div style={{ margin: "10px 0 18px", display: "flex", gap: 10 }}>
        <div style={{
          width: 22, height: 22, borderRadius: "50%",
          background: "linear-gradient(135deg, var(--accent), #b06bdc)",
          flexShrink: 0,
          boxShadow: "0 1px 2px rgba(0,0,0,0.1), 0 0 0 0.5px rgba(255,255,255,0.4) inset",
        }}/>
        <div style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink)", flex: 1 }}>
          {turn.text}
        </div>
      </div>
    );
  }
  if (turn.kind === "tool") {
    const isEdit = turn.name === "Edit" || turn.name === "Write";
    return (
      <div style={{
        margin: "8px 0 8px 30px",
        background: "rgba(14,17,25,0.03)",
        border: "0.5px solid var(--rule)",
        borderRadius: 8,
        padding: "8px 10px",
        fontSize: 11.5,
        display: "flex", alignItems: "center", gap: 8,
      }}>
        <Icon name={isEdit ? "edit" : (turn.name === "Read" ? "eye" : "tool")} size={11}
              style={{ color: "var(--muted)" }}/>
        <span className="mono" style={{ color: "var(--muted)", letterSpacing: "0.04em" }}>
          {turn.name}
        </span>
        <span className="mono" style={{
          color: "var(--ink-soft)", flex: 1, overflow: "hidden",
          textOverflow: "ellipsis", whiteSpace: "nowrap",
        }}>
          {turn.target.replace("output/repo-intro/", "…/")}
        </span>
        {turn.lines && <span className="mono" style={{ color: "var(--muted)", fontSize: 10.5 }}>{turn.lines}</span>}
        {turn.patch && (
          <span className="mono" style={{ fontSize: 10.5 }}>
            <span style={{ color: "var(--ok)" }}>+{turn.patch.add}</span>
            <span style={{ marginLeft: 6, color: "var(--err)" }}>−{turn.patch.remove}</span>
          </span>
        )}
      </div>
    );
  }
  if (turn.kind === "subagent") {
    return (
      <div style={{
        margin: "10px 0 10px 30px",
        background: "rgba(110,138,255,0.07)",
        border: "0.5px solid rgba(110,138,255,0.28)",
        borderRadius: 8,
        padding: "10px 12px",
        fontSize: 12,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <Icon name="git" size={12} style={{ color: "var(--accent-deep)" }}/>
          <span className="mono" style={{
            fontSize: 10.5, color: "var(--accent-deep)", letterSpacing: "0.06em",
            textTransform: "uppercase", fontWeight: 600,
          }}>
            subagent · {turn.name}
          </span>
          <span style={{ flex: 1 }}/>
          {turn.status === "running" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span className="dot amber" style={{ width: 5, height: 5 }}/>
              <span className="mono" style={{ fontSize: 10.5, color: "var(--muted)" }}>running</span>
            </span>
          )}
          {turn.status === "passed" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span className="dot green" style={{ width: 5, height: 5 }}/>
              <span className="mono" style={{ fontSize: 10.5, color: "var(--ok)" }}>passed</span>
            </span>
          )}
        </div>
        <div style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.4 }}>
          {turn.detail}
        </div>
      </div>
    );
  }
  if (turn.kind === "file") {
    return (
      <div style={{
        margin: "8px 0 14px 30px",
        display: "flex", alignItems: "center", gap: 8,
        fontSize: 11.5, color: "var(--muted)",
      }}>
        <Icon name="file" size={11}/>
        <span className="mono">{turn.action}</span>
        <span className="mono" style={{ color: "var(--ink-soft)" }}>{turn.path}</span>
        <span style={{ flex: 1 }}/>
        <span className="mono" style={{ fontSize: 10.5 }}>{turn.at}</span>
      </div>
    );
  }
  return null;
};

const ThinkingIndicator = () => (
  <div style={{ margin: "16px 0", paddingLeft: 22, position: "relative" }}>
    <div style={{
      position: "absolute", left: 0, top: 4, width: 14, height: 14,
      animation: "spin 1.4s linear infinite",
    }}>
      <Icon name="sparkle" size={14} stroke={1.5} style={{ color: "var(--accent-deep)" }}/>
    </div>
    <div style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
      Thinking…
    </div>
    <style>{`@keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }`}</style>
  </div>
);

window.Chat = Chat;
