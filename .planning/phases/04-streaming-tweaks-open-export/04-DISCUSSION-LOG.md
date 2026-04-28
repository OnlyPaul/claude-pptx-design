# Phase 4: Streaming + Iteration + Tweaks + Open Existing + Export + Keyboard — Discussion Log

> **Audit trail only.** Decisions captured in `04-CONTEXT.md` — this log preserves the discussion.

**Date:** 2026-04-28
**Phase:** 04-streaming-tweaks-open-export
**Mode:** discuss (default)
**Areas selected:** all 4 — streaming chat, transcript & open-existing, Tweaks coordination, export & keyboard

---

## Area selection

**Question:** Which areas do you want to discuss for Phase 4?
**User selected:** all four areas
- Streaming chat depth & interrupt UX
- Persistent transcript & open-existing handoff
- Tweaks bridge coordination + button placement
- Export flow + keyboard model

---

## Area 1 — Streaming chat depth & interrupt UX

| Question | Options | User choice |
|---|---|---|
| Tool-call card depth | Design-faithful rich cards / Hybrid (rich for write-class, mono for read-class) / One-line mono (carry D-79) | **Design-faithful rich cards** |
| Stop-button behavior | Keep partial + 'Stopped' badge / Discard / Collapsible '(stopped)' block | **Keep partial + Stopped badge** |
| Auto-scroll resume | Within ~80px of bottom OR pill click / Pill click only / Exact bottom | **Within ~80px of bottom** |
| Copy-to-clipboard target | Raw markdown / Rendered plaintext / Both via menu | **Raw markdown source** |
| Click on deck-file tool card | Jump viewer to changed slide / Reveal in Finder / No-op | **Jump viewer to changed slide** |

**→ Decisions:** D-105, D-106, D-107, D-108, D-109

---

## Area 2 — Persistent transcript & open-existing handoff

| Question | Options | User choice |
|---|---|---|
| Transcript schema | UI-shaped turns / Raw ACP log + index / Hybrid HTML snapshot + events sidecar | **UI-shaped turns** |
| Open-existing handoff shape | Hidden system-style first user message / Visible /deck-resume slash / Fully invisible / Visible plain user message | **Hidden system-style first user message** |
| Reopen transcript replay | Full transcript with divider / Last N + 'show full' toggle / Don't replay | **Full transcript with divider** |
| Transcript persistence timing | Debounced 500ms after each turn + flush on teardown / Per token / Only on teardown | **Debounced + teardown flush** |

**→ Decisions:** D-110, D-111, D-112, D-113

---

## Area 3 — Tweaks bridge coordination + button placement

| Question | Options | User choice |
|---|---|---|
| Tweaks toggle placement in 3.6 viewer toolbar | Right of slide pager (before flex spacer end) / Left after path / Far right after pager | **Right of slide pager (before flex spacer end)** |
| Empty-bridge handling (announce, no controls) | Enabled — deck owns empty state / Disabled — extend contract with hasControls | **Enabled — deck owns empty state** |
| EDITMODE write timing during streaming | Write immediately + queue notice / Defer write until turn ends / Write immediately, defer notice | **Write immediately + queue notice** |
| Rapid-edit rate limit | 250ms trailing debounce / Per event + 1Hz notice / No throttle | **250ms trailing debounce** |
| 'Re-read deck' notice UX | Visible muted system row collapsed / Hidden / Full visible user message | **Visible muted system row, collapsed** |

**→ Decisions:** D-114, D-115, D-116, D-117, D-118

---

## Area 4 — Export flow + keyboard model

| Question | Options | User choice |
|---|---|---|
| Export trigger path | Synthetic user message / Direct main spawn / Synthetic + chat-side widget | **Synthetic user message to agent** |
| Export success surface | Toast in viewer header with Reveal / In-chat artifact card with Reveal / Both | **Toast in viewer header** |
| Keyboard focus model | Global except inputs; arrows gated to viewer / All global / Per-pane via Tab | **Global except inputs; arrows viewer-gated** |
| Cmd+, and Cmd+B targets | Cmd+B toggle chat / Cmd+, tooltip flash // Cmd+B toggle chat / Cmd+, silent / Cmd+B toggle Tweaks | **Cmd+B toggle chat, Cmd+, tooltip flash** |

**→ Decisions:** D-119, D-120, D-121, D-122

---

## Phase 2 deferred defects

| Question | Options | User choice |
|---|---|---|
| DEF-01 + DEF-02 fold-in | Fold both into Phase 4 / Leave separate / Only DEF-02 | **Fold both into Phase 4** |

**→ Bundled into 04-06 alongside keyboard work (small log/classifier tweaks; touches session lifecycle which Phase 4 already touches for OPEN-01/02).**

---

## Notes

- Discussion respected scope guardrail: no new capabilities added; all decisions clarify HOW to implement what's in the 16 active REQ-IDs.
- 3.6 D-103 (one-line mono tool markers) explicitly superseded by D-105 — Phase 4 takes ownership of rich tool-card rendering as planned.
- D-104 (3.6 left post-first-message composer alone) is NOT formally superseded, but Phase 4 picks up Stop button addition + small fidelity nudges in 04-02. Planner can decide whether to do a full sweep or stay minimal.
- Plan-phase research is REQUIRED per ROADMAP §Phase 4 (ACP message-edit/retry + graceful turn cancellation).

*Drafted: 2026-04-28*
