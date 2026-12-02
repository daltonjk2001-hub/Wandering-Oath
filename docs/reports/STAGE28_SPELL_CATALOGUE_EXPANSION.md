# Stage 28 — Spell Catalogue Expansion

**Implementation branch:** `stage-28-spell-catalogue`  
**Pull request:** [#4 — Stage 28 — Spell Catalogue Expansion](https://github.com/daltonjk2001-hub/Wandering-Oath/pull/4)  
**Verified implementation commit:** `1b2c667c7c1f0709e61a2874463b3bc78e277c43`  
**Verification run:** [GitHub Actions #46963311791](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46963311791)  
**Status:** COMPLETE — PR #4 was merged into `main` on 2026-12-02.  
**Merge commit:** `5670abf3309904dee6357a7261a36a9fa70e8ad1`.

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

The corrected implementation commit `1b2c667c7c1f0709e61a2874463b3bc78e277c43` completed [GitHub Actions run 46963311791](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46963311791) with a successful conclusion. The job ran the integrated Node suite, Stage 21 regression script, production build, and Chrome browser smoke test.

Verified results:

- **Integrated Node tests:** 174/174 passed; 0 failed.
- **Stage 21 ability regressions:** 64/64 passed.
- **Production build:** passed; generated `dist/`.
- **Browser smoke:** 43/43 passed in Chrome 158.0.8127.107.
- **Browser runtime:** 0 uncaught errors.

The expanded Stage 28 browser checks exercised the real spell-learning UI and catalogue: it verified the visible spell's AP/rank disclosure, confirmed Grade IV–V entries are filtered above the character's current Spellcasting rank, learned and cast Measured Insight, observed the prepared d6 Insight benefit in the campaign panel, verified that an unrelated Investigation check did not consume it, verified that the next matching Insight check consumed it exactly once, and confirmed the learned spell and consumed benefit remained correct after campaign reload. Ritual state and committed Strain, campaign persistence, combat boundaries, PWA service-worker control, and offline reload were also verified.

The earlier browser-test failures were test-fixture issues found while expanding coverage (a quoted apostrophe, a catalogue ID mismatch, and a now-outdated expected Strain total after adding the extra utility cast). They were corrected; the successful run above is on the resulting implementation commit. No spell rules or Strain limits were weakened to make the tests pass.

The canonical-build and catalogue-level Node tests remain deterministic automated scenarios, not human playtesting. No claim of human playtesting is made. The implementation retains the scope boundaries listed above.

**Stage 28 complete:** GitHub confirms PR #4 was merged into `main` on 2026-12-02 as commit `5670abf3309904dee6357a7261a36a9fa70e8ad1`. The verified changes and this report are now on the default branch. No Stage 29 work is included in this change.
