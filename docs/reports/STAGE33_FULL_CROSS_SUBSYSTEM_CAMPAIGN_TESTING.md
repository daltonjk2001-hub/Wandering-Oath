# Stage 33 — Full Cross-Subsystem Campaign Testing

**Status:** COMPLETE — automated campaign arcs and regression suite pass.
**Branch:** `stage-33-cross-subsystem-campaign-testing`
**Verified test commit:** `c9167fff6584474ec4d76f4771bc39d78d3e1c13`
**Scope boundary:** Stage 33 tests and verification only. Stage 34 was subsequently implemented and merged via PR #10; this report preserves the original Stage 33 scope.

## 1. What Stage 33 adds

Stage 33 adds `packages/core/test/campaign-arcs.integration.test.mjs`, a persisted, end-to-end campaign test layer above the individual subsystem suites. The tests use the same `RpgCommandService` and file-backed campaign store as the existing application integration tests. They dispatch actual campaign commands, perform deterministic mixed-dice checks, and reload campaign state through a fresh service instance.

No runtime gameplay engine behavior was changed in this stage; the new code is test coverage and campaign fixtures.

## 2. Campaign arc A — five-archetype expedition and guild campaign

The same campaign structure runs for all five canonical archetypes: Vanguard, Scout, Scholar-Mage, Envoy, and Field Medic.

The campaign follows a canal route and tests these connected subsystems in one persistent save:

1. **NPC and social state:** add Mara Venn as an independent NPC; create her relationship with separate Attitude and Trust, motives, limits, obligations, and a contact record.
2. **Faction state:** create the Mossbridge Canal Guild with leadership, internal groups, rivalries, assets, constraints, vulnerabilities, known relationships, public reputation, and NPC membership.
3. **Social resolution outcomes:** resolve the same declared moderate social approach with deterministic seeds that deliberately produce success, partial, and failure outcomes across the five archetypes. The test confirms a social check does not automatically alter lasting relationship values or Faction Standing.
4. **Evidence and faction politics:** attach source text to campaign journal events; change Standing with a cited event; update an evolving faction profile with a separate cited event; record and apply specifically scoped leverage.
5. **Faction/world progression:** create a faction goal clock; record one faction strategic turn in a named downtime interval; advance the clock from a real travel-check event rather than arbitrary elapsed time.
6. **Travel and supplies:** include a willing NPC traveler, prepare and start a route, record a major hazard, resolve a Navigation check, resolve any generated complication, advance one four-hour Watch, account for food and water for both travelers, and close the route.
7. **Crafting and repair:** after arrival, craft a field tool kit from recorded material stock and repair a damaged carried shield through the crafting project engine. Work Sessions use deterministic campaign rolls and actual campaign time.
8. **Persistence and campaign integrity:** reload through a fresh service and verify relationship, faction, leverage, clock, faction turn, route, ration ledger, crafted output, repaired item condition, event order, elapsed time, and the single-PC/independent-NPC model.

The five builds deliberately experience all three social result classes: success, partial, and failure. Outcomes are not forced to the same category for every build.

## 3. Campaign arc B — magic under fire and recovery

A separate solo Field Medic campaign tests a linked combat/recovery sequence:

1. Open the campaign magic profile, unlock Warding, learn Aegis Ward from a recorded mentor source, and stock medical tools, bandages, food, and water.
2. Add a capable hostile NPC and start a structured encounter with the PC as the first actor.
3. Cast and resolve Aegis Ward in combat; verify the persistent magical effect enters the combat snapshot and modifies the PC's Guard.
4. Advance initiative and resolve the NPC's independent attack against the warded PC. The deterministic scenario produces a hit and a Serious injury.
5. Stabilize the injury with Medicine and suitable tools during the PC's turn; verify the injury's treatment state and first Recovery Point.
6. End combat, complete a safe eight-hour Long Rest using carried provisions, consume a bandage, and perform the additional daily Medicine recovery check.
7. Reload the campaign and verify Strain, world time, provisions, inventory consumption, injury recovery/healed state, event history, and the solo PC roster.

This arc checks that the spell, encounter, injury, inventory, supply, rest, and recovery state all coexist in the same campaign record instead of only working in isolated subsystem tests.

## 4. Verification results

Final verified test commit: `c9167fff6584474ec4d76f4771bc39d78d3e1c13`.

| Verification | Result |
|---|---:|
| Integrated Node test suite | **221/221 passed** |
| New Stage 33 campaign arcs | **2/2 passed** |
| Five-archetype expedition matrix | **5/5 builds passed** |
| Social outcome coverage | **Success, partial, and failure all exercised** |
| Stage 20/21 ability regression | **64/64 passed** |
| Production build | **Passed** |
| Real Chrome PWA browser smoke | **73/73 passed** |
| Uncaught browser runtime errors | **0** |

Browser verification used Chrome 158.0.8127.107.

- [Successful Stage 33 GitHub Actions run](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47026848683)

The tests are deterministic automated campaign arcs, not human playtesting or an open-ended simulation. The 73 browser assertions continue to verify the existing solo PWA, persistence, and offline UI paths.

## 5. Results and boundaries

- The tested subsystem chain persists through the shared campaign command pipeline and fresh-service reload.
- NPC relationships remain distinct from faction Standing.
- A social check changes the immediate negotiated outcome only; durable relationship and faction changes require separate event-backed commands.
- Leverage remains request-scoped and evidence-backed.
- Goal-clock progress is triggered by a recorded campaign event.
- Travel time and daily provisions are applied through four-hour Watches; the multi-traveler scenario charges for both travelers.
- Crafting and repair consume the correct reserved materials and advance actual campaign time.
- Magic, combat, injury treatment, rest, and daily recovery persist together in one solo campaign without adding an NPC to the player party.

### Explicitly not part of Stage 33

- No AI Director integration, prompt design, model/provider wiring, autonomous scene narration, faction scheduling, or AI-specific tests.
- No new multiplayer/co-op, server synchronization, or live service work.
- No runtime rules-engine changes were made by the Stage 33 test commit.

## 6. Completion boundary

**Stage 33 — Full Cross-Subsystem Campaign Testing: COMPLETE.**

Stage 32 and Stage 33 are complete. Stage 34 was subsequently completed and merged; see the Stage 34 report for its independent implementation evidence.