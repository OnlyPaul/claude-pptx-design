# Known Limitations

## CHAT-V2-01 - Message edit/retry (deferred to v2)

**Status:** Documented v1 limitation.

**Why not in v1:** ACP protocol surface (`@agentclientprotocol/sdk@0.20.0`)
does not expose a method to rewind, delete, or edit-and-replay user messages
within a session. Adjacent capabilities (`messageId`, `userMessageId`,
`unstable_forkSession`) provide identification and branching but not in-place
edit. Verified via `acp.d.ts` and `schema.json` on 2026-04-28 (Phase 4
RESEARCH.md Pattern 3).

**Workaround:** User clicks Stop and re-sends. Partial assistant content is
preserved (D-106) so the user can read what the agent had been doing.

**Re-evaluate when:** ACP SDK ships a new release with a message-edit primitive.
Re-check on bump past `@agentclientprotocol/sdk@0.20.0`.
