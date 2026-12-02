# Stage 30 — Resources, Inventory, Travel, and Rest Integration

**Status:** COMPLETE — PR #6 merged into `main` on 2026-12-02.  
**Pull request:** [#6 — Stage 30 — Resources, Inventory, Travel, and Rest Integration](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/6)  
**Merge commit:** `0f9d58349fc006d6cd064c176e12ee2c417c555d`.  
**Scope:** One player character per solo campaign; NPCs remain independently tracked and may accompany the PC only when explicitly willing.

## 1. Inventory and equipment

Campaign state now has per-owner inventories for the PC and present NPCs. Items record stable IDs, names, categories, Bulk, quantity, equipped/worn state, quality, and description. Weapons, armor, tools, and gear can be equipped or unequipped. Ranged attacks automatically expend one recorded ammunition unit; once ammunition is declared in an inventory, running out blocks further ranged attacks. Legacy campaigns without ammunition records retain abstract ammunition behavior. Currency is an integer balance. Food, water, fuel, and medicine are tracked in a separate expedition stock ledger.

Load capacity is 6 + Might Rank + Endurance Rank. Current Bulk is derived from item Bulk × quantity. The state reports Unburdened, Burdened (1–3 over capacity), and Overloaded (4+ over capacity). Burdened Athletics/Stealth and overloaded strenuous physical checks apply one Skill-die downgrade. Fatigue also applies one relevant physical Skill-die downgrade; penalties do not stack into multiple die downgrades.

Consumption, currency changes, and supply adjustments require unique operation IDs in addition to the existing command receipt ID. A repeated operation ID is rejected without a second mutation. Item IDs cannot be added twice to the same inventory.

## 2. Expedition supplies

Food and water are consumed once per travel day. Normal conditions require one unit of each per traveler; harsh conditions require two. A provision ledger keyed by travel leg and in-world day prevents a second deduction when multiple Watches occur on the same day. Missing provisions trigger one Endurance + Survival check for that day; a failed or impossible check records Fatigued, and a later failed shortage while Fatigued escalates to Exhausted. Fuel and medicine are tracked as stock and consumed through explicit resource transactions rather than silently deducted.

## 3. Travel

A route records origin, destination, estimated Watches, terrain, weather, pace, daily provision rate, explicitly accompanying willing NPCs, progress, hazards, complications, and a per-Watch log. Departure, one-Watch advancement, interruption, resumption, arrival, and early completion are campaign commands. Each Watch advances world time by exactly four hours, accounts for daily provisions, records route progress, and produces a persistent event/journal entry.

Travel checks use the core mixed-dice resolver and one Attribute plus one appropriate Skill. Supported roles are navigation, scouting, quartermaster, and rearguard. The check record retains declared stakes, result, dice, and any described complication. Hazards are recorded separately; successful checks can clear a linked hazard, and partial checks can mitigate it. Poor results can create explicit complications that are then resolved or accepted with a recorded explanation.

Travel does not advance during structured combat or while a spell/ritual is pending. Interrupted travel retains its route progress and provisioning ledger.

## 4. Rest, injury recovery, Strain, and fatigue

The new Rest command accepts a one-hour Short Rest, eight-hour Long Rest, or twenty-four-hour Recovery Day. It requires safe and uninterrupted conditions, routes Strain recovery through the existing magic engine, and advances canonical campaign time. Long rests can use carried provisions or settlement provisions; carried long rests consume one food and one water unit per traveler.

A safe, provisioned Long Rest applies at most one rest Recovery Point per active, eligible injury per in-world day when basic care is provided. When a travel-day ration was already consumed, that daily food/water provision is credited toward the Long Rest rather than charged twice. Existing Life-Threatening stabilization requirements remain in force. Fatigued clears after an eligible eight-hour Long Rest; Exhausted requires a full safe twenty-four-hour Recovery Day. Rest is blocked during an active Travel Watch; interrupt the route first and retain its previous progress. Scene and chapter boundaries are not fabricated by resting: once-per-scene and once-per-session abilities still refresh only at their real scene/chapter transitions. Existing time-based Strain recovery remains available for backward compatibility, while the player interface now uses the unified Rest command.

## 5. Persistence and anti-duplication

Every new mutation is handled by the existing RpgCommandService → Stage 22 receipt/outbox → campaign reducer → durable state path. Operation IDs protect resource spending if an equivalent action is resent under a new command ID; the Stage 22 receipt protects an identical command replay. Inventory, supply, route, shortage, fatigue, rest, and operation ledgers are part of the canonical saved campaign record. The resource engine is added to the offline service-worker precache.

## 6. Cross-system regression coverage

Stage 30 tests exercise all five canonical builds (Vanguard, Scout, Scholar-Mage, Envoy, Field Medic) through inventory capacity and encumbrance, daily provisioning, normal journeys, harsh shortages, travel interruption/resumption, and arrival. Additional tests cover currency/ammunition/medicine stock, equipment toggles, ranged ammunition expenditure and duplicate-shot protection, exactly-once operation IDs and command replay, navigation checks and hazards, injury recovery, Strain recovery, fatigue clearing thresholds, reload persistence, combat gates, and session-limited ability refresh preservation.

The complete repository workflow must also re-run all prior suites rather than only Stage 30: mixed-dice and campaign commands, the 64 Stage 20/21 ability regression fixtures, Stage 21 executable ability engine, Stage 22 persistence/outbox tests, Stage 25 combat/injury tests, Stage 26 spellcasting/ritual/Strain tests, Stage 27 acquisition/setting gates, Stage 28 catalogue tests, Stage 29 balance simulations, production build, and real Chrome PWA smoke tests. The final successful run is recorded below.

## 7. Preserved boundaries

- Exactly one PC remains in each solo campaign; NPCs remain separately tracked.
- Existing AP costs, mixed-dice face rules, Surge rules, spell Grade/AP/Strain costs, combat turn economy, and the Stage 29 spell catalogue are unchanged.
- Existing Stage 21 travel ability state remains available alongside the richer route record.
- Rest does not itself end a scene/chapter or refresh scene/session abilities.
- The local Director remains a deterministic fallback. No human playtesting is claimed from automated tests.

## 8. Verification

Final pre-merge verification was run against the Stage 30 PR head on 2026-12-02:

- Push workflow: [46979662133](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46979662133) — passed on the final PR head.
- Pull-request workflow: [46979672676](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46979672676) — passed on the same final PR head.
- Integrated Node suite: **195/195 passed** (includes the Stage 30 campaign integration tests and the full earlier subsystem suites).
- Stage 20/21 ability regression: **64/64 passed**.
- Production build: **passed**.
- Real Chrome PWA smoke: **56/56 passed** in Chrome 158.0.8127.107, including the new Stage 30 inventory/equipment, supply, route/Watch, and rest browser flows.
- Browser runtime: **0 uncaught errors**.

The tests are deterministic automated campaign simulations and browser checks. They do not constitute human playtesting. PR #6 was squash-merged into `main` as `0f9d58349fc006d6cd064c176e12ee2c417c555d` after both final-head workflows passed.
