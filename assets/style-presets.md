# Style presets

Pre-vetted palettes and font pairings to use when the brief has no brand.
**Avoid the AI-slop defaults** (Inter, Roboto, Arial, system fonts, purple
gradients on white, accent lines under titles).

---

## Font pairings (display + body)

All pairings load from Fontshare or Google Fonts via a single `<link>` tag.
Pick by mood — or rotate to avoid repeating the same pair across decks.

| Mood | Display | Body | Source |
|---|---|---|---|
| Editorial / serious | **Instrument Serif** | **JetBrains Mono** | Google Fonts |
| Bold / contemporary | **Clash Display** | **Satoshi** | Fontshare |
| Warm / narrative | **Fraunces** | **Söhne** (or Manrope) | Google + paid/Manrope free |
| Brutalist / raw | **Bricolage Grotesque** | **IBM Plex Sans** | Google Fonts |
| Playful / toy | **Boldonse** | **Geist Sans** | Google + Geist |
| Luxury / refined | **PP Editorial New** | **Inter Tight** | Pangram (paid) — sub Playfair Display free |
| Technical / report | **JetBrains Mono** (display!) | **Atkinson Hyperlegible** | Google Fonts |
| Magazine | **Boska** | **Switzer** | Fontshare |

### Loading examples

```html
<!-- Fontshare (Clash Display + Satoshi) -->
<link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600,700&f[]=satoshi@400,500,700&display=swap">

<!-- Google Fonts (Instrument Serif + JetBrains Mono) -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;700&display=swap">
```

---

## Palettes (3–4 colors each)

One color should dominate (60–70%), 1–2 supporting tones, one sharp accent.
Hex values are starting points — nudge with `oklch()` if you want harmony
adjustments.

### Paper & Ember (warm, editorial)
```css
--ink:    #1a1a1a;   /* dominant — type */
--paper:  #f4efe6;   /* dominant — bg */
--muted:  #6b6358;
--accent: #c53b1e;   /* punch */
```

### Dusk
```css
--ink:    #eae3d2;
--paper:  #2a2620;
--muted:  #a89e8a;
--accent: #e77c5f;
```

### Midnight Executive
```css
--ink:    #f0ebde;
--paper:  #14110d;
--muted:  #8a8473;
--accent: #ff8a6a;
```

### Forest & Moss
```css
--ink:    #1c2a1f;
--paper:  #ecebe1;
--muted:  #5d6f5e;
--accent: #c8a951;
```

### Ocean Steel
```css
--ink:    #0e1822;
--paper:  #d8dee2;
--muted:  #6b7681;
--accent: #2b8aa6;
```

### Berry & Cream
```css
--ink:    #2b1422;
--paper:  #f7eee7;
--muted:  #7e5b6c;
--accent: #b3324f;
```

### Sage Calm
```css
--ink:    #2a3a35;
--paper:  #ecf1ec;
--muted:  #7a8a85;
--accent: #b8624a;
```

### Charcoal Minimal
```css
--ink:    #f5f5f3;
--paper:  #1a1a1a;
--muted:  #8a8a87;
--accent: #d6cfb6;
```

### Cherry Bold
```css
--ink:    #ffffff;
--paper:  #b91c2c;
--muted:  #f0c8c8;
--accent: #1a1a1a;
```

### Teal Trust
```css
--ink:    #0e3a3a;
--paper:  #f0f6f4;
--muted:  #5d7d7d;
--accent: #d96e2c;
```

---

## Density rules (mirror in every slide)

| Slide type | Cap |
|---|---|
| Title | 1 headline + 1 subtitle, no body |
| Content | ≤ 4–6 bullets, ~12 words each |
| Grid | ≤ 6 cards |
| Code | ≤ 20 visible lines |
| Quote | 1 quote ≤ 30 words |
| Data | 1 chart or stat block + one-line takeaway |

If exceeded → split into two slides. Never shrink type. Never let a slide
scroll.

---

## Avoid (AI-slop checklist)

- Inter, Roboto, Arial, system-ui as a deliberate pick
- Space Grotesk (overused in AI-generated decks)
- Purple gradient on white background
- Accent line / colored bar under titles
- Rounded card with a left-border accent color
- Emoji as icons (only OK if the brand already uses them)
- SVG-drawn imagery instead of real photography or asking the user for assets
- Generic stock-icon iconography (Heroicons + every-card-has-an-icon pattern)
- Centered body paragraphs (titles can center; body should left-align)
