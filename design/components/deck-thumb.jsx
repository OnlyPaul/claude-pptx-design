// Tiny inline SVG renderings of slide thumbnails. Each "theme" represents
// a DIFFERENT user's design system — the shell stays neutral, decks
// don't share a palette with the app.

const THEMES = {
  // Default repo deck — neutral cream + ink
  paper:  { bg: "#f0ece1", ink: "#1c1f17", muted: "#6b6f5e", accent: "#1c1f17", display: "Bricolage Grotesque" },
  ink:    { bg: "#0e0f0c", ink: "#f0ece1", muted: "#8a8f7a", accent: "#c8b569", display: "Bricolage Grotesque" },

  // Acme corp — warm orange + off-white, traditional editorial
  acme:        { bg: "#f6efe6", ink: "#26190f", muted: "#7a6a55", accent: "#d6582b", display: "Fraunces" },
  "acme-dark": { bg: "#26190f", ink: "#f6efe6", muted: "#a08e75", accent: "#ee7c4f", display: "Fraunces" },

  // Midnight launch — black + chartreuse
  midnight: { bg: "#0a0a0c", ink: "#f5f5f0", muted: "#7d7d80", accent: "#c8ff3a", display: "Helvetica Neue" },

  // Kraft cookbook — paper bag + charcoal
  kraft: { bg: "#cfb89a", ink: "#2a1f10", muted: "#6f5b3f", accent: "#7a4a2b", display: "Bricolage Grotesque" },

  // Internal — sage + dark green
  internal:         { bg: "#0f221b", ink: "#e8efe8", muted: "#7d9088", accent: "#9bd1a8", display: "Inter" },
  "internal-paper": { bg: "#e8efe8", ink: "#0f221b", muted: "#5d7068", accent: "#3a8f6c", display: "Inter" },
};

const ThumbBase = ({ children, theme = "paper" }) => {
  const palette = THEMES[theme] || THEMES.paper;
  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice"
         style={{ display: "block", width: "100%", height: "100%", background: palette.bg, borderRadius: "inherit" }}>
      {typeof children === "function" ? children(palette) : children}
    </svg>
  );
};

const Thumb = ({ kind = "title", theme = "paper", title = "Untitled", number = "01" }) => {
  const layouts = {
    title: (p) => (
      <>
        <text x="20" y="32" fontFamily="IBM Plex Mono" fontSize="6" fill={p.muted} letterSpacing="0.5">YOUR TURN</text>
        <text x="20" y="78" fontFamily={p.display} fontSize="28" fontWeight="600" fill={p.ink} letterSpacing="-0.5">{title.split(" ")[0] || "Open"}</text>
        <text x="20" y="108" fontFamily={p.display} fontSize="28" fontWeight="600" fill={p.ink} letterSpacing="-0.5">
          {title.split(" ")[1] || "the"} <tspan fill={p.accent}>{title.split(" ")[2] || "deck."}</tspan>
        </text>
        <text x="20" y="135" fontFamily="IBM Plex Sans" fontSize="8" fill={p.muted}>Eight slides on the workflow ahead.</text>
        <text x="20" y="170" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">{number}</text>
      </>
    ),
    headline: (p) => (
      <>
        <text x="20" y="22" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">SECTION HEADER</text>
        <text x="290" y="22" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">{number} · POSITIONING</text>
        <text x="20" y="58" fontFamily={p.display} fontSize="20" fontWeight="600" fill={p.ink} letterSpacing="-0.4">A line that</text>
        <text x="20" y="84" fontFamily={p.display} fontSize="20" fontWeight="600" fill={p.accent} letterSpacing="-0.4">{title}.</text>
        <text x="20" y="115" fontFamily="IBM Plex Sans" fontSize="7" fill={p.muted}>Supporting body text rendered in the deck's own</text>
        <text x="20" y="126" fontFamily="IBM Plex Sans" fontSize="7" fill={p.muted}>system. The shell never imposes a palette.</text>
      </>
    ),
    grid3: (p) => (
      <>
        <text x="20" y="22" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">THREE THINGS</text>
        <text x="20" y="48" fontFamily={p.display} fontSize="14" fontWeight="600" fill={p.ink} letterSpacing="-0.3">What we <tspan fill={p.accent}>{title || "shipped"}</tspan>.</text>
        {[0,1,2].map(i => (
          <g key={i}>
            <rect x={20 + i*94} y="68" width="86" height="86" rx="2" fill="none" stroke={p.muted} strokeOpacity="0.25"/>
            <text x={26 + i*94} y="82" fontFamily="IBM Plex Mono" fontSize="5" fill={p.accent} letterSpacing="0.5">{`0${i+1}`}</text>
            <text x={26 + i*94} y="106" fontFamily={p.display} fontSize="9" fontWeight="500" fill={p.ink}>{["Discovery","Build","Launch"][i]}</text>
            <text x={26 + i*94} y="138" fontFamily="IBM Plex Sans" fontSize="5.5" fill={p.muted}>{["Research and","Engineering and","Outreach and"][i]}</text>
            <text x={26 + i*94} y="146" fontFamily="IBM Plex Sans" fontSize="5.5" fill={p.muted}>{["scoping.","iteration.","handoff."][i]}</text>
          </g>
        ))}
      </>
    ),
    code: (p) => (
      <>
        <text x="20" y="22" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">THE SLASH COMMAND</text>
        <text x="20" y="50" fontFamily={p.display} fontSize="16" fontWeight="600" fill={p.ink} letterSpacing="-0.3">Type <tspan fill={p.accent}>/deck</tspan>, describe</text>
        <text x="20" y="70" fontFamily={p.display} fontSize="16" fontWeight="600" fill={p.ink} letterSpacing="-0.3">the deck.</text>
        <rect x="20" y="86" width="280" height="58" fill={p.ink} opacity="0.93" rx="2"/>
        <text x="32" y="106" fontFamily="IBM Plex Mono" fontSize="7" fill={p.muted}>{">"} /deck 10-slide pitch about analytics,</text>
        <text x="32" y="118" fontFamily="IBM Plex Mono" fontSize="7" fill={p.bg}>     exec audience, follow brand-kit.md</text>
        <text x="32" y="134" fontFamily="IBM Plex Mono" fontSize="6" fill={p.muted}># claude plans, writes, opens, verifies</text>
      </>
    ),
    flag: (p) => (
      <>
        <text x="20" y="22" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">SPEAKER-NOTES MODE</text>
        <text x="20" y="60" fontFamily="IBM Plex Mono" fontSize="14" fontWeight="500" fill={p.accent}>--use-speak-notes</text>
        <text x="20" y="92" fontFamily={p.display} fontSize="13" fontWeight="600" fill={p.ink} letterSpacing="-0.3">Slides go <tspan fill={p.accent}>visual</tspan>. Detail moves</text>
        <text x="20" y="108" fontFamily={p.display} fontSize="13" fontWeight="600" fill={p.ink} letterSpacing="-0.3">into <tspan fill={p.accent}>narration</tspan>.</text>
        <text x="20" y="138" fontFamily="IBM Plex Sans" fontSize="6.5" fill={p.muted}>A JSON array of teleprompter scripts</text>
        <text x="20" y="147" fontFamily="IBM Plex Sans" fontSize="6.5" fill={p.muted}>auto-attached to PPTX exports.</text>
      </>
    ),
    stat: (p) => (
      <>
        <text x="20" y="22" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">{(title || "STAT").toUpperCase()}</text>
        <text x="20" y="120" fontFamily={p.display} fontSize="84" fontWeight="700" fill={p.accent} letterSpacing="-3">{number}</text>
        <text x="20" y="148" fontFamily="IBM Plex Sans" fontSize="8" fill={p.muted}>year-over-year, all segments</text>
      </>
    ),
    cover: (p) => (
      <>
        <text x="20" y="32" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">PRESENTATION · APR 2026</text>
        <text x="20" y="92" fontFamily={p.display} fontSize="34" fontWeight="600" fill={p.ink} letterSpacing="-0.7">A new</text>
        <text x="20" y="124" fontFamily={p.display} fontSize="34" fontWeight="600" fill={p.accent} letterSpacing="-0.7">deck.</text>
        <text x="20" y="158" fontFamily="IBM Plex Sans" fontSize="7" fill={p.muted}>Designed by Claude in your design system.</text>
        <text x="290" y="172" textAnchor="end" fontFamily="IBM Plex Mono" fontSize="5" fill={p.muted} letterSpacing="0.5">{number}</text>
      </>
    ),
  };
  return <ThumbBase theme={theme}>{layouts[kind] || layouts.headline}</ThumbBase>;
};

window.Thumb = Thumb;
window.ThumbBase = ThumbBase;
window.THUMB_THEMES = THEMES;
