# Stage 35 — Complete Executable Character Abilities

**Status:** Merged to main via [PR #11](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/11). Merge commit: 152d4e575acdf2bb966d5cca4163972774a5fa37.

## Objective

Move the complete purchased-ability catalogue from a mixed descriptive/executable state to one campaign-integrated activation boundary. Every catalogue ID must resolve to a real handler, existing authoritative subsystem, or clearly bounded proposal operation. Ability requests must be ownership-gated and commit through the same campaign reducer, event/journal history, and save service as other player actions.

## Implemented activation coverage

| Family | Abilities | Integrated behavior |
|---|---|---|
| Combat | Combat Readiness, Battlefield Reader, Coordinated Assault, Formation Commander, Battlefield Maestro | Readied carried weapon profile; log-grounded tactical observation; existing Stage 21 encounter-action delegation; live NPC presence/willingness/initiative/action checks; saved Battlefield Maestro plan and later obstacle evidence |
| Expedition | Pack Protocol, Expedition Routine, Expedition Logistics, Remote Outfitter, Uncharted Passage | Prepared quick-access item retrieval; threshold monitoring; current travel-leg supply-unit delegation; recorded local supply access lead; journal-grounded provisional route assessment |
| Social | Etiquette, Negotiation Pivot, Networked Contact, Broker Network, Coalition Architect | Encounter-evidence protocol record; alternative terms for a recorded objection; present-NPC contact lead; two-party meeting proposal; evidence-based faction coalition proposal |
| Crafting / knowledge | Improviser, Diagnostic Mind, Field Engineer, Masterwork Planner, Grand Innovator | Consumed-material temporary aid; evidence-bounded diagnostic next step; recorded target/tool/time-bound adaptation; staged Complex project plan; reviewed innovation proposal awaiting authoring |
| Magic | Spell Shaping, Magical Ward, Counterweave, Ritual Authority, Arcane Architect | Cosmetic detail for a known spell; standard-engine ward casting; standard-engine counterspell reaction; canonical ritual lifecycle delegation; explicit reviewed multi-role ritual framework entry |

The new packages/abilities/src/character-abilities.mjs exports the full catalogue ID set and the common activation boundary. The reducer exposes activateCharacterAbility; the web campaign view exposes the owned-ability selector and request editor. The command service evaluates persistent Expedition Routine warnings and temporary aid expiry after accepted campaign commands.

## Authority and fairness safeguards

- The active character must own the selected ability. Use limits are recorded by their applicable scope: encounter, scene, session, target, social check, travel leg, ritual, or campaign arc.
- Combat/teamwork handlers read current campaign presence and encounter state. Coordinated Assault cannot spend an ally's already-spent Main Action; group participants must be willing and able to act in the relevant window.
- Battlefield Maestro now has a saved preparePlan operation. Its declareContingency operation requires a later player journal action in the same scene that contains the recorded obstacle evidence. The plan and obstacle cannot be supplied together as a one-step claim.
- Expedition Routine must be established from a completed safe rest at the current campaign time or a recorded paused travel leg. Warnings reflect measured supply, wear, or exposure values; they do not prevent the risk.
- Expedition Logistics operates on the current travel leg's supply-unit ledger. Solo reallocation is accepted only at the just-recorded four-hour Watch transition; it does not create supplies or change Watch duration.
- Remote Outfitter, social contact, brokerage, and coalition actions reference recorded places, NPC relationships, or faction goals. They do not force access, consent, attendance, agreement, or faction contributions.
- Improviser consumes ordinary materials and its aid is removed when the scene ends. Field Engineer needs a recorded target, carried tools, and actual four-hour Watches. Project planning does not alter material costs or guarantee quality.
- Spell Shaping changes presentation only. Magical Ward and Counterweave are routed through the existing magic engine. Ritual Authority accepts only rituals in the campaign catalogue.
- Arcane Architect requires explicit multi-participant roles, stages, costs, risks, counters, and interruption metadata. Catalogue entry enables only the existing group ritual lifecycle; it does not imply solo-caster eligibility or automatically adjudicate a ritual's effect.
- The application makes no ability-generated free rolls, bonus dice, extra actions, free supplies, unrecorded hidden-information reveals, permanent equipment, or automatic success.

## Campaign and UI integration

The activation path is wired into the canonical campaign reducer. Successful uses persist an ability result event and journal record through the existing command service. The new campaign integration test creates a save, activates Diagnostic Mind, reloads through a new service instance, and checks the ability record, event, and journal entry.

The current in-game panel is a generic JSON request editor, not 25 distinct guided forms. docs/rules/ABILITY_ACTIVATION_GUIDE_v0.1.md documents the request fields, actions, and boundaries for all catalogue abilities. This is an explicit usability limitation for a later interface pass.

## Verification

The merged code head was verified with 261/261 Node tests, 64/64 independent Stage 20/21 regression cases, a successful production build, and 82/82 Chromium browser assertions with zero uncaught browser errors. The post-merge GitHub Actions run 47129688193 completed successfully.

A green workflow checkpoint at commit 82309ff2c6d39378d6fff7621e4afd4fb3992913 reported:

- 260/260 Node tests passed.
- 64/64 independent Stage 20/21 ability regression cases passed.
- Production build passed.
- 82/82 Chrome 158.0.8127.107 browser assertions passed.
- Zero uncaught browser runtime errors.

After that checkpoint, Stage 35 added a persisted Battlefield Maestro plan workflow and a chronology regression test to ensure that the obstacle appears in a later player action. The latest branch-head workflow must pass before PR #11 should be marked ready or Stage 35 should be treated as fully verified. This report is deliberately clear about the earlier checkpoint versus final-head verification.

## Not claimed as human playtesting

These are automated deterministic rules, reducer, save/reload, and browser checks. They do not replace a human playtest of every ability at a live table or across an open-ended campaign. The generic JSON activation panel also needs a future guided-input UX pass.
