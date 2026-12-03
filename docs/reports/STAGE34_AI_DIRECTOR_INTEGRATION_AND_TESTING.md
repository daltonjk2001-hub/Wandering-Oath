# Stage 34 — Native AI Director Integration and Testing

**Status:** MERGED INTO MAIN via PR #10 on 2026-12-03.
**Verified commit:** d5fd195dde77a307026f91872adbce9189ab949d
**Merge commit:** 509242dc9a255b963fabaf420774c8eecefbe3b1
**Branch:** stage-34-ai-director-integration
**Baseline:** Stage 33 merge commit 1642f7f93aaeb7f2ca48671fafa3344e6cd709a3

## 1. Corrected objective

Wandering Oath must provide its own AI Director as part of the game. It must not depend on OpenAI, another hosted model, a third-party account, an API key, paid inference, or an internet connection.

The first provider-backed draft was a departure from that objective. It is being replaced on this branch by an in-repository native Director engine that runs directly in the browser.

## 2. Native Director design

The local engine is composed of five cooperating stages:

1. **Intent classification.** Interprets the player's freeform action into a practical approach such as investigation, stealth, social influence, deception, travel, physical action, medicine, crafting, animal handling, survival, magic, or combat.
2. **Situation evaluation.** Reads the current scene objective and pressure, campaign clocks, player Attributes and Skills, Strain and injuries, inventory and equipment, expedition supplies, fatigue, present NPCs, relationships, motives and limits, plus the active combat/travel state.
3. **Approach planning.** Produces three distinct alternatives. Suggestions are grounded in the recorded campaign and character capabilities. An NPC's cooperation, gear, spells, clues, supplies, or facts are never silently invented.
4. **Rules handoff.** When appropriate, recommends a legal Attribute + Skill check, difficulty, and possible stakes using entries that exist on the character sheet. Structured combat, spellcasting, and active travel retain their dedicated subsystem authority. The Director never rolls.
5. **Outcome interpretation.** Uses only the authoritative result supplied by the rules engine. Success, partial success, failure, automatic resolution, and impossible targets receive different narration. A failure cannot become an arbitrary catastrophe, and a partial must preserve both progress and the declared cost.

A stable hash of the current scene, event sequence, and action gives controlled variation without consuming or altering the campaign's deterministic dice stream.

## 3. Campaign and mechanical authority

- The Director runs in the browser; there is no Director HTTP endpoint and no outbound model request.
- It reads a bounded projection of the current campaign state. The context omits the save database, campaign ID, settings and RNG checkpoint.
- It cannot write campaign state directly. Its narration, focus, choices, and optional check recommendation are passed through the existing campaign command service.
- A player must explicitly choose an approach or accept a suggested check. Selecting a suggestion never submits an action automatically.
- Accepted checks use the existing mixed-dice resolver and deterministic campaign RNG.
- It does not award AP, change Attributes or Skills, create or remove inventory, spend supplies, cast spells, inflict injuries, change NPC/faction relationships, advance clocks or time, or control combat turns.
- Delayed results are rejected if the scene, action, or event sequence has changed.

## 4. Scenario coverage

The replacement test suite exercises:
- Distinct approaches for stealth, social, and investigative player declarations.
- Task difficulty derived from the declared approach and relevant scene pressure/clocks, independent of character Skill rank; the actual mixed-dice pool is checked for mathematical feasibility before a recommendation is made.
- Preservation of player-declared stakes from the action form through Director suggestion and player-confirmed check.
- Deterministic seed variation without consuming campaign RNG; real mixed-dice success, partial, failure, automatic and impossible outcomes.
- Legal Attribute/Skill recommendations.
- Success, partial success, failure, automatic resolution and impossible-target narration based on supplied rules results.
- No generic check recommendation for mundane actions or structured magic, combat, and active travel.
- Use of recorded NPC motives, inventory, supplies, fatigue and clocks.
- Deterministic repeatability and zero campaign-state mutation.
- Untrusted player text, output-shape constraints, and context redaction.
- Campaign reducer persistence, stale-response rejection and player-confirmed check handoff.
- Chromium browser execution with no provider credentials or network call, including saved narration, three approaches, stake preservation, same-action check confirmation, and persisted-journal reopen verification.

## 5. Important limitation

This is our own in-game AI system, not a newly trained large language model. This first native version uses authored narrative structures plus a campaign-aware decision engine. It can classify intent, compare approaches, plan rule-compatible options, and interpret consequences; it does not yet produce unlimited freeform language with the breadth of a hosted language model. That limitation is explicit and the architecture leaves room to deepen its planners, NPC decision logic, world simulation, and narrative library without handing authority to an external service.

## 6. Verification and completion boundary

The former provider/HTTP mock results do not validate this replacement and are not being carried forward as Stage 34 native-engine results. The native-engine CI on commit `a7da0865434aa117f14c297712ed546eeba3ad7d` completed successfully:

- **234/234 Node tests passed**, including the native Director unit and campaign-service integration tests.
- **64/64** independent Stage 20/21 ability regression cases passed.
- Production build passed.
- **82/82** real-browser Chromium assertions passed on Chrome 158.0.8127.107.
- Browser test confirmed actual freeform action narration, three approaches, Agility + Stealth recommendation, preservation of player-declared stakes, separate player confirmation, exactly one roll on the original declared action, and persistence after campaign reopen.
- Browser runtime reported **zero uncaught errors**.

The browser exercised a real rules-engine failure for the Scout's Stealth attempt; unit/scenario tests also fed actual mixed-dice success, partial-success, and failure results to the Director and separately verified automatic and mathematically impossible outcomes.

This is our own in-game decision and narration engine, not a newly trained general-purpose language model. It uses local campaign-aware classification, planning rules, and authored narrative structures. It does not require an external provider, API key, subscription, or network request. Future expansion can deepen NPC autonomous behavior, world simulation, and narrative generation while preserving the campaign rules engine as the mechanical authority.

PR #10 was merged into main at merge commit 509242dc9a255b963fabaf420774c8eecefbe3b1. The native Director is therefore included in the main branch. Stage 35 ability work is tracked separately in PR #11.
