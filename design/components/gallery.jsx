// Library — editorial reading-list of decks. Each deck reflects the
// USER's own design system; the shell stays neutral. Hover fans the
// thumbnail stack.

const FAKE_DECKS = [
  {
    slug: "repo-intro",
    title: "claude-pptx-design — repo intro",
    subtitle: "An eight-slide tour of the workflow, the slash command, and the export paths.",
    edited: "12 minutes ago",
    slides: 8,
    system: "default",
    systemLabel: "No system attached",
    accent: "#6e8aff",
    notes: true,
    thumbs: [
      { kind: "cover", theme: "ink", number: "01" },
      { kind: "headline", theme: "paper", title: "claude.ai/design", number: "02" },
      { kind: "code", theme: "paper", number: "04" },
      { kind: "flag", theme: "paper", number: "05" },
    ],
  },
  {
    slug: "q1-board-update",
    title: "Q1 Board Update — Acme analytics",
    subtitle: "Twelve slides on adoption, ARR, and the H2 plan. Built against design-systems/acme.md.",
    edited: "Yesterday, 4:18 pm",
    slides: 12,
    system: "acme",
    systemLabel: "design-systems/acme.md",
    accent: "#d6582b",
    notes: false,
    thumbs: [
      { kind: "title", theme: "acme", title: "Quarter one,", number: "01" },
      { kind: "stat", theme: "acme", title: "Adoption", number: "+184%" },
      { kind: "grid3", theme: "acme", title: "Shipped.", number: "07" },
      { kind: "headline", theme: "acme-dark", title: "what's next", number: "10" },
    ],
  },
  {
    slug: "midnight-keynote",
    title: "Midnight — product keynote",
    subtitle: "A high-contrast launch deck, twenty slides, big imagery. Custom Helvetica + chartreuse.",
    edited: "Apr 22",
    slides: 20,
    system: "midnight",
    systemLabel: "design-systems/midnight.md",
    accent: "#c8ff3a",
    notes: true,
    thumbs: [
      { kind: "cover",    theme: "midnight", number: "01" },
      { kind: "stat",     theme: "midnight", title: "v3.0", number: "v3" },
      { kind: "headline", theme: "midnight", title: "released.", number: "08" },
    ],
  },
  {
    slug: "kraft-cookbook",
    title: "Field notes — a maker's cookbook",
    subtitle: "Twenty-two slides for a community talk. Conversational. Heavy speaker notes. Kraft & charcoal.",
    edited: "Apr 18",
    slides: 22,
    system: "kraft",
    systemLabel: "design-systems/kraft.md",
    accent: "#7a4a2b",
    notes: true,
    thumbs: [
      { kind: "title",    theme: "kraft", title: "Field notes,", number: "01" },
      { kind: "headline", theme: "kraft", title: "the dough", number: "04" },
      { kind: "flag",     theme: "kraft", number: "11" },
    ],
  },
  {
    slug: "kickoff-allhands",
    title: "Engineering all-hands · April",
    subtitle: "Ten slides. Roadmap, hires, the migration. Internal company brand.",
    edited: "Apr 14",
    slides: 10,
    system: "internal",
    systemLabel: "design-systems/internal.md",
    accent: "#3a8f6c",
    notes: false,
    thumbs: [
      { kind: "cover", theme: "internal", number: "01" },
      { kind: "grid3", theme: "internal-paper", title: "Roadmap.", number: "06" },
    ],
  },
];

const Gallery = ({ onOpen, onCreate, healthBanner }) => {
  const [hoverIdx, setHoverIdx] = React.useState(null);
  const [filter, setFilter] = React.useState("all");

  const filtered = FAKE_DECKS.filter(d => {
    if (filter === "notes") return d.notes;
    if (filter === "recent") return d.edited.includes("ago") || d.edited.includes("Yesterday");
    if (filter === "system") return d.system !== "default";
    return true;
  });

  return (
    <div style={{ height: "100%", overflow: "auto", position: "relative" }}>
      {/* Hero / masthead */}
      <div style={{ padding: "56px 64px 32px", maxWidth: 1280, margin: "0 auto" }}>
        <div className="fade-up" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 32 }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: 18 }}>Library · {FAKE_DECKS.length} decks</div>
            <h1 className="display" style={{
              fontSize: 84, fontWeight: 600, lineHeight: 0.95, margin: 0,
              letterSpacing: "-0.035em", textWrap: "balance",
              fontVariationSettings: '"opsz" 96, "SOFT" 50',
            }}>
              Your decks.
            </h1>
            <p style={{
              fontSize: 22, lineHeight: 1.4, color: "var(--muted)",
              maxWidth: 620, margin: "20px 0 0", fontWeight: 400,
            }}>
              Slide decks Claude designed, sitting in <span className="mono" style={{ fontSize: 18, color: "var(--ink-soft)" }}>output/</span>. Open one to keep working, or start something new.
            </p>
          </div>
          <button className="btn btn-primary fade-up" onClick={onCreate}
                  style={{ animationDelay: "120ms", padding: "14px 22px", fontSize: 14 }}>
            <Icon name="plus" size={16} stroke={2}/>
            New presentation
          </button>
        </div>

        {healthBanner && (
          <div className="glass fade-up" style={{
            marginTop: 36, padding: "12px 16px",
            display: "flex", alignItems: "center", gap: 12,
            fontSize: 13, animationDelay: "180ms",
          }}>
            <span className="dot amber"/>
            <span style={{ color: "var(--ink-soft)" }}>{healthBanner}</span>
            <span style={{ flex: 1 }}/>
            <button className="btn btn-glass" style={{ padding: "5px 12px", fontSize: 12 }}>
              Re-run check
            </button>
          </div>
        )}

        {/* Filter rail */}
        <div className="fade-up" style={{
          marginTop: 36, display: "flex", alignItems: "center", gap: 8,
          paddingBottom: 18, borderBottom: "0.5px solid var(--rule)",
          animationDelay: "220ms",
        }}>
          {[
            { id: "all", label: "All" },
            { id: "recent", label: "Recent" },
            { id: "system", label: "Has design system" },
            { id: "notes", label: "With speaker notes" },
          ].map(f => (
            <button key={f.id}
                    onClick={() => setFilter(f.id)}
                    className={filter === f.id ? "btn btn-primary" : "btn btn-ghost"}
                    style={{ padding: "6px 12px", fontSize: 12, fontWeight: 500 }}>
              {f.label}
            </button>
          ))}
          <span style={{ flex: 1 }}/>
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            fontSize: 12, color: "var(--muted)",
          }}>
            <Icon name="search" size={14}/>
            <input
              placeholder="Search by title, slug, design system…"
              style={{
                appearance: "none", border: 0, outline: "none", background: "transparent",
                fontFamily: "inherit", fontSize: 12, color: "var(--ink)",
                width: 240,
              }}
            />
          </div>
        </div>
      </div>

      {/* Reading list */}
      <div style={{ padding: "0 64px 80px", maxWidth: 1280, margin: "0 auto" }}>
        {filtered.map((deck, i) => (
          <article key={deck.slug}
                   className="fade-up"
                   onMouseEnter={() => setHoverIdx(i)}
                   onMouseLeave={() => setHoverIdx(null)}
                   onClick={() => onOpen(deck)}
                   style={{
                     display: "grid",
                     gridTemplateColumns: "1fr 360px",
                     gap: 56,
                     padding: "44px 0 40px",
                     borderBottom: "0.5px solid var(--rule)",
                     cursor: "pointer",
                     animationDelay: `${260 + i * 50}ms`,
                     transition: "padding 240ms cubic-bezier(0.2, 0.7, 0.2, 1)",
                   }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
                <span className="mono" style={{
                  fontSize: 11, color: "var(--muted)", letterSpacing: "0.12em",
                }}>
                  {String(i + 1).padStart(2, "0")} · {deck.slug}
                </span>
                {deck.notes && <span className="chip">notes</span>}
                <span className="chip">{deck.slides} slides</span>
              </div>
              <h2 className="display" style={{
                fontSize: 44, fontWeight: 600, lineHeight: 1.05, margin: 0,
                letterSpacing: "-0.025em", textWrap: "balance",
                color: hoverIdx === i ? "var(--accent-deep)" : "var(--ink)",
                transition: "color 200ms ease",
              }}>
                {deck.title}
              </h2>
              <p style={{
                fontSize: 17, lineHeight: 1.5, color: "var(--muted)",
                margin: "16px 0 0", maxWidth: 560,
              }}>
                {deck.subtitle}
              </p>
              <div style={{
                marginTop: 28, display: "flex", alignItems: "center", gap: 24,
                fontSize: 12, color: "var(--muted)", flexWrap: "wrap",
              }}>
                <span className="mono" style={{ letterSpacing: "0.05em" }}>{deck.edited}</span>
                <span style={{ width: 3, height: 3, borderRadius: "50%", background: "var(--muted)" }}/>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span className="dot" style={{ background: deck.accent, boxShadow: `0 0 8px ${deck.accent}80` }}/>
                  <span className="mono" style={{ letterSpacing: "0.04em" }}>{deck.systemLabel}</span>
                </span>
                <span style={{ width: 3, height: 3, borderRadius: "50%", background: "var(--muted)" }}/>
                <span className="mono" style={{ letterSpacing: "0.05em" }}>output/{deck.slug}/</span>
              </div>
            </div>

            {/* Thumbnail fan — primary thumb on top, others fanning behind on hover */}
            <div style={{ position: "relative", height: 200 }}>
              {deck.thumbs.slice(0, 3).reverse().map((t, ti) => {
                const idx = deck.thumbs.length - 1 - ti;
                const isHover = hoverIdx === i;
                const offset = isHover ? (idx * 18) : (idx * 6);
                const rotate = isHover ? (idx * 2.5 - 2) : (idx * 0.8 - 0.4);
                return (
                  <div key={ti} style={{
                    position: "absolute", inset: 0,
                    transform: `translate(${offset}px, ${-offset * 0.5}px) rotate(${rotate}deg)`,
                    transition: "transform 320ms cubic-bezier(0.2, 0.7, 0.2, 1)",
                    zIndex: deck.thumbs.length - idx,
                    borderRadius: 4,
                    overflow: "hidden",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.10), 0 0 0 0.5px rgba(0,0,0,0.08)",
                    aspectRatio: "16/9",
                  }}>
                    <Thumb {...t}/>
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

window.Gallery = Gallery;
window.FAKE_DECKS = FAKE_DECKS;
