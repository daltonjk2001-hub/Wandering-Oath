# Time, Scenes & Refresh Rules v0.1

**Status:** Supporting terminology for consistent solo, cooperative and offline play.

## 1. Time units

| Unit | Meaning | Typical use |
|---|---|---|
| Turn | One participant's structured opportunity in combat | Main Action, Move, Quick Interaction |
| Exchange | One pass through active combat participants | Reaction timing and combat conditions |
| Scene | One continuous situation with an immediate objective and pressure | Scene-limited features, abilities and narrative focus |
| Watch | About four hours of travel/activity | Travel, provisioning and exposure |
| Day | Normal in-world day | Supply use, recovery and faction review |
| Campaign Interval | A meaningful in-world block, usually one day of travel or substantial downtime | Strategic clocks and world simulation |
| Session/Chapter | A narrative chapter with a beginning, objective development and meaningful stopping point | Session-limited effects and chapter milestones |

## 2. Scene boundaries

A Scene begins when a new immediate situation and objective become active. It ends when at least one of the following occurs: the objective is resolved or abandoned; the location/participants/pressure change enough that a new situation begins; the party takes a meaningful break or moves into downtime; or the DM explicitly establishes a new scene for a real narrative transition.

A Scene does **not** end merely because a player changes actions, asks a question, opens a menu, changes a camera/map view, or pauses the application. A continuous fight is one combat scene even if opponents move between rooms, unless the threat and objective genuinely reset.

## 3. Session/Chapter boundaries

A Session is a story chapter, not a device/app session. It normally ends after a major objective resolves and the characters reach a meaningful pause, safe downtime, chapter transition or equivalent milestone. The DM records the chapter boundary in campaign state.

Closing the browser, losing connectivity, reloading the PWA, changing devices or saving the game does not end a Session and does not refresh “once per session” abilities. A chapter boundary cannot be created solely to refresh a powerful ability; it must be a real narrative transition accepted by the campaign state.

## 4. Refresh rules

- **Once per turn:** Refresh at the start of the character's next turn.
- **Once per exchange:** Refresh at the start of the next exchange.
- **Once per scene:** Refresh when a genuine new Scene begins.
- **Once per day:** Refresh after the next in-world day boundary, normally following a long rest or equivalent passage of time.
- **Once per long rest:** Refresh after a safe, completed long rest that meets the ability's stated requirements.
- **Once per Session/Chapter:** Refresh only when the next narrative chapter begins after a recorded chapter boundary.
- **Consumable:** Refresh only when the item/resource is replenished.

Every ability must use one refresh phrase from this list or define a precise custom trigger. The AI DM must log use and refresh events.

## 5. Campaign Interval and faction/world clocks

A Campaign Interval is not a universal fixed number of hours. It is recorded as the time block appropriate to the active activity: usually one Travel Day, a substantial downtime block, a completed multi-day project phase or another stated interval. The DM records the interval start/end and what meaningful world triggers occurred. A faction clock advances only according to its trigger; the interval itself does not automatically add progress.

## 6. Offline and cooperative synchronization

Refresh state, scene state, chapter number, in-world time, Strain, supplies, injury clocks and faction clocks are persistent campaign data. App reload and disconnect do not refresh resources. In cooperative play, the host-authoritative campaign state records the refresh event once so reconnecting players cannot duplicate it.
