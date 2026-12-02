# Stage 29 — Spell Catalogue Balance and Campaign Playtesting

**Implementation branch:** `stage-29-spell-balance`  
**Baseline:** Stage 28 merged to `main` at `5670abf3309904dee6357a7261a36a9fa70e8ad1`  
**Status at report creation:** Balance implementation and automated playtest suite are on this feature branch. Final merge is pending.  
**Scope:** Automated deterministic campaign simulations only; no human playtesting is claimed.

## 1. Test method and coverage

The test suite exercises the actual campaign command pipeline, persistent campaign state, spell acquisition, casting, combat, counter-magic, recovery, and action checks. It keeps the established solo model: one player character, with NPC opponents and allies acting independently.

The expanded damage matrix uses **900 real campaign casts**: five canonical builds × three representative grades (I, III, V) × 60 deterministic seeds per build/grade. Every cast targets an armored non-magical NPC (Armor Protection 2). Full, partial, and failed outcomes, Strain paid, resulting Harm, and mean Harm per attempt are recorded.

Separate campaign scenarios cover:
- Spell purchase and casting progression at Grades I, III, and V for all five builds.
- Encounters with a hostile magical NPC and non-magical armored opponents.
- Magical wards and a Grade V ward-piercing attack.
- Counter-magic at Grades I, III, IV, and V over one-, two-, and three-success gaps.
- Strain pressure, Overextended dice downgrades, Overloaded refusal, short recovery, and safe long-rest clearing across all five builds.
- Ward replacement, higher-grade healing, higher-grade utility, and one-use benefit replacement/consumption.
- Effect-family and utility-skill distinctions across all eleven traditions.

Counter-gap tests deliberately set the persisted campaign RNG state immediately before the counter reaction. The hostile spell is first created through the real combat and casting commands; only the counter roll RNG is seeded to produce the exact success gap under test. This isolates the counter bonus without mocking the counter command or changing its resolution logic.

## 2. Five-build × grade effectiveness

Each cell is 60 casts. “Usable” means full success plus a defined partial outcome. The tested damage spells are Force Dart (Grade I), Arcane Lance (Grade III), and Worldbreaker Beam (Grade V).

| Build | Grade I full / usable | Grade III full / usable | Grade V full / partial / usable | Grade V mean Harm |
|---|---:|---:|---:|---:|
| Vanguard | 45 / 45 | 10 / 10 | 2 / 14 / 16 | 0.57 |
| Scout | 48 / 48 | 16 / 16 | 2 / 14 / 16 | 0.57 |
| Scholar-Mage | 46 / 46 | 12 / 12 | 3 / 9 / 12 | 0.45 |
| Envoy | 46 / 46 | 12 / 12 | 2 / 14 / 16 | 0.57 |
| Field Medic | 46 / 46 | 12 / 12 | 2 / 14 / 16 | 0.57 |

Grade I full success ranged from 75% to 80%. Grade III full success ranged from 16.7% to 26.7%. Before tuning, Grade V damage had only 2–3 usable outcomes per 60 casts and no full successes in the sampled builds. That was too unreliable for a Grade V spell committing five Strain.

### Balance adjustment: Rank 6 Grade V mastery

A caster with Spellcasting Rank 6 now receives a one-success reduction to the effective casting target for Grade V spells. This changes the sampled Grade V target from five to four successes. It does **not** change the Grade V AP cost (10 AP), Grade V Strain cost (5), acquisition prerequisite (Rank 6), setting permissions, or the spell’s bounded single-target effect.

After this change, Grade V damage produced 12–16 usable outcomes per 60 attempts (20%–26.7%) across the five builds, including full and bounded partial effects. Mean Harm in this test was 0.45–0.57 per attempt. This makes Grade V a costly burst option rather than a consistently efficient replacement for Grade I or III. Grade I remains the reliable economical choice; Grade III is a middle-cost specialist choice; Grade V is reserved for situations where its higher Impact and Grade-specific effects justify the resource commitment.

## 3. Grade progression and acquisition

All five canonical builds were taken through the actual acquisition path and tested at the applicable Spellcasting ranks:

| Grade tested | Spell | AP cost | Required Spellcasting rank |
|---|---|---:|---:|
| I | Force Dart | 1 | 1 |
| III | Arcane Lance | 4 | 3 |
| V | Worldbreaker Beam | 10 | 6 |

The progression scenarios verify the actual rank reached, spellbook acquisition record, AP cost, permission to cast, and Grade-based Strain paid. Scholar-Mage starts at a higher Spellcasting rank than the other builds; the test respects that starting state rather than forcing an artificial common starting rank. The varied damage matrix separately measures full, partial, and failed outcomes at Rank 6.

## 4. Magical and non-magical encounters

### Non-magical opposition

The 900-cast matrix uses armored non-magical NPC opponents. Magical damage remains a single-target effect and does not subtract physical Armor Protection. The tests verify that the injury/result recorded by the spell engine is the same injury persisted to the NPC campaign record.

### Magical opposition and ward penetration

A hostile magical NPC casts Ember Bolt while the PC has an available counter Reaction. The test uses the same hostile spell and controlled counter success gaps to compare the four counter grades.

| Counter spell | Grade | Bonus successes | Strain |
|---|---:|---:|---:|
| Sever Thread | I | +0 | 1 |
| Null Weave | III | +1 | 3 |
| Grand Counterseal | IV | +2 | 4 |
| Absolute Censure | V | +3 | 5 |

Across the five canonical builds, the outcomes follow the declared margins:
- At a one-success gap, Grade I fails; Grades III, IV, and V counter.
- At a two-success gap, Grades I and III fail; Grades IV and V counter.
- At a three-success gap, Grades I, III, and IV fail; Grade V counters.

Failed counters leave the hostile spell pending, and resolving it produces the hostile spell’s actual injury consequence. Successful counters clear the pending hostile spell and prevent that consequence. Each counter spends its full Grade-based Strain amount.

A separate warded encounter places a Grade V Unbroken Bastion on a magical opponent. Worldbreaker Beam has Ward Pierce 2; combined with Rank 6 Grade V mastery, the effective casting target falls from five to two against the Guard +3 bastion. Damage remains bounded and single-target. The catalogue description now accurately states that Worldbreaker Beam pierces up to two points of magical warding.

## 5. Strain pressure and recovery across an adventure

The five-build adventure trials cast repeated Grade I utility and Grade III ward spells until each character reaches Strain Capacity, verify Overextended Skill-die downgrade, and confirm that another cast is refused while Overloaded.

| Build | Resolve | Capacity | Overextended above | Casts to Capacity |
|---|---:|---:|---:|---:|
| Vanguard | 2 | 5 | 3 | 5 |
| Scout | 2 | 5 | 3 | 5 |
| Scholar-Mage | 3 | 6 | 4 | 6 |
| Envoy | 2 | 5 | 3 | 5 |
| Field Medic | 2 | 5 | 3 | 5 |

Each trial then performs one hour of quiet recovery, another cast while still Overextended, two more hours to return to the threshold and restore the normal Skill-die pool, then an eight-hour safe long rest. The total modeled recovery time is 11 hours and Strain returns to zero for every build. A previously established scene-long ward remains present through out-of-combat rest; rest does not silently consume combat-round duration.

## 6. Overpowered combinations, weak effects, and exploit checks

The automated scenarios found and addressed several balance risks:

- **Ward stacking:** a new ward now replaces the existing active ward on that recipient. The previous concentration record is cleared when its ward is replaced. Guard bonuses do not accumulate.
- **Utility stacking:** a new preparation supersedes the earlier unused benefit. It does not stack; a matching Skill check consumes the active benefit exactly once. A Grade V d10 replaces a Grade IV d8 and is then consumed once.
- **Counter reliability:** grade-specific counter bonuses now create distinct thresholds at one, two, and three success gaps, while Strain rises with spell Grade.
- **Ward penetration:** Ward Pierce is explicitly capped at two and applied only against magical Guard, not physical Armor Protection.
- **Healing ceiling:** Grade IV Deep Restoration provides three Recovery Points and can finish an eligible Serious injury. It still does not stabilize Life-Threatening injuries.
- **Grade V attack reliability:** initial tests showed the original five-success target was too unreliable. Rank 6 Grade V mastery improves usability without reducing AP, Strain, or setting restrictions.

No overpowered combination was found in the tested ward/utility/ward-piercing/counter interactions after these constraints. This conclusion is limited to the tested single-target, PC-versus-NPC rules and the deterministic scenarios described here; it is not a claim that every possible campaign combination has been human-playtested.

## 7. Tactical identity across the eleven traditions

The catalogue retains distinct effect families and utility domains:
- **Unaligned:** healing, utility, and ward; broad fallback effects without replacing specialist traditions.
- **Elemental:** damage and environment/physical-mobility utility.
- **Evocation:** direct damage.
- **Warding:** defensive ward effects.
- **Restoration:** healing and protective wards.
- **Counter-magic:** reaction-based spell cancellation.
- **Divination:** information and route/intent utility.
- **Illusion:** stealth, deception, and precision utility.
- **Transmutation:** material/crafting utility and mutable defensive effects.
- **Binding:** restraint/athletic utility and protective bindings.
- **Creation:** damage, utility, and constructed wards/defenses.

The utility-domain regression exercises Insight, Navigation, Stealth, Crafting, and Athletics through specialist traditions. These are distinct tactical choices rather than cosmetic tradition labels.

## 8. Preserved scope boundaries

Stage 29 does not add area or multi-target spells, permanent or bound enchantments, a general inventory ledger for ritual material debit, NPC-versus-NPC combat, or a full group-combat system. The encounter trials retain one PC with independently acting NPCs. The results are automated deterministic campaign simulations and regressions, not human playtesting.

## 9. Verification record

Final feature-branch verification is recorded by GitHub Actions run **46970843180**:
[Verify RPG application — run 46970843180](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/46970843180)

- Integrated Node tests: **184/184 passed**.
- Stage 21 ability regressions: **64/64 passed**.
- Production build: passed.
- Chrome browser smoke: **43/43 passed** in Chrome 158.0.8127.107.
- Uncaught browser runtime errors: **0**.

The final report commit and PR head must also pass the repository verification workflow before Stage 29 is marked complete.
