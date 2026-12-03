# Stage 34 — AI Director Integration and Testing

**Status:** IMPLEMENTED ON BRANCH — automated Node, regression, build, and Chromium verification passed.
**Branch:** stage-34-ai-director-integration
**Baseline:** Stage 33 merge commit 1642f7f93aaeb7f2ca48671fafa3344e6cd709a3

## 1. Integration objective

Stage 34 adds the first optional AI-backed narrative Director while preserving the existing offline-first application and deterministic rules authority. The provider is not allowed to make mechanical decisions or mutate campaign state. The player explicitly requests narration and explicitly confirms any suggested check.

The integration is an optional OpenAI-compatible chat-completions adapter. It is not connected until server-side environment variables are configured. The application remains playable in local rules mode without credentials.

## 2. What is implemented

### Context contract and prompt
- Builds a compact, bounded context using the currently loaded campaign.
- Supplies current scene/objective/pressure, world time, PC Attributes and Skills, selected injury and strain summaries, present NPC summaries, relationship motives/limits/obligations, faction and clock summaries, and recent journal/event summaries.
- Excludes campaign IDs, the IndexedDB database, provider settings, and the deterministic RNG state.
- Sends the latest declared player action and, when applicable, the authoritative rules-engine check result separately.
- Gives the model a strict narrative-only role: no invented checks, mechanical outcomes, AP awards, item changes, injuries, social/faction changes, time advances, or autonomous turns.
- Requires a bounded JSON response with narration, scene focus, up to three possible approaches, and an optional suggested check.

### Server provider boundary
- Adds GET /api/director/status and POST /api/director/respond.
- Keeps AI_DIRECTOR_API_KEY on the Node server. Model and optional base URL are configured with AI_DIRECTOR_MODEL and AI_DIRECTOR_BASE_URL.
- Uses HTTPS for remote provider endpoints; HTTP is permitted only for loopback development hosts.
- Applies a 45-second provider timeout, response-size limit, same-origin checks, JSON content type, 64 KiB request limit, and per-client request rate limiting.
- Does not store provider credentials in campaign state, browser storage, or source control.
- Validates model JSON and rejects unsupported keys, unlisted traits, invalid difficulty, excessive text, and model-supplied commands.

### Campaign and UI integration
- Saves AI narration through the deterministic campaign command pipeline.
- Rejects an answer if scene, action, or event sequence changed while the model was responding.
- Appends a journal entry and domain event without changing mechanics.
- Presents generated approaches as player-selectable text that fills the existing action form; it does not auto-submit.
- Allows a proposed check to be accepted by a distinct player action. That check uses the same already-declared action and normal mixed-dice resolver, avoiding duplicate player-action entries.
- Keeps the local rules fallback active when no provider is configured.

## 3. Mechanical authority guarantees

The AI provider does not receive the campaign RNG checkpoint or save database. A provider response cannot issue campaign commands. The reducer verifies the scene ID, latest player action ID, exact pre-response event sequence, text limits, choice structure, and check proposal against existing PC Attributes/Skills and supported difficulties.

A suggested check can only be accepted by the player. The normal submitPlayerAction command resolves it and stores its roll. A delayed check can only target the latest unresolved player action in the current scene and may be resolved once. The AI narration command itself does not adjust character mechanics, world time, inventory, supplies, magic, combat, injuries, relationships, faction Standing, leverage, clocks, or AP.

## 4. Verification added

- AI context redaction and bounded field checks.
- System prompt authority and authoritative check-result handoff.
- Valid and malicious/invalid output contract cases.
- Provider configuration secrecy and mock chat-completions request.
- Rejection of unsafe remote HTTP endpoints, missing configuration, and malformed model output.
- HTTP route status, origin rejection, size limits, validated response and rate limiting.
- Campaign reducer integration for narrative-only persistence, stale response rejection, player-confirmed suggested checks, same-action resolution, and duplicate/stale action rejection.
- Browser smoke coverage for local-only status and continued game operation without AI credentials.

### Verified CI results

Two corrected GitHub Actions workflow runs completed successfully on the final Stage 34 implementation commit:

| Verification | Result |
|---|---:|
| Integrated Node test suite | **236/236 passed** |
| Stage 20/21 deterministic ability regression | **64/64 passed** |
| Production build | **Passed** |
| Chromium browser smoke | **76/76 passed** |
| Chromium version | 158.0.8127.107 |
| Uncaught browser runtime errors | **0** |

- [Workflow run A](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47030063454)
- [Workflow run B](https://github.com/daltonjk2001-hub/Wandering-Oath/actions/runs/47030038539)

The 236 integrated Node tests include the new AI Director provider/HTTP and campaign-command coverage. The browser run adds three Stage 34 local-only assertions to the prior 73-assertion suite.


## 5. Configuration and limitations

For local PowerShell testing:

```powershell
$env:AI_DIRECTOR_API_KEY = "your-provider-key"
$env:AI_DIRECTOR_MODEL = "your-model-id"
npm run dev
```

The optional AI_DIRECTOR_BASE_URL is an HTTPS OpenAI-compatible base URL. The default is https://api.openai.com/v1. No key is committed or stored in the browser.

The app may still be hosted without an AI server; in that case it remains in local-only rules mode. Static-only GitHub Pages cannot provide the API routes. The provider integration is mock-tested until a server credential is configured and a real live provider response is deliberately tested. The dev API is not production-hardened for a public multi-user deployment; production use needs server authentication, deployment-level abuse controls, monitoring, and security review.

## 6. Completion boundary

Stage 34 code and automated verification are implemented on the Stage 34 branch and exposed in draft PR #10. The CI uses mock provider responses and tests local-only mode. A live network call to a configured external provider has not been run because no provider key/model credentials were supplied. This PR is intentionally still draft and is not merged to main.