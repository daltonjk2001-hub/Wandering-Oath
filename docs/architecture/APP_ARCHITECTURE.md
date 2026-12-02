# AI Dungeon Master RPG — Application Architecture v0.1

## Runtime boundary

The application is an offline-first, solo-first browser PWA. The only player character is `activeCharacter`. NPCs are stored in `npcRoster` and are never automatically copied into the PC party.

```text
apps/web
  index.html / app.js / styles.css / sw.js
       |
       v
packages/core
  campaign-state -> canonical campaign seed
  command-service -> stable command ID + Stage 22 outbox service
  campaign-reducer -> deterministic state transitions
  dice -> mixed dice and persisted RNG stream
  progression -> AP costs, ranks, prerequisites and ability purchase previews
       |
       +-----------------------------+
       |                             |
       v                             v
packages/abilities              packages/persistence
  Stage 21 ability engine         Stage 22 command receipt/outbox core
  shared authoritative module     IndexedDB adapter (browser)
                                  JSON-file adapter (Node tests)
```

## Canonical campaign state

`packages/core/src/campaign-state.mjs` defines the full current record shape:

- campaign metadata and schema version;
- exactly one player character, with seven Attributes and nineteen Skills;
- NPC roster, separate from PCs;
- chapter/session and scene state;
- world day, four-hour Watch, and elapsed-time state;
- encounter context and Stage 21 ability ledgers;
- travel-leg/supply, ritual, and project/social placeholders;
- append-only-in-record campaign event history and a bounded 1,000-entry presentation journal;
- deterministic RNG algorithm, current stream state and draw count;
- current ability purchases, purchase disclosures, AP and major milestone flag.

Every command is scoped by campaign ID and unique command ID. Stage 22 commits a successful command's state and receipt within the IndexedDB readwrite transaction. The browser service persists the original command in the pending outbox before dispatch and acknowledges it only after the campaign transaction has returned.

## Command pipeline

1. The UI captures player intent or an explicit GM/maintenance command.
2. `RpgCommandService` creates a stable command ID and enqueues the command in the Stage 22 outbox.
3. `CampaignAbilityService` opens the campaign write transaction and checks command receipt/fingerprint and expected revision.
4. Ability commands are dispatched to the Stage 21 ability engine. Other campaign commands use the deterministic campaign reducer.
5. Rejected commands do not commit the mutated draft. Accepted commands commit state plus the command receipt.
6. The outbox acknowledges the command. A page crash before acknowledgement causes replay with the same ID; the receipt returns the original result without duplicating effects.
7. The UI reloads the latest persisted campaign record and renders a derived view.

## Mixed-dice resolution

One Attribute Core Die is rolled with one Skill pool. Attribute rank 1–5 maps to d4/d6/d8/d10/d12. Skill rank 0–6 maps to no Skill dice, 1d4, 1d6, 2d6, 2d8, 3d8, and 3d10. A normal success is one success. A Surge is two successes plus one Surge Point. The normal pool soft maximum is twelve dice. A target above twice the dice count is rejected as mathematically impossible before consuming RNG state.

The campaign RNG is an explicit Xorshift32 stream stored in canonical campaign state. A successful command commits its updated checkpoint with the roll record. Failed/blocked commands do not commit RNG advancement. Domain events are retained in campaign order; the UI journal is a separate display-oriented history capped at 1,000 entries.

## Persistence and recovery

The browser store uses IndexedDB database `ai-dungeon-master-rpg`, campaign records, command receipts, and a pending command outbox. A campaign command commits its candidate state and receipt in one campaign-store transaction. The original command is queued in the outbox first and acknowledged only after the campaign transaction returns. The store is per browser origin/device profile. It does not synchronize multiple devices or provide multiplayer authority. The JSON-file store is used only by Node integration tests. A separate immutable event-ledger store, compaction/snapshots, backup/export, and cross-device sync remain future persistence hardening work.

## Local director boundary

The current Director fallback gives bounded, rules-aware outcome framing and records journal entries. It is not a connected language model. A future AI provider must return untrusted proposals only; the deterministic command/rules path remains the only authority allowed to mutate campaign state.

## Explicit v0.1 limitations

This is a runnable application foundation and end-to-end vertical slice, not the final complete RPG. The following remain future integrations: full executable spell catalogue and Strain procedures, full tactical combat/harm/injury resolver, complete crafting projects, social/faction clock simulation, content authoring/catalogue browser, real AI Director provider, cloud sync, co-op transport, and production security/release review. Their governing design documents are retained under `docs/rules/`.
