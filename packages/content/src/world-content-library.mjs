export const CONTENT_SCHEMA_VERSION = 1;
export const CONTENT_TYPES = Object.freeze(["locations","npcs","creatures","items","encounters","quests","rumors","worldEvents","factions"]);
export const WORLD_CONTENT_PACKS = Object.freeze({
  "meridian-coast": Object.freeze({
  "id": "meridian-coast",
  "name": "The Meridian Coast",
  "version": "1.0.0",
  "description": "A storm-bound coast of harbor towns, floodplain ruins, old wards, and competing civic and magical powers.",
  "settingAliases": [
    "The Meridian Coast",
    "Meridian Coast",
    "The Bell at Lantern Quay"
  ],
  "records": {
    "locations": [
      {
        "id": "loc-lantern-quay",
        "name": "Lantern Quay",
        "summary": "A crowded harbor district built around an old bell tower and a tidal signal station.",
        "tags": [
          "harbor",
          "settlement",
          "starting-location"
        ],
        "region": "Meridian Coast",
        "description": "Salt-worn warehouses, ferry slips, a bell tower, and narrow streets crowd the inner harbor. The bell's sequence is maintained by a retired tide clock beneath the quay.",
        "features": [
          "Bell tower with a visible service stair",
          "Ferry slips and warehouse lanes",
          "A tidal signal station beneath the quay"
        ],
        "hazards": [
          "Crowd pressure during high tide",
          "Slippery stone steps",
          "Poor visibility in harbor fog"
        ],
        "connectedLocationIds": [
          "loc-tidewatch",
          "loc-reedglass-crossing"
        ],
        "npcIds": [
          "npc-mara-vell",
          "npc-warden-eln"
        ],
        "factionIds": [
          "faction-lantern-compact"
        ],
        "encounterIds": [
          "encounter-quay-crowd"
        ],
        "questIds": [
          "quest-bell-sequence"
        ]
      },
      {
        "id": "loc-tidewatch",
        "name": "Tidewatch Station",
        "summary": "An abandoned watch station above the floodplain, overlooking the old service road.",
        "tags": [
          "watchstation",
          "shelter",
          "operating-base"
        ],
        "region": "Meridian Coast",
        "description": "A squat stone station with a collapsed signal roof, a dry lower store, and a view of the causeway. Its well and storehouse need inspection before reliable use.",
        "features": [
          "Dry lower store with a barred door",
          "Signal platform with a broken bell frame",
          "Old causeway map carved into a lintel"
        ],
        "hazards": [
          "Unstable upper platform",
          "Signs of recent salvage activity"
        ],
        "connectedLocationIds": [
          "loc-lantern-quay",
          "loc-silt-archive"
        ],
        "npcIds": [
          "npc-warden-eln",
          "npc-captain-hadrik"
        ],
        "factionIds": [
          "faction-riverbound-league"
        ],
        "encounterIds": [
          "encounter-salvage-patrol"
        ],
        "questIds": [
          "quest-bell-sequence"
        ]
      },
      {
        "id": "loc-reedglass-crossing",
        "name": "Reedglass Crossing",
        "summary": "A shifting marsh route where translucent reeds mark channels through unstable ground.",
        "tags": [
          "marsh",
          "crossing",
          "hazard"
        ],
        "region": "Meridian Coast",
        "description": "The reed beds ring faintly when the wind crosses them. Firm ground shifts with water level, and old guide stakes are missing along one branch.",
        "features": [
          "Three visible channels",
          "Broken guide stakes",
          "A raised causeway with a clear sightline"
        ],
        "hazards": [
          "Sinking mud",
          "Sharp reedglass edges",
          "Rapidly rising water"
        ],
        "connectedLocationIds": [
          "loc-lantern-quay",
          "loc-silt-archive"
        ],
        "npcIds": [
          "npc-joryn-reed"
        ],
        "creatureIds": [
          "creature-brackish-hound",
          "creature-glassback-crab"
        ],
        "encounterIds": [
          "encounter-reedglass-beasts"
        ],
        "questIds": [
          "quest-reedglass-route"
        ]
      },
      {
        "id": "loc-silt-archive",
        "name": "The Silt Archive",
        "summary": "A half-submerged archive entrance beneath an old floodplain access building.",
        "tags": [
          "archive",
          "ruin",
          "ward"
        ],
        "region": "Meridian Coast",
        "description": "A stone entry hall leads toward a submerged records vault. A shifting ward responds to water pressure and the old bell pattern.",
        "features": [
          "Flood-gate control wheel",
          "Ward lattice etched into the lintel",
          "Raised archive shelves above the waterline"
        ],
        "hazards": [
          "Unstable ward discharge",
          "Rising water",
          "Fragile records"
        ],
        "connectedLocationIds": [
          "loc-tidewatch",
          "loc-reedglass-crossing"
        ],
        "npcIds": [
          "npc-sister-avel"
        ],
        "factionIds": [
          "faction-ashen-synod"
        ],
        "creatureIds": [
          "creature-marsh-stalker"
        ],
        "encounterIds": [
          "encounter-silt-ward"
        ],
        "questIds": [
          "quest-meridian-engine",
          "quest-glass-fever"
        ]
      }
    ],
    "npcs": [
      {
        "id": "npc-mara-vell",
        "name": "Mara Vell",
        "summary": "A practical ferrymaster who knows the harbor schedules and the people who rely on them.",
        "tags": [
          "ferrymaster",
          "local-contact"
        ],
        "role": "Ferrymaster",
        "description": "Mara keeps a careful ledger of passengers, cargo, and favors. She dislikes being hurried when safety is at stake.",
        "motives": [
          "Keep the ferry routes operating",
          "Protect the crews who depend on her"
        ],
        "limits": [
          "Will not send a boat into a known lethal tide",
          "Will not disclose passenger details without a reason"
        ],
        "knowledge": [
          {
            "topic": "harbor-bell",
            "fact": "The bell's second strike has been early on three recent high tides.",
            "visibility": "public"
          },
          {
            "topic": "ferry-ledger",
            "fact": "A sealed crate was moved to Tidewatch Station after dark.",
            "visibility": "private"
          }
        ],
        "locationIds": [
          "loc-lantern-quay"
        ],
        "factionIds": [
          "faction-lantern-compact"
        ],
        "attitudeSeed": 0,
        "trustSeed": 0,
        "contactRole": "transport contact"
      },
      {
        "id": "npc-warden-eln",
        "name": "Warden Eln",
        "summary": "A watch officer responsible for tide warnings and the old floodplain markers.",
        "tags": [
          "warden",
          "authority"
        ],
        "role": "Tide Warden",
        "description": "Eln is precise, tired, and reluctant to issue an evacuation order without corroboration.",
        "motives": [
          "Prevent a preventable flood",
          "Preserve confidence in the warning network"
        ],
        "limits": [
          "Will not falsify an official warning",
          "Will not abandon the lower quay without an evacuation route"
        ],
        "knowledge": [
          {
            "topic": "tidewatch",
            "fact": "The station's signal frame was damaged from inside, not by weather.",
            "visibility": "private"
          }
        ],
        "locationIds": [
          "loc-lantern-quay",
          "loc-tidewatch"
        ],
        "factionIds": [
          "faction-lantern-compact",
          "faction-riverbound-league"
        ],
        "attitudeSeed": 0,
        "trustSeed": 0,
        "contactRole": "civic authority"
      },
      {
        "id": "npc-joryn-reed",
        "name": "Joryn Reed",
        "summary": "A marsh guide who can identify safe channels but charges for reliable route knowledge.",
        "tags": [
          "guide",
          "scout"
        ],
        "role": "Marsh Guide",
        "description": "Joryn knows the reed beds by sound and water level. They distrust the salvage crews and avoid the archive after dusk.",
        "motives": [
          "Keep the crossing routes open",
          "Recover a missing set of guide stakes"
        ],
        "limits": [
          "Will not lead anyone through an unverified channel at flood tide"
        ],
        "knowledge": [
          {
            "topic": "reedglass",
            "fact": "The glass reeds ring differently near firm ground.",
            "visibility": "public"
          },
          {
            "topic": "salvage",
            "fact": "A crew has been moving metal cases toward the archive.",
            "visibility": "private"
          }
        ],
        "locationIds": [
          "loc-reedglass-crossing"
        ],
        "factionIds": [
          "faction-riverbound-league"
        ],
        "attitudeSeed": 0,
        "trustSeed": 0,
        "contactRole": "route guide"
      },
      {
        "id": "npc-sister-avel",
        "name": "Sister Avel",
        "summary": "A Synod archivist who understands the archive ward and its old civic purpose.",
        "tags": [
          "archivist",
          "magical-scholar"
        ],
        "role": "Archive Warden",
        "description": "Avel is protective of the archive and insists that knowledge be separated from speculation.",
        "motives": [
          "Preserve the floodplain records",
          "Prevent the ward from being used as a weapon"
        ],
        "limits": [
          "Will not share restricted ward patterns with an unvetted salvage crew"
        ],
        "knowledge": [
          {
            "topic": "archive-ward",
            "fact": "The ward responds to a repeated sequence of bell tones and water pressure.",
            "visibility": "private"
          }
        ],
        "locationIds": [
          "loc-silt-archive"
        ],
        "factionIds": [
          "faction-ashen-synod"
        ],
        "attitudeSeed": 0,
        "trustSeed": 0,
        "contactRole": "archive specialist"
      },
      {
        "id": "npc-captain-hadrik",
        "name": "Captain Hadrik",
        "summary": "A salvage captain whose crew is searching for recoverable machinery at Tidewatch.",
        "tags": [
          "salvager",
          "antagonist"
        ],
        "role": "Salvage Captain",
        "description": "Hadrik presents the salvage work as a licensed recovery operation, but keeps the buyer's identity secret.",
        "motives": [
          "Secure the Meridian control components",
          "Deliver the cargo before the next spring tide"
        ],
        "limits": [
          "Will not risk the whole crew for a single object",
          "Will not fight a superior force in open ground"
        ],
        "knowledge": [
          {
            "topic": "buyer",
            "fact": "An unnamed patron offered a premium for an intact ward regulator.",
            "visibility": "secret"
          }
        ],
        "locationIds": [
          "loc-tidewatch"
        ],
        "factionIds": [
          "faction-riverbound-league"
        ],
        "attitudeSeed": -1,
        "trustSeed": 0,
        "contactRole": "salvage leader"
      }
    ],
    "creatures": [
      {
        "id": "creature-brackish-hound",
        "name": "Brackish Hound",
        "summary": "A territorial marsh scavenger that hunts along firm channels.",
        "tags": [
          "beast",
          "marsh",
          "pack"
        ],
        "creatureType": "Beast",
        "description": "A lean, salt-stained canid with webbed paws and a strong sense of smell. It avoids bright flames and noisy groups.",
        "behavior": "Territorial; retreats if separated from its pack and denied a clear approach.",
        "habitatLocationIds": [
          "loc-reedglass-crossing"
        ],
        "threat": "low",
        "attributes": {
          "Might": 2,
          "Agility": 3,
          "Endurance": 2,
          "Intellect": 1,
          "Awareness": 3,
          "Presence": 1,
          "Resolve": 2
        },
        "skills": {
          "Melee Weapons": 1,
          "Defense": 1,
          "Tracking": 2,
          "Stealth": 1
        },
        "weapon": {
          "name": "Bite",
          "impact": 1,
          "damageType": "physical",
          "range": "melee",
          "attribute": "Agility",
          "skill": "Melee Weapons"
        },
        "passiveGuard": 1,
        "armorProtection": 0,
        "groupSize": "2–4"
      },
      {
        "id": "creature-glassback-crab",
        "name": "Glassback Crab",
        "summary": "A large marsh crustacean with translucent mineral plates.",
        "tags": [
          "beast",
          "marsh",
          "armored"
        ],
        "creatureType": "Beast",
        "description": "Its shell resembles layered glass and catches lantern light. It defends burrows and exposed eggs, not territory at large.",
        "behavior": "Defensive; withdraws when its burrow is no longer threatened.",
        "habitatLocationIds": [
          "loc-reedglass-crossing",
          "loc-silt-archive"
        ],
        "threat": "moderate",
        "attributes": {
          "Might": 3,
          "Agility": 1,
          "Endurance": 3,
          "Intellect": 1,
          "Awareness": 2,
          "Presence": 1,
          "Resolve": 2
        },
        "skills": {
          "Melee Weapons": 2,
          "Defense": 2,
          "Survival": 1
        },
        "weapon": {
          "name": "Pincer",
          "impact": 2,
          "damageType": "physical",
          "range": "melee",
          "attribute": "Might",
          "skill": "Melee Weapons"
        },
        "passiveGuard": 2,
        "armorProtection": 1,
        "groupSize": "1–2"
      },
      {
        "id": "creature-marsh-stalker",
        "name": "Marsh Stalker",
        "summary": "A solitary ambush predator drawn to vibration near flooded ruins.",
        "tags": [
          "beast",
          "ambush",
          "ruin"
        ],
        "creatureType": "Beast",
        "description": "A low-slung amphibious predator that waits beneath shallow water and reacts to repeated movement.",
        "behavior": "Ambushes isolated targets; retreats from sustained light or a blocked escape route.",
        "habitatLocationIds": [
          "loc-silt-archive"
        ],
        "threat": "high",
        "attributes": {
          "Might": 3,
          "Agility": 3,
          "Endurance": 3,
          "Intellect": 1,
          "Awareness": 3,
          "Presence": 1,
          "Resolve": 2
        },
        "skills": {
          "Melee Weapons": 2,
          "Defense": 1,
          "Stealth": 2,
          "Tracking": 2
        },
        "weapon": {
          "name": "Raking limbs",
          "impact": 2,
          "damageType": "physical",
          "range": "melee",
          "attribute": "Might",
          "skill": "Melee Weapons"
        },
        "passiveGuard": 2,
        "armorProtection": 0,
        "groupSize": "1"
      }
    ],
    "items": [
      {
        "id": "item-signal-lantern",
        "name": "Signal Lantern",
        "summary": "A shuttered lantern used to send coded harbor and watchstation signals.",
        "tags": [
          "tool",
          "signal",
          "light"
        ],
        "itemCategory": "tool",
        "description": "A hooded oil lantern with an adjustable shutter and a three-color glass slide.",
        "bulk": 1,
        "quality": "Reliable",
        "properties": [
          "Can signal across a clear line of sight",
          "Requires oil and a flame source"
        ],
        "toolKind": "signal-lantern",
        "materialType": null,
        "materialGrade": null,
        "locationIds": ["loc-lantern-quay"],
        "quantity": 1
      },
      {
        "id": "item-warded-chart",
        "name": "Warded Tide Chart",
        "summary": "A waterproof chart showing old tide channels and ward-marked structures.",
        "tags": [
          "map",
          "archive",
          "research"
        ],
        "itemCategory": "gear",
        "description": "The chart is incomplete; several channels are marked with obsolete symbols.",
        "bulk": 1,
        "quality": "Fine",
        "properties": [
          "Provides a recorded reference for navigation or Arcane Lore",
          "Does not reveal uncharted routes"
        ],
        "toolKind": null,
        "materialType": null,
        "materialGrade": null,
        "locationIds": ["loc-tidewatch"],
        "quantity": 1
      },
      {
        "id": "item-reedglass-filter",
        "name": "Reedglass Filter",
        "summary": "A replaceable mesh filter used to separate fine mineral grit from marsh water.",
        "tags": [
          "tool",
          "water",
          "crafting"
        ],
        "itemCategory": "tool",
        "description": "A hand-fitted mesh and ceramic cup. The filter needs cleaning after heavy use.",
        "bulk": 1,
        "quality": "Basic",
        "properties": [
          "Can clarify a small batch of water when properly used",
          "Does not make contaminated water automatically safe"
        ],
        "toolKind": "water-filter",
        "materialType": null,
        "materialGrade": null,
        "locationIds": ["loc-reedglass-crossing"],
        "quantity": 1
      },
      {
        "id": "item-tideglass-vial",
        "name": "Tideglass Vial",
        "summary": "A stoppered glass vial for preserving a sample of water, residue, or reagent.",
        "tags": [
          "container",
          "sample",
          "crafting"
        ],
        "itemCategory": "gear",
        "description": "Thick glass, a waxed stopper, and a scratched measurement line.",
        "bulk": 0,
        "quality": "Durable",
        "properties": [
          "Holds one small sample",
          "Contents still need identification"
        ],
        "toolKind": null,
        "materialType": null,
        "materialGrade": null,
        "locationIds": ["loc-silt-archive"],
        "quantity": 1
      },
      {
        "id": "item-medical-case",
        "name": "Field Medical Case",
        "summary": "A compact case for organized dressings and basic treatment tools.",
        "tags": [
          "tool",
          "medicine",
          "field"
        ],
        "itemCategory": "tool",
        "description": "Contains clean wraps, forceps, scissors, and a limited supply of antiseptic.",
        "bulk": 2,
        "quality": "Reliable",
        "properties": [
          "Counts as a suitable field medical kit when contents remain stocked",
          "Does not replace missing specialized medicines"
        ],
        "toolKind": "medical-kit",
        "materialType": null,
        "materialGrade": null,
        "locationIds": ["loc-tidewatch"],
        "quantity": 1
      },
      {
        "id": "item-archive-key",
        "name": "Archive Gate Key",
        "summary": "A heavy iron key stamped with the old Meridian tide mark.",
        "tags": [
          "key",
          "quest",
          "archive"
        ],
        "itemCategory": "quest",
        "description": "The key fits the outer flood-gate lock. It does not deactivate the ward.",
        "bulk": 0,
        "quality": "Worn",
        "properties": [
          "Opens the outer flood-gate mechanism",
          "Does not unlock sealed interior records"
        ],
        "toolKind": null,
        "materialType": null,
        "materialGrade": null,
        "locationIds": ["loc-silt-archive"],
        "quantity": 1
      }
    ],
    "factions": [
      {
        "id": "faction-lantern-compact",
        "name": "Lantern Compact",
        "summary": "Harbor wardens, ferry operators, and merchants maintaining the quay's shared warning systems.",
        "tags": [
          "civic",
          "harbor"
        ],
        "identity": "A practical civic compact formed to keep the harbor, ferry routes, and tide warnings functioning.",
        "goals": "Maintain safe harbor operations and secure a reliable flood warning before the next spring tide.",
        "methods": "Public notices, shared labor, harbor access, and negotiated use of transport.",
        "reach": "regional",
        "leadershipNpcIds": [
          "npc-warden-eln"
        ],
        "homeLocationIds": [
          "loc-lantern-quay"
        ],
        "rivalFactionIds": [
          "faction-ashen-synod"
        ],
        "assets": [
          {
            "type": "institutions",
            "description": "Harbor warning station and public bell network"
          },
          {
            "type": "people",
            "description": "Ferry crews and quay wardens"
          }
        ],
        "constraints": [
          "Cannot close the harbor without evidence of a credible danger",
          "Members disagree over evacuation costs"
        ],
        "vulnerabilities": [
          "The warning network depends on the old bell sequence"
        ],
        "publicReputation": "Generally dependable, though slow to act without evidence."
      },
      {
        "id": "faction-riverbound-league",
        "name": "Riverbound League",
        "summary": "Marsh guides, boat crews, and floodplain settlements defending route access.",
        "tags": [
          "regional",
          "trade",
          "guides"
        ],
        "identity": "A loose regional league of marsh communities and river operators.",
        "goals": "Keep the channels open and prevent outside interests from controlling the floodplain crossings.",
        "methods": "Route knowledge, local labor, toll agreements, and selective cooperation.",
        "reach": "regional",
        "leadershipNpcIds": [
          "npc-joryn-reed"
        ],
        "homeLocationIds": [
          "loc-reedglass-crossing",
          "loc-tidewatch"
        ],
        "rivalFactionIds": [
          "faction-lantern-compact"
        ],
        "assets": [
          {
            "type": "people",
            "description": "Local guides and experienced boat crews"
          },
          {
            "type": "knowledge",
            "description": "Seasonal routes through the Reedglass marsh"
          }
        ],
        "constraints": [
          "Will not expose settlements to a known flood risk",
          "Members may refuse work that benefits a rival"
        ],
        "vulnerabilities": [
          "Guide markers have been removed from a key channel"
        ],
        "publicReputation": "Useful and independent; outsiders sometimes mistake caution for obstruction."
      },
      {
        "id": "faction-ashen-synod",
        "name": "Ashen Synod",
        "summary": "Archivists and ward-keepers preserving the Meridian floodplain's old magical infrastructure.",
        "tags": [
          "scholarly",
          "magical",
          "archive"
        ],
        "identity": "A custodial order responsible for old wards, archives, and the safe handling of pre-collapse magical devices.",
        "goals": "Preserve the Silt Archive and prevent uncontrolled use of the Meridian engine.",
        "methods": "Restricted records, licensed specialists, ward protocols, and negotiated access.",
        "reach": "setting-specific",
        "leadershipNpcIds": [
          "npc-sister-avel"
        ],
        "homeLocationIds": [
          "loc-silt-archive"
        ],
        "rivalFactionIds": [
          "faction-lantern-compact"
        ],
        "assets": [
          {
            "type": "knowledge",
            "description": "Ward pattern records and archive access protocols"
          },
          {
            "type": "institutions",
            "description": "A network of trained archive custodians"
          }
        ],
        "constraints": [
          "Will not expose protected records without a valid purpose",
          "Cannot safely operate the Meridian engine alone"
        ],
        "vulnerabilities": [
          "Its ward knowledge is concentrated among a few specialists"
        ],
        "publicReputation": "Secretive but respected for preserving dangerous knowledge."
      }
    ],
    "encounters": [
      {
        "id": "encounter-quay-crowd",
        "name": "The Bell and the Quay Crowd",
        "summary": "A public disturbance forms around the out-of-sequence bell and conflicting evacuation rumors.",
        "tags": [
          "social",
          "crowd",
          "starting-scene"
        ],
        "locationIds": [
          "loc-lantern-quay"
        ],
        "npcIds": [
          "npc-mara-vell",
          "npc-warden-eln"
        ],
        "creatureIds": [],
        "stakes": "Who receives the warning first and whether the crowd remains orderly.",
        "pressure": "The tide is turning and the bell sequence is drawing attention.",
        "objectives": [
          "Establish what has actually happened",
          "Keep a safe route open",
          "Decide which authority to warn"
        ],
        "environmentFeatures": [
          "Narrow ferry lanes",
          "Bell tower service stair",
          "Public signal board"
        ],
        "difficulty": "moderate",
        "canStartCombat": false
      },
      {
        "id": "encounter-salvage-patrol",
        "name": "Salvage Crew at Tidewatch",
        "summary": "A salvage patrol is moving a sealed case through the abandoned station.",
        "tags": [
          "social",
          "stealth",
          "combat-possible"
        ],
        "locationIds": [
          "loc-tidewatch"
        ],
        "npcIds": [
          "npc-captain-hadrik"
        ],
        "creatureIds": [],
        "stakes": "Secure evidence without losing control of the station or escalating into a fight.",
        "pressure": "The crew intends to depart before the next tide marker.",
        "objectives": [
          "Identify the crew's purpose",
          "Secure or document the cargo",
          "Choose whether to negotiate, follow, or confront"
        ],
        "environmentFeatures": [
          "Broken signal frame",
          "Collapsed upper platform",
          "Two narrow approaches"
        ],
        "difficulty": "difficult",
        "canStartCombat": true
      },
      {
        "id": "encounter-reedglass-beasts",
        "name": "Movement in the Reedglass",
        "summary": "Territorial marsh creatures defend a channel while the water rises.",
        "tags": [
          "wilderness",
          "creatures",
          "hazard"
        ],
        "locationIds": [
          "loc-reedglass-crossing"
        ],
        "npcIds": [
          "npc-joryn-reed"
        ],
        "creatureIds": [
          "creature-brackish-hound",
          "creature-glassback-crab"
        ],
        "stakes": "Cross safely, avoid harming the creatures unnecessarily, or protect the guide.",
        "pressure": "Water level is rising; the safe channel is narrowing.",
        "objectives": [
          "Determine which channel remains firm",
          "Avoid or manage the creatures",
          "Reach the far bank with supplies intact"
        ],
        "environmentFeatures": [
          "Unstable mud",
          "High reed screens",
          "Raised causeway"
        ],
        "difficulty": "difficult",
        "canStartCombat": true
      },
      {
        "id": "encounter-silt-ward",
        "name": "The Ward at the Silt Archive",
        "summary": "A flood-responsive ward blocks the archive entrance.",
        "tags": [
          "magic",
          "puzzle",
          "hazard"
        ],
        "locationIds": [
          "loc-silt-archive"
        ],
        "npcIds": [
          "npc-sister-avel"
        ],
        "creatureIds": [
          "creature-marsh-stalker"
        ],
        "stakes": "Open a safe path without damaging the archive or releasing the ward's stored energy.",
        "pressure": "The rising water is destabilizing the outer lattice.",
        "objectives": [
          "Identify the ward's trigger",
          "Control the water pressure",
          "Open the gate without breaking the inner seal"
        ],
        "environmentFeatures": [
          "Flood-gate wheel",
          "Bell-tone sigils",
          "Fragile archive shelves"
        ],
        "difficulty": "veryDifficult",
        "canStartCombat": false
      }
    ],
    "quests": [
      {
        "id": "quest-bell-sequence",
        "name": "The Bell Out of Sequence",
        "summary": "Discover why the harbor bell is sounding before its expected tide marker.",
        "tags": [
          "main",
          "investigation",
          "harbor"
        ],
        "objectiveIds": [
          "objective-bell-observe",
          "objective-bell-compare",
          "objective-bell-warn"
        ],
        "objectives": [
          {
            "id": "objective-bell-observe",
            "description": "Record the bell's actual sequence against the current tide.",
            "locationIds": [
              "loc-lantern-quay"
            ],
            "npcIds": [
              "npc-mara-vell"
            ],
            "requiredEvidenceTags": [
              "observation"
            ],
            "order": 1
          },
          {
            "id": "objective-bell-compare",
            "description": "Compare the bell timing with the tide chart or watchstation signal frame.",
            "locationIds": [
              "loc-tidewatch"
            ],
            "npcIds": [
              "npc-warden-eln"
            ],
            "requiredEvidenceTags": [
              "comparison"
            ],
            "order": 2
          },
          {
            "id": "objective-bell-warn",
            "description": "Decide which communities or authorities receive the verified warning.",
            "locationIds": [
              "loc-lantern-quay"
            ],
            "npcIds": [
              "npc-warden-eln"
            ],
            "requiredEvidenceTags": [
              "warning-decision"
            ],
            "order": 3
          }
        ],
        "locationIds": [
          "loc-lantern-quay",
          "loc-tidewatch"
        ],
        "npcIds": [
          "npc-mara-vell",
          "npc-warden-eln"
        ],
        "factionIds": [
          "faction-lantern-compact"
        ],
        "encounterIds": [
          "encounter-quay-crowd",
          "encounter-salvage-patrol"
        ],
        "prerequisiteQuestIds": [],
        "consequences": [
          "A verified warning may preserve time for evacuation.",
          "Withholding or misdirecting the warning changes trust and later access."
        ]
      },
      {
        "id": "quest-reedglass-route",
        "name": "The Reedglass Route",
        "summary": "Find and document a reliable crossing through the changing marsh channels.",
        "tags": [
          "travel",
          "exploration"
        ],
        "objectiveIds": [
          "objective-route-mark",
          "objective-route-verify"
        ],
        "objectives": [
          {
            "id": "objective-route-mark",
            "description": "Locate the missing guide stakes or identify their replacements.",
            "locationIds": [
              "loc-reedglass-crossing"
            ],
            "npcIds": [
              "npc-joryn-reed"
            ],
            "requiredEvidenceTags": [
              "route-mark"
            ],
            "order": 1
          },
          {
            "id": "objective-route-verify",
            "description": "Verify a safe route at the current water level.",
            "locationIds": [
              "loc-reedglass-crossing"
            ],
            "npcIds": [
              "npc-joryn-reed"
            ],
            "requiredEvidenceTags": [
              "route-check"
            ],
            "order": 2
          }
        ],
        "locationIds": [
          "loc-reedglass-crossing",
          "loc-silt-archive"
        ],
        "npcIds": [
          "npc-joryn-reed"
        ],
        "factionIds": [
          "faction-riverbound-league"
        ],
        "encounterIds": [
          "encounter-reedglass-beasts"
        ],
        "prerequisiteQuestIds": [],
        "consequences": [
          "A verified route improves future planning.",
          "A rushed route may expose travelers to a recorded hazard."
        ]
      },
      {
        "id": "quest-glass-fever",
        "name": "The Glass Fever Cases",
        "summary": "Investigate the strange illness reported among workers exposed to archive runoff.",
        "tags": [
          "medicine",
          "research"
        ],
        "objectiveIds": [
          "objective-fever-sample",
          "objective-fever-source",
          "objective-fever-protocol"
        ],
        "objectives": [
          {
            "id": "objective-fever-sample",
            "description": "Collect a clearly sourced sample from an affected area.",
            "locationIds": [
              "loc-silt-archive"
            ],
            "npcIds": [
              "npc-sister-avel"
            ],
            "requiredEvidenceTags": [
              "sample"
            ],
            "order": 1
          },
          {
            "id": "objective-fever-source",
            "description": "Establish which exposure pathway is supported by evidence.",
            "locationIds": [
              "loc-silt-archive"
            ],
            "npcIds": [
              "npc-sister-avel"
            ],
            "requiredEvidenceTags": [
              "diagnosis"
            ],
            "order": 2
          },
          {
            "id": "objective-fever-protocol",
            "description": "Test a treatment protocol under documented safeguards.",
            "locationIds": [
              "loc-tidewatch"
            ],
            "npcIds": [
              "npc-warden-eln"
            ],
            "requiredEvidenceTags": [
              "protocol-test"
            ],
            "order": 3
          }
        ],
        "locationIds": [
          "loc-silt-archive",
          "loc-tidewatch"
        ],
        "npcIds": [
          "npc-sister-avel",
          "npc-warden-eln"
        ],
        "factionIds": [
          "faction-ashen-synod"
        ],
        "encounterIds": [
          "encounter-silt-ward"
        ],
        "prerequisiteQuestIds": [],
        "consequences": [
          "A supported protocol may guide later treatment.",
          "An untested theory is not a cure."
        ]
      },
      {
        "id": "quest-meridian-engine",
        "name": "The Meridian Engine",
        "summary": "Determine whether the failing floodplain engine should be stabilized, disabled, or redirected.",
        "tags": [
          "campaign",
          "finale",
          "magic"
        ],
        "objectiveIds": [
          "objective-engine-access",
          "objective-engine-understand",
          "objective-engine-decision"
        ],
        "objectives": [
          {
            "id": "objective-engine-access",
            "description": "Reach the engine control chamber safely.",
            "locationIds": [
              "loc-silt-archive"
            ],
            "npcIds": [
              "npc-sister-avel"
            ],
            "requiredEvidenceTags": [
              "access"
            ],
            "order": 1
          },
          {
            "id": "objective-engine-understand",
            "description": "Determine the costs and consequences of its available control methods.",
            "locationIds": [
              "loc-silt-archive"
            ],
            "npcIds": [
              "npc-sister-avel"
            ],
            "requiredEvidenceTags": [
              "system-model"
            ],
            "order": 2
          },
          {
            "id": "objective-engine-decision",
            "description": "Choose and attempt a grounded control plan.",
            "locationIds": [
              "loc-silt-archive"
            ],
            "npcIds": [
              "npc-sister-avel",
              "npc-captain-hadrik"
            ],
            "requiredEvidenceTags": [
              "decision"
            ],
            "order": 3
          }
        ],
        "locationIds": [
          "loc-silt-archive"
        ],
        "npcIds": [
          "npc-sister-avel",
          "npc-captain-hadrik"
        ],
        "factionIds": [
          "faction-ashen-synod",
          "faction-lantern-compact",
          "faction-riverbound-league"
        ],
        "encounterIds": [
          "encounter-silt-ward"
        ],
        "prerequisiteQuestIds": [
          "quest-bell-sequence"
        ],
        "consequences": [
          "The choice changes flood risk, access, and faction relationships.",
          "No option is assumed safe before its requirements are met."
        ]
      }
    ],
    "rumors": [
      {
        "id": "rumor-early-bell",
        "name": "The Bell Before the Tide",
        "summary": "A report that the harbor bell has rung before the official tide marker.",
        "tags": [
          "bell",
          "public",
          "investigation"
        ],
        "text": "The bell rang twice before the tide marker turned, then returned to its ordinary sequence.",
        "sourceNpcId": "npc-mara-vell",
        "sourceLocationId": "loc-lantern-quay",
        "truthStatus": "unverified",
        "visibility": "public",
        "relatedIds": [
          "quest-bell-sequence",
          "event-bell-signal-drift"
        ],
        "evidenceRequired": "Compare a direct observation with a reliable tide record."
      },
      {
        "id": "rumor-sealed-crate",
        "name": "The Sealed Crate at Tidewatch",
        "summary": "A report that a sealed case was moved to the watchstation after dark.",
        "tags": [
          "salvage",
          "secret"
        ],
        "text": "A covered case was carried from the quay to Tidewatch after the last ferry.",
        "sourceNpcId": "npc-mara-vell",
        "sourceLocationId": "loc-lantern-quay",
        "truthStatus": "unverified",
        "visibility": "private",
        "relatedIds": [
          "npc-captain-hadrik",
          "encounter-salvage-patrol"
        ],
        "evidenceRequired": "Find a witness, manifest, or physical trace."
      },
      {
        "id": "rumor-glass-fever",
        "name": "Glass in the Water",
        "summary": "A report that marsh workers developed a glass-like rash after handling runoff.",
        "tags": [
          "illness",
          "water",
          "medical"
        ],
        "text": "Two workers reported sharp crystal-like irritation after clearing a channel near the archive.",
        "sourceNpcId": "npc-warden-eln",
        "sourceLocationId": "loc-tidewatch",
        "truthStatus": "unverified",
        "visibility": "public",
        "relatedIds": [
          "quest-glass-fever",
          "event-runoff-spread"
        ],
        "evidenceRequired": "Collect and compare properly sourced samples."
      },
      {
        "id": "rumor-synod-key",
        "name": "The Synod's Spare Key",
        "summary": "A claim that the archive wardens keep a second key outside the archive.",
        "tags": [
          "archive",
          "access",
          "secret"
        ],
        "text": "A spare flood-gate key may be held by a Synod custodian rather than inside the archive.",
        "sourceNpcId": "npc-sister-avel",
        "sourceLocationId": "loc-silt-archive",
        "truthStatus": "unverified",
        "visibility": "secret",
        "relatedIds": [
          "faction-ashen-synod",
          "item-archive-key"
        ],
        "evidenceRequired": "Verify the claim through a custodian or a matching lock."
      }
    ],
    "worldEvents": [
      {
        "id": "event-bell-signal-drift",
        "name": "Bell Signal Drift",
        "summary": "The harbor bell's timing no longer matches the tide marker.",
        "tags": [
          "warning",
          "harbor",
          "clock"
        ],
        "trigger": {
          "kind": "manual",
          "description": "The player or Director records a verified bell-sequence discrepancy."
        },
        "description": "The public warning system may be unreliable during the next tide change.",
        "possibleConsequences": [
          "The Lantern Compact may issue a precautionary notice.",
          "Ferry schedules may be suspended if danger is verified."
        ],
        "relatedQuestIds": [
          "quest-bell-sequence"
        ],
        "locationIds": [
          "loc-lantern-quay"
        ],
        "factionIds": [
          "faction-lantern-compact"
        ],
        "automatic": false
      },
      {
        "id": "event-rising-spring-tide",
        "name": "Rising Spring Tide",
        "summary": "The seasonal tide is approaching its highest recorded mark.",
        "tags": [
          "environment",
          "time",
          "hazard"
        ],
        "trigger": {
          "kind": "manual",
          "description": "A recorded time or travel event confirms the tide threshold."
        },
        "description": "Low channels and the lower archive approach become increasingly dangerous.",
        "possibleConsequences": [
          "A low route may become impassable.",
          "The flood-gate may need a different approach."
        ],
        "relatedQuestIds": [
          "quest-reedglass-route",
          "quest-meridian-engine"
        ],
        "locationIds": [
          "loc-reedglass-crossing",
          "loc-silt-archive"
        ],
        "factionIds": [
          "faction-riverbound-league"
        ],
        "automatic": false
      },
      {
        "id": "event-runoff-spread",
        "name": "Archive Runoff Exposure",
        "summary": "Runoff from the old engine reaches an additional work area.",
        "tags": [
          "medical",
          "environment",
          "threat"
        ],
        "trigger": {
          "kind": "campaign-event",
          "eventType": "TravelHazardRecorded",
          "description": "A recorded TravelHazardRecorded event confirms additional runoff exposure."
        },
        "description": "More workers may be exposed if the runoff path is not contained.",
        "possibleConsequences": [
          "New samples may be needed.",
          "The Field Medical Case may be requested by the watchstation."
        ],
        "relatedQuestIds": [
          "quest-glass-fever",
          "quest-meridian-engine"
        ],
        "locationIds": [
          "loc-silt-archive",
          "loc-tidewatch"
        ],
        "factionIds": [
          "faction-ashen-synod",
          "faction-lantern-compact"
        ],
        "automatic": false
      },
      {
        "id": "event-salvage-departure",
        "name": "The Salvage Crew Moves",
        "summary": "The salvage team prepares to move its sealed cargo before the next tide marker.",
        "tags": [
          "faction",
          "opposition",
          "timing"
        ],
        "trigger": {
          "kind": "manual",
          "description": "A campaign event establishes that the salvage crew is ready to depart."
        },
        "description": "The window to observe, negotiate with, or intercept the crew may close.",
        "possibleConsequences": [
          "The cargo changes location.",
          "A later encounter begins from a different position."
        ],
        "relatedQuestIds": [
          "quest-meridian-engine",
          "quest-meridian-engine"
        ],
        "locationIds": [
          "loc-tidewatch"
        ],
        "factionIds": [
          "faction-riverbound-league"
        ],
        "automatic": false
      }
    ]
  }
})
});
export const DEFAULT_WORLD_CONTENT_PACK_ID = "meridian-coast";

const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const validText = (value,max=500) => typeof value === "string" && value.trim().length>0 && value.length<=max;
const optionalText = (value,max=500) => value===undefined || value===null || value==="" || validText(value,max);
const stringList = (value,max=24,length=180) => Array.isArray(value) && value.length<=max && value.every(item=>validText(item,length));
const objectList = (value,max=24,validate=()=>true) => Array.isArray(value) && value.length<=max && value.every(validate);
const enumValue = (value,allowed) => allowed.includes(value);
const ATTRIBUTE_NAMES=["Might","Agility","Endurance","Intellect","Awareness","Presence","Resolve"];
const SKILL_NAMES=["Animal Handling","Arcane Lore","Athletics","Crafting","Deception","Defense","History","Insight","Investigation","Medicine","Melee Weapons","Navigation","Persuasion","Ranged Weapons","Sleight of Hand","Spellcasting","Stealth","Survival","Tracking"];
const rankedRecord=(value,names,min,max,requireAll=false)=>isRecord(value)&&(!requireAll||names.every(name=>Object.hasOwn(value,name)))&&Object.entries(value).every(([name,rank])=>names.includes(name)&&Number.isInteger(rank)&&rank>=min&&rank<=max);
const REF_FIELDS = Object.freeze({
  locations:{connectedLocationIds:"locations",npcIds:"npcs",creatureIds:"creatures",factionIds:"factions",encounterIds:"encounters",questIds:"quests"},
  npcs:{locationIds:"locations",factionIds:"factions"},
  creatures:{habitatLocationIds:"locations"},
  items:{locationIds:"locations"},
  encounters:{locationIds:"locations",npcIds:"npcs",creatureIds:"creatures"},
  quests:{locationIds:"locations",npcIds:"npcs",factionIds:"factions",encounterIds:"encounters",prerequisiteQuestIds:"quests"},
  rumors:{sourceNpcId:"npcs",sourceLocationId:"locations"},
  worldEvents:{relatedQuestIds:"quests",locationIds:"locations",factionIds:"factions"},
  factions:{leadershipNpcIds:"npcs",homeLocationIds:"locations",rivalFactionIds:"factions"},
});
const REF_ARRAYS = Object.freeze({
  locations:["connectedLocationIds","npcIds","creatureIds","factionIds","encounterIds","questIds"],
  npcs:["locationIds","factionIds"], creatures:["habitatLocationIds"], items:["locationIds"],
  encounters:["locationIds","npcIds","creatureIds"],
  quests:["locationIds","npcIds","factionIds","encounterIds","prerequisiteQuestIds"],
  rumors:["relatedIds"], worldEvents:["relatedQuestIds","locationIds","factionIds"],
  factions:["leadershipNpcIds","homeLocationIds","rivalFactionIds"],
});
function validateCategoryFields(type,row) {
  switch(type) {
    case "locations": return validText(row.region,120)&&validText(row.description,1200)&&stringList(row.features,20,240)&&stringList(row.hazards,20,240);
    case "npcs": return validText(row.role,120)&&validText(row.description,1000)&&stringList(row.motives,12,240)&&stringList(row.limits,12,240)&&objectList(row.knowledge,24,x=>isRecord(x)&&validText(x.topic,80)&&validText(x.fact,400)&&enumValue(x.visibility,["public","private","secret"]))&&(row.attitudeSeed===undefined||(Number.isInteger(row.attitudeSeed)&&row.attitudeSeed>=-2&&row.attitudeSeed<=2))&&(row.trustSeed===undefined||(Number.isInteger(row.trustSeed)&&row.trustSeed>=0&&row.trustSeed<=3))&&optionalText(row.contactRole,120);
    case "creatures": return validText(row.creatureType,80)&&validText(row.description,1000)&&validText(row.behavior,500)&&enumValue(row.threat,["low","moderate","high","extreme"])&&rankedRecord(row.attributes,ATTRIBUTE_NAMES,1,5,true)&&rankedRecord(row.skills,SKILL_NAMES,0,6)&&isRecord(row.weapon)&&validText(row.weapon.name,80)&&Number.isInteger(row.weapon.impact)&&row.weapon.impact>=1&&row.weapon.impact<=3&&enumValue(row.weapon.damageType,["physical","other"])&&enumValue(row.weapon.range,["melee","ranged"])&&ATTRIBUTE_NAMES.includes(row.weapon.attribute)&&SKILL_NAMES.includes(row.weapon.skill)&&Number.isInteger(row.passiveGuard)&&row.passiveGuard>=0&&row.passiveGuard<=4&&Number.isInteger(row.armorProtection)&&row.armorProtection>=0&&row.armorProtection<=2;
    case "items": return enumValue(row.itemCategory,["weapon","armor","tool","consumable","material","gear","quest"])&&validText(row.description,700)&&Number.isInteger(row.bulk)&&row.bulk>=0&&row.bulk<=20&&validText(row.quality,60)&&stringList(row.properties,12,240)&&Number.isInteger(row.quantity)&&row.quantity>=1&&row.quantity<=999&&Array.isArray(row.locationIds)&&row.locationIds.length>0&&stringList(row.locationIds,12,120)&&(row.toolKind===null||optionalText(row.toolKind,80))&&(row.materialType===null||optionalText(row.materialType,80))&&(row.materialGrade===null||enumValue(row.materialGrade,["Common","Fine","Rare","Exotic"]));
    case "encounters": return validText(row.stakes,600)&&validText(row.pressure,500)&&stringList(row.objectives,12,300)&&stringList(row.environmentFeatures,16,180)&&enumValue(row.difficulty,["easy","moderate","difficult","veryDifficult","extreme","legendary"])&&typeof row.canStartCombat==="boolean";
    case "quests": return validText(row.objectives?.[0]?.id,100)&&objectList(row.objectives,12,x=>isRecord(x)&&validText(x.id,100)&&validText(x.description,400)&&Number.isInteger(x.order)&&x.order>=1&&stringList(x.requiredEvidenceTags??[],12,60)&&(x.locationIds===undefined||stringList(x.locationIds,12,120))&&(x.npcIds===undefined||stringList(x.npcIds,12,120)));
    case "rumors": return validText(row.text,600)&&validText(row.evidenceRequired,400)&&enumValue(row.truthStatus,["unverified","confirmed","disproved"])&&enumValue(row.visibility,["public","private","secret"])&&(optionalText(row.sourceNpcId,120))&&(optionalText(row.sourceLocationId,120));
    case "worldEvents": return isRecord(row.trigger)&&enumValue(row.trigger.kind,["manual","campaign-event","clock"])&&validText(row.trigger.description,400)&&(row.trigger.kind!=="campaign-event"||validText(row.trigger.eventType,100))&&validText(row.description,800)&&stringList(row.possibleConsequences,8,300)&&typeof row.automatic==="boolean"&&row.automatic===false;
    case "factions": return validText(row.identity,500)&&validText(row.goals,600)&&validText(row.methods,500)&&enumValue(row.reach,["local","regional","national","international","setting-specific"])&&objectList(row.assets,16,x=>isRecord(x)&&enumValue(x.type,["people","money","territory","knowledge","institutions","force","other"])&&validText(x.description,300))&&stringList(row.constraints,12,240)&&stringList(row.vulnerabilities,12,240)&&validText(row.publicReputation,220);
    default: return false;
  }
}
export function validateWorldContentRecord(type,row,{knownIdsByType=null,allowUnknownReferences=false}={}) {
  if(!CONTENT_TYPES.includes(type)||!isRecord(row)||!validText(row.id,120)||!validText(row.name,120)||!validText(row.summary,500)||!stringList(row.tags??[],16,60)||(row.settingId!==undefined&&!validText(row.settingId,80))||!validateCategoryFields(type,row)) {
    return {valid:false,code:"content-record-invalid",message:"The "+String(type)+" record is incomplete or does not match its versioned content schema."};
  }
  const refs=REF_FIELDS[type]??{},arrays=REF_ARRAYS[type]??[];
  for(const [field,targetType] of Object.entries(refs)) {
    const ids=arrays.includes(field)?(row[field]??[]):(row[field]===undefined||row[field]===null?[]:[row[field]]);
    if(!Array.isArray(ids)||ids.some(id=>typeof id!=="string"||!id.trim()))return {valid:false,code:"content-reference-invalid",message:field+" must contain stable content IDs."};
    if(!allowUnknownReferences&&knownIdsByType&&ids.some(id=>!(knownIdsByType[targetType]??[]).includes(id)))return {valid:false,code:"content-reference-missing",message:field+" refers to a missing "+targetType+" record."};
  }
  if(type==="rumors"&&Array.isArray(row.relatedIds)&&row.relatedIds.some(id=>!validText(id,120)))return {valid:false,code:"content-reference-invalid",message:"Rumor relatedIds must contain stable content IDs."};
  if(type==="rumors"&&knownIdsByType&&Array.isArray(row.relatedIds)){const allKnown=new Set(Object.values(knownIdsByType).flat());if(row.relatedIds.some(id=>!allKnown.has(id)))return {valid:false,code:"content-reference-missing",message:"Rumor relatedIds contains a missing content record."};}
  if(type==="quests"){
    if(new Set(row.objectives.map(x=>x.id)).size!==row.objectives.length)return {valid:false,code:"content-objective-id-duplicate",message:"Quest objective IDs must be unique."};
    const orders=row.objectives.map(x=>x.order);
    if(new Set(orders).size!==orders.length||orders.some((value,index)=>value!==index+1))return {valid:false,code:"content-objective-order-invalid",message:"Quest objective order must be unique and consecutive from one."};
    if(knownIdsByType)for(const objective of row.objectives)for(const [field,target] of [["locationIds","locations"],["npcIds","npcs"]])if((objective[field]??[]).some(id=>!(knownIdsByType[target]??[]).includes(id)))return {valid:false,code:"content-reference-missing",message:"Quest objective "+field+" contains a missing "+target+" record."};
  }
  return {valid:true,code:"content-record-valid",message:"Content record conforms to the versioned schema."};
}
export function validateWorldContentPack(contentPack) {
  if(!isRecord(contentPack)||!validText(contentPack.id,80)||!validText(contentPack.name,120)||!validText(contentPack.version,40)||!isRecord(contentPack.records))return {valid:false,errors:["Content pack header is invalid."]};
  const ids=new Set(),knownIdsByType={};const errors=[];
  for(const type of CONTENT_TYPES) {
    const rows=contentPack.records[type];if(!Array.isArray(rows)){errors.push(type+" is missing.");continue;}
    knownIdsByType[type]=rows.map(row=>row?.id).filter(Boolean);
    for(const row of rows) {
      if(ids.has(row?.id))errors.push("Duplicate content ID: "+row.id);ids.add(row?.id);
      const result=validateWorldContentRecord(type,row,{allowUnknownReferences:true});
      if(!result.valid)errors.push(type+"/"+(row?.id??"unknown")+": "+result.message);
    }
  }
  for(const type of CONTENT_TYPES)for(const row of contentPack.records[type]??[]) {
    if(row.settingId!==undefined&&row.settingId!==contentPack.id)errors.push(type+"/"+row.id+": settingId does not match its content pack.");
    const result=validateWorldContentRecord(type,row,{knownIdsByType});
    if(!result.valid)errors.push(type+"/"+row.id+": "+result.message);
    if(type==="rumors")for(const id of row.relatedIds??[])if(!ids.has(id))errors.push("rumors/"+row.id+": related ID "+id+" is missing.");
  }
  return {valid:errors.length===0,errors};
}
export function getWorldContentPack(packId=DEFAULT_WORLD_CONTENT_PACK_ID) {
  const pack=WORLD_CONTENT_PACKS[packId];return pack?structuredClone(pack):null;
}
export function getWorldContentRecord(type,id,packId=DEFAULT_WORLD_CONTENT_PACK_ID) {
  if(!CONTENT_TYPES.includes(type))return null;
  const pack=WORLD_CONTENT_PACKS[packId];const row=pack?.records?.[type]?.find(item=>item.id===id);return row?structuredClone(row):null;
}
export function listWorldContentRecords({type=null,query="",tags=[],packId=DEFAULT_WORLD_CONTENT_PACK_ID}={}) {
  const pack=WORLD_CONTENT_PACKS[packId];if(!pack)return [];
  const types=type?[type]:CONTENT_TYPES,needle=String(query).trim().toLowerCase(),wanted=new Set(tags.map(tag=>String(tag).toLowerCase()));
  return types.filter(key=>CONTENT_TYPES.includes(key)).flatMap(key=>(pack.records[key]??[]).filter(row=>
    (!needle||[row.name,row.summary,row.description??"",row.text??""].join(" ").toLowerCase().includes(needle))&&
    [...wanted].every(tag=>(row.tags??[]).some(value=>value.toLowerCase()===tag))
  ).map(row=>({...structuredClone(row),type:key})));
}
export function createCampaignWorldContent(setting="The Meridian Coast",campaignId="campaign") {
  const settingText=String(setting||"The Meridian Coast").slice(0,160);
  const normalized=settingText.trim().toLowerCase();
  const packCandidate=getWorldContentPack();
  const useMeridianPack=(packCandidate.settingAliases??[]).some(alias=>alias.toLowerCase()===normalized) ||
    normalized==="the meridian coast" || normalized==="meridian coast";
  const pack=useMeridianPack?packCandidate:null;
  const settingId=pack?.id??(normalized.replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"custom-world");
  const quest=pack?.records.quests.find(row=>row.id==="quest-bell-sequence")??null;
  const instances=Object.fromEntries(CONTENT_TYPES.map(type=>[type,[]]));
  if(pack){
    instances.locations=[{id:campaignId+":content:location:loc-lantern-quay",contentId:"loc-lantern-quay",status:"current",createdAt:null,updatedAt:null}];
    instances.quests=[{id:campaignId+":content:quest:"+quest.id,contentId:quest.id,status:"active",createdAt:null,updatedAt:null}];
  }
  return {
    schemaVersion:CONTENT_SCHEMA_VERSION,packId:pack?.id??null,packVersion:pack?.version??"custom",
    settingId,enabledContentIds:pack?CONTENT_TYPES.flatMap(type=>pack.records[type].map(row=>row.id)):[],
    currentLocationId:pack?"loc-lantern-quay":null,
    currentLocationName:pack?"Lantern Quay":null,
    instances,customRecords:Object.fromEntries(CONTENT_TYPES.map(type=>[type,[]])),
    questProgress:quest?{[quest.id]:{contentId:quest.id,status:"active",objectiveStates:Object.fromEntries(quest.objectives.map((row,index)=>[row.id,index===0?"active":"locked"])),usedEvidenceEventIds:[],updatedAt:null}}:{},
    rumorDiscoveries:[],
    worldEventStates:pack?Object.fromEntries(pack.records.worldEvents.map(row=>[row.id,{contentId:row.id,status:"dormant",triggeredByEventId:null,resolvedByEventId:null}])):{},
    revision:0,updatedAt:null,setting:settingText,campaignId,
  };
}
export function getCampaignContentRecord(contentState,type,id) {
  if(!CONTENT_TYPES.includes(type)||!contentState)return null;
  const custom=contentState.customRecords?.[type]?.find(row=>row.id===id);
  return custom?structuredClone(custom):getWorldContentRecord(type,id,contentState.packId);
}
export function listCampaignContent(contentState,{type=null,query="",includeUninstantiated=true}={}) {
  if(!contentState)return [];
  const rows=listWorldContentRecords({type,query,packId:contentState.packId});
  const custom=CONTENT_TYPES.filter(key=>!type||key===type).flatMap(key=>(contentState.customRecords?.[key]??[]).map(row=>({...structuredClone(row),type:key,source:"campaign"})));
  const all=[...rows.map(row=>({...row,source:"library"})),...custom];
  if(includeUninstantiated)return all;
  const active=new Set(CONTENT_TYPES.flatMap(key=>(contentState.instances?.[key]??[]).map(row=>row.contentId)));
  return all.filter(row=>active.has(row.id));
}
