# Stage 38 — Stage 34 Director Source-Contract Audit

**Status:** Source inspection complete; no model interface or runtime code added by this audit.  
**Audited branch baseline:** `main` at tree `b1eaf890a90b512fcc7c1891e2bf36ed23653345`.  
**Scope:** Existing Stage 34 Director implementation, browser integration, campaign command/reducer boundary, and focused Director tests.  
**Purpose:** Establish the contracts a future language capability must preserve. This document is an audit, not authorization to replace the Director or alter campaign authority.

## 1. Executive conclusion

Stage 34 already implements the in-game Director. It is a deterministic, browser-local decision and narration engine. It classifies player intent, evaluates a bounded campaign projection, plans authored approaches, recommends a rules check when appropriate, and interprets results supplied by the rules engine.

**Stage 38 must not introduce a second Director.** A language model, if later approved, can only be a replaceable language capability beneath the existing Director contract. The existing Director remains the owner of intent/situation decisions, approach policy, subsystem routing, check eligibility, and outcome framing unless a separately approved plan change explicitly says otherwise.

The existing campaign command service and reducer remain authoritative. A model response is never a command, roll, event, discovery, or state mutation.

## 2. Actual source map

| Responsibility | Existing source |
|---|---|
| Campaign-to-Director projection and output validation | `packages/ai-director/src/director-contract.mjs` |
| Intent classification, situation evaluation, approach planning, check recommendation, outcome narration | `packages/ai-director/src/local-director.mjs` |
| Browser invocation, stale snapshot check, persistence handoff, player confirmation | `apps/web/app.js` |
| Campaign command boundary and persistence orchestration | `packages/core/src/command-service.mjs` |
| Canonical action resolution and Director narration acceptance | `packages/core/src/campaign-reducer.mjs` |
| Director unit tests | `packages/ai-director/test/director.test.mjs` |
| Campaign/command integration tests | `packages/core/test/director.integration.test.mjs` |
| Stage 34 design and completion evidence | `docs/reports/STAGE34_AI_DIRECTOR_INTEGRATION_AND_TESTING.md` |

There is no Stage 34 Director HTTP endpoint or provider request. The browser imports the local engine directly.

## 3. Existing Director contract

### 3.1 Input: bounded campaign projection

`createDirectorContext(state)` requires a loaded state containing an active character and scene. It returns schema version 1 and a projection containing:

- Event sequence; world identity/settings and current/discovered location/story/quest/rumor information.
- Campaign/chapter and current scene objective, pressure, and status.
- World time.
- Player Attributes, Skills, owned abilities, capability summary, known spells, Strain, and injuries.
- Present NPC summaries; relationship attitude/trust, explicitly player-visible known motives/limits/knowledge, and obligations.
- Faction descriptions, goals, methods, public reputation, standing, constraints, and vulnerabilities.
- Active clocks; inventory, expedition supplies, and fatigue.
- Encounter/travel status; recent journal entries and domain-event summaries.

The projection intentionally omits the save database, campaign ID, settings, and RNG checkpoint. The current implementation filters relationship motives/limits and knowledge using explicit player-visibility markers, and filters discovered locations, active side quests, and discovered rumors.

### 3.2 Processing: one existing Director

`generateLocalDirectorResponse` currently performs these responsibilities:

1. Ordered regular-expression intent classification.
2. Situation-sensitive difficulty selection from scene pressure/clocks and action text.
3. Skill selection from the intent category, character sheet, and skill ranks.
4. Check feasibility against the maximum theoretical successes of the current dice pool.
5. Three authored approach alternatives, with limited campaign/capability tailoring.
6. Rules handoff as a recommendation only.
7. Outcome narration from a supplied check result.

Its variation seed is derived from scene ID, event sequence, and action text. It does not consume campaign RNG. It makes no network request, rolls no dice, and mutates no campaign state.

Structured combat, magic, and active travel are intentionally not replaced by a generic Director check recommendation. A resolved check is narrated as an outcome; a second check suggestion is prohibited by output validation.

### 3.3 Output: current versioned shape

`validateDirectorOutput` accepts only these top-level fields:

- `narration`: required, 1–4,000 characters.
- `sceneFocus`: optional, up to 800 characters.
- `choices`: up to three entries; each has label, approach, and optional risk with bounded lengths.
- `suggestedCheck`: optional; existing character Attribute and Skill, one of the six defined difficulty values, declared stakes, optional rationale, boolean partial-allowed flag, and optional owned specialization for that Skill.
- `capabilityHints`: up to four unique IDs from the character's owned capability profile, with bounded reasons.

Unknown fields and malformed shapes are rejected. The reducer repeats important validations at the persistence boundary rather than trusting the browser's validation alone.

## 4. Authority and call flow

The real flow is:

1. Player declares an action through `RpgCommandService`.
2. The reducer records the declared action and event.
3. The browser builds a Director context from the loaded campaign snapshot.
4. The local Director returns narration, choices, and optionally a check recommendation.
5. The browser reloads the campaign and rejects a response if scene, event sequence, or latest action changed.
6. The browser sends the output to `recordDirectorNarration` with the loaded revision.
7. The reducer independently checks active scene, scene ID, exact event sequence, latest declared action ID, output bounds, owned capability IDs, legal check fields, and unresolved-action status. It records a journal entry and `DirectorNarrationRecorded` event.
8. Only a player pressing the explicit “Resolve this action with suggested check” control submits the check through `submitPlayerAction`.
9. The reducer/rules engine validates the action and resolves the dice, modifiers, RNG, mechanics, and result. The Director only interprets the committed result.

The narration-recording command does not apply damage, award AP, alter inventory/resources, advance time/clocks, change relationships/factions, cast spells, move combatants, or resolve a check. The reducer's check-resolution path owns the actual roll and mechanical effects. The campaign service's revision/receipt path supplies the durable command boundary.

A deterministic `local-fallback` narration path also exists when an action is recorded or a check resolves. It is separate from the richer `local-engine` Director panel response and should remain available when any optional language capability is absent or fails.

## 5. Contracts a future language capability must preserve

1. **No second Director.** Do not duplicate intent classification, situation evaluation, approach selection, subsystem routing, check eligibility, difficulty policy, or outcome adjudication in a separate model-driven agent.
2. **No mechanical authority.** The model cannot roll, select RNG state, commit commands, mutate campaign state, award or consume anything, or assert an event occurred.
3. **No implicit action.** A suggested check remains a suggestion. Player confirmation and the existing command/reducer path are mandatory.
4. **No bypass of specialized engines.** Combat, magic, travel, crafting, social, resource, ability, and other subsystem rules retain their existing command paths and validation.
5. **Preserve snapshot binding.** Any generated result must remain bound to the scene, exact player action, event sequence, and campaign revision used for evaluation. Stale results are discarded.
6. **Preserve output validation twice.** Validate at the Director boundary and again at the canonical reducer boundary. Model text is untrusted.
7. **Preserve deterministic fallback.** No installed model, unsupported device, timeout, cancellation, malformed output, validation rejection, or runtime failure must leave the existing Director and fallback narration usable without a hosted request.
8. **Preserve the existing public shape unless deliberately versioned.** Do not silently widen the accepted output fields or turn freeform model output into command payloads.

## 6. Audit findings and gaps to resolve before model exposure

These are source-level observations, not claims that the current deterministic engine has already exploited them.

### F-01 — Campaign projection contains fields without explicit player-visibility filtering

**Evidence:** `createDirectorContext` filters relationship known motives/limits/knowledge and discovered world leads, but passes all relationship obligations and faction goals, methods, constraints, and vulnerabilities into the context. It also passes recent journal text and domain-event summaries without a visibility filter.

**Why it matters:** Stage 32 defines sourced knowledge with public/secret/private visibility and leverage with public/secret visibility. The Director projection currently has no uniform visibility contract for all of the above fields. A future model could repeat or elaborate facts it should not disclose if these fields are placed in its prompt.

**Required gate:** Before sending any context to a model, define and enforce a player-visible projection for every field. Do not assume that “present in campaign state” means “safe to disclose.” Preserve a private/internal Director context only if it is explicitly separated from the model-visible projection and its access rules are tested.

### F-02 — Attribute/Skill validation needs one canonical trait-existence contract; pairings are contextual

**Evidence:** The native Director keeps a default Skill-to-Attribute recommendation map in `local-director.mjs`, but the campaign reducer deliberately accepts any existing numeric Attribute rank with any existing numeric Skill rank. Existing campaign tests use contextual combinations such as Might + History and Agility + Athletics. The default map is therefore a recommendation heuristic, not a one-to-one mechanical restriction.

**Why it matters:** Treating the Director's default map as a hard rule would silently break existing campaign behavior and reject contextual pairings already supported by the rules engine. The real contract is that both selected traits must exist on the character with valid numeric ranks; the player/rules context may determine the pairing.

**Required gate:** Put the default recommendation map and the canonical trait-existence validator in one shared core module. Use the shared validator in Director output validation and the authoritative reducer, while preserving contextual Attribute + Skill combinations. Do not turn the recommendation defaults into a hard gameplay restriction.

### F-03 — Context schema is versioned, but there is no separate model-visible schema

**Evidence:** The projection uses `schemaVersion: 1`; output validation accepts the current Director response shape. There is no separately declared model-facing context schema, field classification, or narrower data-transfer contract.

**Why it matters:** Feeding the whole current context object to a model would implicitly make every field in that object available for generation and future prompt changes.

**Required gate:** Define a deliberately narrower model input projection with explicit field allowlist, visibility classification, bounds, and version. The model must not receive save identity, RNG, private NPC/faction facts, hidden discoveries, or arbitrary raw campaign objects.

### F-04 — The existing regex classifier is ordered and overlapping

**Evidence:** `classifyIntent` returns the first matching intent in a fixed ordered list. A declaration containing multiple action concepts can therefore be routed by the first matching pattern.

**Why it matters:** Replacing this with an LLM-owned classifier would duplicate Director policy and change subsystem routing. Conversely, a future language layer should not be allowed to silently reclassify the action and route around the existing result.

**Required gate:** Keep intent/routing authority with the existing Director. If Stage 38 later proposes model-assisted interpretation, it must be advisory, typed, validated against the Director's supported intent categories, and tested for mixed-intent and adversarial declarations.

### F-05 — Output validation and reducer validation are intentionally overlapping but not identical

**Evidence:** The Director output validator rejects unknown top-level output fields and validates capability hint uniqueness. The reducer independently validates accepted narration/check/capability fields and re-resolves capability IDs, but does not use the same validator function.

**Why it matters:** The reducer is the final authority and must remain independently defensive; however, duplicated schemas can drift. The model interface must not treat browser validation as sufficient.

**Required gate:** Keep reducer-side canonical validation. Add parity tests for every accepted field and rejection condition before changing either schema. Consider shared pure validation helpers only if this can be done without weakening the reducer boundary.

### F-06 — Outcome interpretation accepts a supplied result object

**Evidence:** `generateLocalDirectorResponse` accepts `checkResolution` and uses its outcome/stakes for narration. In the application, the caller obtains this from the latest persisted roll journal entry. The function itself does not establish that provenance.

**Why it matters:** The function is safe as a presentation layer when called with the canonical persisted roll result, as the current UI does. A model must never be allowed to manufacture or modify this object and then have the Director narrate it as authoritative.

**Required gate:** Model output must not contain a check result/outcome. The host must source outcome data exclusively from the canonical campaign journal/domain event and pass a validated, immutable result to the existing interpretation path.

### F-07 — Current focused tests do not cover every future model disclosure boundary

**Evidence:** Stage 34 tests cover exclusion of campaign ID, RNG, settings, hidden world locations/quests/rumors, and private/secret NPC knowledge/motives/limits; they also cover determinism, no mutation, malformed output, stale responses, invalid traits, and player-confirmed checks. The inspected focused tests do not establish redaction rules for faction vulnerabilities/goals, all obligations, or private content embedded in recent journal/event summaries.

**Required gate:** Add targeted projection tests for each field classified as private, secret, undiscovered, or player-visible. Include adversarial text in player actions, journal entries, NPC dialogue/knowledge, faction records, and imported campaign content.

## 7. Required Stage 38 integration shape

The architecture should preserve the current call graph:

```text
Player action
    |
    v
Existing campaign command/reducer
    |
    v
Existing Stage 34 Director
  - intent classification
  - situation evaluation
  - subsystem routing
  - approach/check policy
  - authoritative-result interpretation
    |
    +---- deterministic native narration / fallback
    |
    +---- optional owned local language capability
              - wording / dialogue realization
              - bounded narrative variation
              - no commands or mechanical claims
    |
    v
Existing Director output validator
    |
    v
Existing revision + scene/action/event-bound reducer command
    |
    v
Campaign journal/event only
    |
    v
Player explicitly confirms a suggested check
    |
    v
Existing rules engine / campaign reducer / RNG
```

This diagram describes the target boundary, not an implementation already present.

The runtime-agnostic adapter must not call `RpgCommandService`, reducer functions, persistence, RNG, browser storage, or subsystem engines. It receives only the minimized, player-visible, task-scoped payload and returns a typed narrative proposal. The existing Director output validator remains the validation boundary; the adapter does not commit or execute anything.

## 8. Guardrail implementation update

Implemented on the Stage 38 branch after the source audit:

- Added `packages/core/src/skill-attributes.mjs` as the single home for Director default Skill-to-Attribute recommendations and the canonical Attribute/Skill trait-existence validator.
- Updated the native Director to consume that shared mapping rather than maintaining its own copy.
- Added `createModelVisibleDirectorContext(state)` in `packages/ai-director/src/director-contract.mjs`. This is a separate, explicit allowlist projection; it does not expose the full native Director context.
- The model-visible projection omits campaign/save identity, event sequence, RNG, settings, hidden scene pressure, raw journal/event text, all relationship obligations, faction goals/methods/constraints/vulnerabilities, factions without an established public reputation, and clocks without an explicit public/discovered marker.
- It retains only explicitly disclosed NPC motives/limits/knowledge, discovered world leads, present NPC names, public faction reputation, and explicitly visible clocks, alongside the bounded player/scene/resource context needed for narrative work.
- Explicit `private`, `secret`, `hidden`, and `undiscovered` visibility labels override contradictory player-known/public flags.
- The Director output validator and canonical campaign reducer now use the same trait-existence validator.
- Both boundaries reject missing traits or nonnumeric ranks while preserving contextual Attribute + Skill combinations already supported by campaign tests.

### Regression coverage added

- Model-visible projection tests inject private scene pressure, obligations, faction plans/weaknesses, hidden clocks, and private journal/event text and assert that none enters the model-facing object.
- Mapping tests cover all 19 Director default recommendations and verify that contextual Attribute + Skill combinations remain valid.
- Director output validation rejects missing traits while accepting a contextual pair where both traits exist.
- Campaign integration tests verify that the reducer accepts a contextual Director suggestion and the corresponding player-confirmed check.

### Current disposition

- **F-01 — player-visible field filtering:** implementation and focused regression coverage added.
- **F-02 — canonical Attribute/Skill validation:** shared core module now owns the Director's default recommendation mapping and the canonical check that both traits exist with numeric ranks. Director validation and the reducer use that validator. Contextual pairings remain legal; the default mapping is not a mechanical restriction. Regression tests verify the full 19-Skill default map, valid contextual combinations, and rejection of missing traits.
- **F-03 — separate model-visible schema:** versioned `model-visible-director.v1` allowlist projection added.
- **Stage 34 Director or campaign authority replaced:** no.
- **Model adapter introduced:** yes; `packages/ai-director/src/model-adapter.mjs` accepts only the versioned model-visible context, passes no tools/commands/storage/RNG/network capability, enforces bounded output/time limits and cancellation, and reuses `validateDirectorOutput`.
- **Concrete inference runtime or model weights introduced:** no. The adapter is runtime-agnostic and is not evidence of local inference.
- **Model, tokenizer, dataset, quantization, or hardware tier selected:** no.
- **CI status:** pending verification for the current Stage 38 branch head; no test pass is claimed in this document until the workflow reports it.
- **I-17:** remains a separate Stage 47 continuity/save-integrity obligation; this work does not close or replace it.

The adapter boundary is implemented but is not wired into the browser call path. The model-visible projection and adapter remain dormant until a concrete local runtime, model package, and end-to-end fallback integration are separately verified. The next step is full repository verification of this adapter and provenance work.
