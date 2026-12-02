# Stage 28 — Spell Catalogue Expansion

**Implementation branch:** `stage-28-spell-catalogue`  
**Pull request:** [#4 — Stage 28 — Spell Catalogue Expansion](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/4)  
**Current branch head at report creation:** `0e03871ea68b2cf6881a6944aad661e0b32766d0`  
**Status:** Implementation and regression coverage are present on the feature branch. Final verification of the current head is **pending**; this report does not mark the stage complete or merged.

## 1. Catalogue coverage

The library contains 55 spells: the five Stage 26 core spells plus 50 Stage 28 additions. Each of the eleven traditions has exactly one Grade I, II, III, IV, and V spell. The catalogue test checks unique IDs, grade distribution, effect-family compatibility, and validation of every definition.

| Tradition | Grade I | Grade II | Grade III | Grade IV | Grade V |
|---|---|---|---|---|---|
| Unaligned | Measured Insight | Unbound Mending | Discordant Aegis | Concordance Pattern | Primal Synthesis |
| Elemental | Ember Bolt | Gale Step | Rime Lance | Tempest Compass | Starfall Conduit |
| Evocation | Force Dart | Rupture Bolt | Arcane Lance | Sundering Ray | Worldbreaker Beam |
| Warding | Aegis Ward | Hearthveil | Sanctuary Sigil | Citadel Barrier | Unbroken Bastion |
| Restoration | Stitching Grace | Mending Light | Staunching Grace | Deep Restoration | Lifespring Ward |
| Counter-magic | Sever Thread | Spellbreak | Null Weave | Grand Counterseal | Absolute Censure |
| Divination | Whisper of Direction | Echo of Evidence | Fateful Glimpse | Oracle's Vigil | Thread of Destiny |
| Illusion | Veil of Quiet | Borrowed Face | Mirror Step | Thousandfold Masque | Unseen Passage |
| Transmutation | Soften Stone | Tempered Hands | Mutable Guard | Living Alloy Shell | Architect's Change |
| Binding | Binding Knot | Warding Chain | Seal of the Gate | Iron Covenant Pattern | Name-Bound Chain |
| Creation | Maker's Touch | Construct Wall | Manifest Arsenal | Guardian Effigy | Impossible Forge |

## 2. Acquisition costs and prerequisites

Stage 28 uses the Stage 27 progression rules without changing the wider AP economy.

| Grade | Spell cost | Minimum Spellcasting rank |
|---|---:|---:|
| I | 1 AP | 1 |
| II | 2 AP | 2 |
| III | 4 AP | 3 |
| IV | 7 AP | 5 |
| V | 10 AP | 6 |

The first tradition costs 3 AP; each additional tradition costs 2 AP. Source quality, campaign grade ceiling, licensing, restricted-setting authorization, forbidden-magic exception records, and Grade IV–V permission disclosures remain enforced by the Stage 27 access checks.

The full-acquisition regression uses a 400 AP test budget and verifies:
- Spellcasting Rank 0 to 6: 33 AP.
- All eleven traditions: 23 AP.
- All 55 spells: 264 AP.
- Remaining AP: 80.

The test acquires every catalogue spell through the campaign command service and checks the recorded cost and resulting spellbook rather than only summing theoretical prices.

## 3. Mechanical definition and resolution

Every spell is validated with explicit range bands, target rule, action timing, effect family and values, duration, components, Strain cost, concentration state, counterability, Surge options, margin enhancements, and a normalized partial-result policy. The normalized record makes the partial policy explicit: it contains either the bounded one-below effect or `partialEffect: null` together with a boolean `partialResult` flag.

The catalogue is deliberately constrained to effect handlers already implemented by Stage 26:

- **Damage:** single hostile target, magical Impact 1–3, resolved through structured encounter defense and damage. Where defined, a one-below result uses reduced Impact.
- **Ward:** bounded Guard bonus 1–2, with a declared round or scene duration. Where defined, a one-below result forms a lesser ward. Existing one-sustained-spell/concentration behavior remains in force.
- **Healing:** 1–2 Recovery Points on an eligible active injury. Life-Threatening injury stabilization and automatic injury erasure are not added. Where defined, a one-below result advances fewer Recovery Points.
- **Counter-magic:** a Reaction against a currently resolving hostile spell. It cannot reverse completed magic. Counter cancellation has no partial effect in this implementation; the normalizer explicitly records the absence of a partial cancellation outcome.
- **Utility:** an immediate one-use d6 benefit on the spell's named Skill check; a one-below result provides the defined d4 benefit. The benefit is persistent in campaign state until used, superseded, or expired at scene transition. Unrelated checks do not consume it, matching checks consume it once, and a new unused benefit replaces rather than stacks with an earlier one.

Components use the existing verbal, somatic, material, focus, environmental, and prepared-site tags. Every spell declares its range bands and whether it can be countered. Damage, warding, healing, counter, and utility spells remain within the published tradition/effect-family compatibility rules.

## 4. Setting access

The spell library includes Grade IV–V entries, but their availability is not universal. Stage 27 campaign profiles continue to set the permitted grade ceiling, source-quality gate, visibility, regulation, and magical-risk band. Licensed and restricted environments continue to require their recorded authorization; forbidden magic requires the exceptional opportunity and circumstance/authority record. Grade IV–V spell records also retain explicit permission disclosures.

The tests cover the Veiled, Licensed, Open, and Forbidden grade gates, licensing and exception behavior, and the high-grade counter-magic reaction path. No Grade IV–V spell bypasses profile access by virtue of appearing in the catalogue.

## 5. Integration and solo-play tests

The branch integrates the catalogue into the campaign's authoritative spell library, acquisition flow, casting engine, campaign panel, and offline PWA cache. The learn-spell UI filters by Spellcasting rank and shows AP cost and rank prerequisite. Prepared utility benefits are displayed in the campaign panel.

Automated coverage includes:
- One validated spell for every grade in every tradition.
- Full acquisition of all 55 spells with AP accounting.
- Grade I–V Spellcasting prerequisite checks and no AP deduction on rejected purchases.
- Full and one-below utility effects, matching Skill checks, non-matching checks, one-use consumption, replacement, persistence, and scene expiration.
- Five canonical Stage 13 early builds, each acquiring and using a distinct solo magic approach: Vanguard, Scout, Scholar Mage, Envoy, and Field Medic.
- PC-versus-NPC counter-magic, including a Grade IV counterspell gated by Licensed-profile authorization.
- Ward replacement and ward/utility interaction without stacking or erasing unrelated effects.
- Grade IV–V setting ceilings and permission requirements.

The canonical-build tests preserve the one-player-character campaign model; they assert that no extra PC party members are created. They are automated deterministic scenarios, not a claim of human playtesting.

## 6. Preserved scope boundaries

Stage 28 does not add unsupported area or multi-target spell effects, permanent or bound enchantments, a general inventory ledger for ritual material debit, NPC-versus-NPC combat, or a full group-combat system. Existing Stage 26 casting and Strain resolution, Stage 27 acquisition costs and access rules, and Stage 25 PC-versus-NPC encounter boundaries remain authoritative. The catalogue does not invent unsupported spell effects to fill a grade slot.

## 7. Verification record

The latest pre-fix GitHub Actions run on commit `70a7fe683025cf693933a413b473f3660e6bf177` was [run 46935353037](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46935353037). Its integrated Node suite reported 173 passing tests and one failing Stage 28 combination test. The failure was traced to the fixture attempting four successful casts at six total Strain while using Resolve 2 (Capacity 5), and to the test's seed search validating only the first two casts.

The feature branch subsequently:
1. Searches deterministically for a seed that produces success for all four sequential casts (target sequence 1, 2, 1, 2).
2. Uses Resolve 5 (Capacity 8) for that combination test, allowing the six-Strain sequence without changing the Strain rules.
3. Asserts each cast actually resolves successfully.
4. Expands the rank-prerequisite regression to use real catalogue spells at Grades I–V.
5. Asserts every normalized catalogue record exposes its explicit partial-effect policy.

**Verification of the current branch head has not yet been returned by GitHub Actions.** At the time of this report, Actions had not created a run for the corrected commits and the current head had no check-run result. The previous 173/174 result is therefore historical and must not be presented as a passing result for this revision. The stage should be marked complete only after the current head passes the repository workflow (`npm run verify`, including integrated tests, Stage 21 regression, and production build) and the Chrome browser smoke workflow. No human playtest is inferred.
