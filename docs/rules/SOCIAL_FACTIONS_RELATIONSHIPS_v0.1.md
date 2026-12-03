# Social, Factions & Relationships v0.1

**Status:** Implemented as Stage 32 in the campaign engine and browser interface. Individual faction rosters, contact lists and campaign-specific values are created during world setup. Autonomous AI faction scheduling remains a later AI Director integration.

## 1. Design principle

Social rolls influence choices and create opportunities; they do not override another character's motives, agency, memory, fear, obligations or established facts. A successful check cannot make an impossible request reasonable.

## 2. Individual NPC relationship record

Important NPCs receive a compact record:

- **Attitude:** current emotional posture toward the character/group, from −2 to +2.
- **Trust:** confidence that the character will act reliably, from 0 to 3.
- **Motives:** what the NPC wants or needs.
- **Limits:** what the NPC will not do, even under pressure.
- **Obligations:** debts, promises, loyalties and dependencies.
- **Knowledge:** what the NPC actually knows and how they learned it.

Attitude and Trust are separate. An NPC may like a character but not trust them, or trust them professionally while disliking them. They should not be increased by every successful Persuasion check. Changes follow meaningful events, demonstrated conduct and the NPC's own incentives.

## 3. Faction record

Every significant faction has:

- Name, identity, goals and methods.
- Leadership, internal groups and rivalries.
- Reach (local, regional, national, international or other setting-specific scale).
- Assets (people, money, territory, knowledge, institutions, force).
- Constraints and vulnerabilities.
- Public reputation and known relationships.
- One or more active goal clocks.

Minor groups can be represented by a short profile; only important factions need detailed rosters and asset tracking.

## 4. Faction Standing

Track a character group's **Standing** with each important faction from −3 to +3:

| Value | Label | Typical reaction |
|---:|---|---|
| −3 | Enemy | Actively works against the group where able |
| −2 | Hostile | Refuses ordinary cooperation; may obstruct |
| −1 | Wary | Cautious, suspicious or guarded |
| 0 | Neutral | No established special relationship |
| +1 | Favorable | Will consider reasonable requests |
| +2 | Allied | Offers meaningful cooperation within its interests |
| +3 | Devoted | Takes significant risks for the relationship, within its limits |

Standing is public/collective disposition, not mind control. A leader's attitude can differ from the faction's overall Standing. A major action may change Standing by one step; extraordinary campaign events can change it by more. A single check normally changes the immediate outcome, not durable faction Standing by itself.

## 5. Leverage

A party may hold **Leverage** against or with a faction: a favor owed, verified evidence, a useful secret, a service delivered, a resource, formal authority or another concrete bargaining asset.

Record each leverage item with its source campaign event, the specific NPC or faction that recognizes it, the exact request it supports and whether it is public or secret. Leverage is not a generic point pool and cannot be spent on unrelated requests. Applying it records the outcome and may consume it, expose it or create an obligation. A caller cannot apply an active leverage record to an unrelated request.

## 6. Social resolution

Before a meaningful social check, establish:

1. What the character wants from the NPC/faction.
2. What the other side wants or fears.
3. What the character offers, risks or threatens.
4. What a reasonable success, partial result and failure would mean.

Choose the Attribute by approach (Presence for bearing/command, Intellect for argument or evidence, Awareness for reading immediate cues, Resolve for composure, etc.) and one relevant Skill (Persuasion, Deception, Insight, History or another justified skill). Do not stack two Skill pools. Opposed Deception/Insight or contested negotiation uses the normal opposed-check rule.

A successful check can gain a hearing, reveal a negotiable condition, secure a proportionate concession, buy time, establish credibility or avoid an immediate escalation. It cannot compel love, loyalty, confession, surrender or an action that violates the NPC's core limits unless a separate coercive mechanism and consequence are explicitly established.

## 7. Faction goal clocks

Each important faction may have one or more **Goal Clocks** with 4, 6 or 8 segments:

- 4 segments: short local objective.
- 6 segments: significant operation.
- 8 segments: major regional or campaign objective.

The campaign records the goal, current progress, visible signs, next milestone and what happens on completion. The engine accepts a clock advance only when it cites an existing campaign event; one event cannot advance the same clock twice. A meaningful trigger advances 1 segment; a major breakthrough may advance 2 when explicitly declared. Clocks never tick merely because a session ended or to punish the player arbitrarily. In the current Stage 32 build, the command is recorded explicitly; an AI Director does not yet schedule these advances autonomously.

## 8. Faction turns and world consequences

At a campaign downtime/strategic interval, review only factions with active goals or direct player relevance. For each, record one grounded action: recruit, investigate, negotiate, move assets, consolidate, retaliate, expand, retreat or wait. The Stage 32 engine records the faction, named interval, rationale, affected NPC references and outcome, and rejects a second turn for the same faction/interval. Autonomous scheduling and automatic asset simulation remain future AI/world-simulation work.

The world simulation should not require every faction to take a detailed turn every day. Focus on factions whose actions can create meaningful changes.

## 9. Contacts and networks

A contact is an individual NPC with a specific role, access and willingness. A network ability creates access to a class of contacts or introductions; it does not guarantee loyalty or unlimited resources. Every contact has their own attitude, trust, motive, limits and potential cost. The DM should distinguish an introduction, information, a favor, an endorsement and direct operational support.

## 10. Boundary rules

- No retroactive knowledge: NPCs only act on information they could possess.
- No faction-wide mind control: leaders and members may disagree.
- No free repeated influence checks: once an approach fails, change the offer, evidence, leverage or circumstances before retrying.
- No automatic Standing change for routine checks.
- No relationship score overrides explicit promises, duties, fears or strong motivations without a meaningful event.
- NPC Attitude and Trust are independent records. Faction Standing is a separate collective value.
- A failed social approach cannot be repeated unchanged; revise the offer, evidence, leverage, threat or circumstances.
- Social checks use the canonical mixed-dice resolver and never automatically grant lasting Attitude, Trust or Standing.
- Relationship changes, faction profile changes, Standing, leverage, clocks and faction turns are campaign commands with event/journal history and ordinary campaign persistence.
