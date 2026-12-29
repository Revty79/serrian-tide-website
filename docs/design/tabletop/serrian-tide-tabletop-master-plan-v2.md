# Serrian Tide — Tabletop Rebuild Master Plan

**Current authority · December 29, 2026** · [§26 owner decisions and Pass 6 continuation](#26-owner-decisions-and-pass-6-continuation) supersedes the overnight stop and the proposals it resolves.

**December 29, 2026 · current schedule** · [§25](#25-delivery-and-continuity) supersedes the original delivery order in [§20.6](#206-current-implementation-passes). Read historical pass numbers by subject. [Progress](../../architecture/tabletop-rebuild/STATUS.md) · [Overnight assignment](../../architecture/tabletop-rebuild/overnight-04-05-06a.md)

**Pass 2 styling rule** · The published website theme controls all interface styling. Follow §24 before implementing any mockup.

**Approved visual guide** · [serrian-tide-tabletop-design-guide.pdf](serrian-tide-tabletop-design-guide.pdf) · See §23 for the eight screens and implementation corrections. Keep both files together.

**Current design update · December 28, 2026**  
**Start with [§20 — G.O.D. Preparation and delivery order](#20-god-preparation-and-delivery-order).** It governs screen design, session entry and the current 16 passes. See §20.8 for shared tools and mapless play, §21 for approved interface decisions, and **§22 for the current decision summary and open rules**. §19 governs free roaming, automation and future self-guided adventures. §§0–18 retain the original mechanics, dependencies and proposals. Earlier phase numbers are historical references. This is a design baseline. Each implementation pass requires its own authorization.

**Design baseline:** 6 November 2026  
**Revision:** v2 — overall execution order, commercial-readiness foundation, Adventure Blueprints, Official Canon/Project Earth, Marketplace handoffs  
**Repository inspected:** `Revty79/serrian-tide-website`, `main` at `881e18bf05e38eaefac50b6f8d54f64e86970578`  
**Status:** Coordinated planning document / future execution roadmap. **Current work remains Worlds and Atlas in the other thread. This edit does not authorize Cody prompts, commits, migrations, deployment, payments, or implementation.**  
**Authority:** Owner decisions 001–050 are binding design inputs. Proposed decisions 051–080 are delegated working defaults, not silently approved mechanics. The new Adventure Blueprint, shared publishing/entitlement, Official Canon distribution and Marketplace architecture are **recommended design proposals**, pending specific owner signoff. The owner has confirmed the intended sequence (finish Worlds/Atlas first; then work through access/monetization foundations and Tabletop). Exact subscriptions, licensing, store/payment policies and unknown game mechanics must not be invented.

## 0. November roadmap — master build order and hard dependencies

**This is the single entry point for sequencing across the website. Read this section before following Tabletop Phase 0–10 below.** The original Tabletop Phase numbering is intentionally retained: the steps before and after it are **platform milestones**, not renumbered replacements. The next Cody prompt is **not** from this document while the Worlds/Atlas workstream is unfinished.

| Order | Milestone / workstream | Home / owner | Deliverable and handoff gate |
|---|---|---|---|
| **W1 — NOW** | **Finish Worlds and website Atlas** | **Worlds / Atlas**, existing development conversation | Finish the existing authorized Worlds/mapmaker roadmap, linked records, map identities, user experience, privacy, remaining acceptance and owner hands-on review. **Do not start Tabletop, Store or billing while W1 is still the priority.** |
| **W2 — after W1 acceptance** | **Project Earth proof World** | **Worlds / Atlas** | Cody genuinely authors modern Earth *through the normal Atlas editing tools and authoring flow*, rather than importing a completed dataset, seeding the DB directly, or bypassing the UI. Preserve **Built by Revty79**, linked to that real account. Owner accepts the work. Its eventual Administrator Canon designation/protected distribution depends on F2, below. Earth is a separate milestone, not a Tabletop rewrite. |
| **P0 — plan, no feature build** | **Monetization/product-policy conversation** | **Separate commercial planning conversation** | Agree an initial free/paid capability matrix, creator ownership, sharing and derivation, provisional product types, required entitlements, G.O.D. onboarding, license/revision consequences, and publication rules. Prices, packages, taxes, processor and billing details may be refined later, but **the minimum access contract must be clear before F1**. |
| **F1 — platform prerequisite** | **Shared Access, Ownership, Publishing and Entitlement Foundation** | **Website-wide services**, not inside Tabletop or Store | A reusable, server-authoritative model for users/creators, resource identity, ownership, publication/release pins, visibility, grants/entitlements, policy checks, audit, and test grants. **No live payment processing.** Existing roles and private data stay protected. |
| **F2 — platform prerequisite** | **Official Canon and shared World-use permissions** | **Worlds + publishing foundation** | Explicit Administrator designation and protected source/release identities; eligible G.O.D.s may hold **use-only** grants to approved World/map references without owning or editing originals. Independent World variations require separate permitted fork rights. Cross-owner Campaign-to-World permission works without weakening private World authorization; **full gameplay-safe Atlas map publication/rendering arrives in T3**. Include Earth once accepted. |
| **T0–T2** | **Tabletop audit, Pathways routes and modernized G.O.D. Preparation** | **Tabletop** | Original rules/services audited; universal Tabletop card → Play or G.O.D. → Prepare/Run; Prep parity and reusable **private Adventure Blueprint drafts** using normal Prep tools, not a separate story app. |
| **T3–T5** | **Read-only Atlas bridge, tactical map and Initiative** | **Tabletop consuming Worlds published versions** | Real pinned map geometry/permissions; shared G.O.D./Player map, exact tactical grid/movement, original continuous Initiative engine with approved amendments and interruption safety. |
| **T6–T9** | **G.O.D. Active, Player play, secrecy, interactive hazards** | **Tabletop** | Actual playable free-play/combat experience; context-aware G.O.D. automation; combat play-by-play; fog, perception and private knowledge; traps, linked levels and spatial effects. |
| **T10 + B1–B2** | **End-to-end Tabletop and Blueprint publication/instantiation acceptance** | **Tabletop + shared publishing** | Validated Blueprint release, private variations, dependency/reference remapping and **independent Campaigns** with no copied active Player state. Multiple groups can play one release. Owner accepts all three Tabletop workspaces. |
| **M1 — after working content/runtime** | **Marketplace discovery and free acquisition** | **New Marketplace Pathways destination** | Searchable listing for released Adventures/Series, Worlds/maps, Races and other supported packs; real license/entitlement checks, free acquisition and installed-library views. Start with stable **product holders/manifests**, not speculative special-case stores. |
| **M2 — later, pre-paid launch** | **Marketplace transactions, subscriptions and account billing** | **Commercial/billing services + Marketplace UI** | Payment provider integration, durable order/entitlement lifecycle, subscription gates, receipts, cancellation, refunds/revocations/chargebacks, support, taxes and seller policy as decided separately. Sandbox-tested; no real-money launch without signoff. |
| **L — release gate** | **Production-readiness and public launch** | **Entire website / existing deployment plan** | Security, migration/backup/restore, performance, complete buyer→use→play journey, support and compliance tested; owner explicitly authorizes deployment and charging. Existing free development hosting/tunnel stays separate from paid public launch decisions. |

**Simple takeaway:** **Finish Worlds/Atlas → Project Earth proof (Worlds) → decide minimum monetization policy → foundation and shared Canon-use rights → Tabletop Prep/Active/Player + Blueprints → Marketplace free catalog → payments/subscriptions → production launch.** Earth’s later Canon publication can proceed after F2; its creation must not be mistaken for permission to copy it into other accounts. Limited, approved overlap between workstreams is possible **only after** the prerequisite and validation gates are satisfied; it must not distract from W1 or introduce a second unreviewed implementation stream.

**Phase naming:** `W` Worlds, `P` policy, `F` shared foundation, `T` original Tabletop **Phase 0–10**, `B` Blueprint-specific release checks, `M` Marketplace, `L` launch. Within any phase, use **one bounded Cody prompt at a time**, have Ember independently inspect the push, and obtain owner acceptance before advancing. **No bulk prompts or implementation from this design document alone.**

**Important dependency interpretation:** F1 creates abstract capabilities and publication *contracts* before Tabletop. F2 grants rights to approved World/map **identities/releases**, but does **not** claim the tactical, player-safe map-publishing implementation already exists; T3 produces the actual geometry and safe map projections. T2 can author/draft Blueprints before T3 map consumption is complete, but public Blueprint releases that require maps cannot pass B1 until T3 is complete. Canon Earth authoring W2 can be finished before a public use grant exists, while its protected Canon sharing waits for F2. The Marketplace is a distribution surface; neither creating nor running original adventures depends on checkout.

---

## 1. Product intent

Build a real **visual, playable, rules-aware Tabletop** that reduces G.O.D. administrative work while retaining the G.O.D.'s narrative and tactical authority. Preserve the mature original Tabletop's operations/data; modernize its workflows rather than replacing its game systems. Keep **one** authoritative Campaign/Session/Scene/Encounter/Initiative and one authoritative state for each Character and Item. Three user experiences consume those same services: **G.O.D. Preparation**, **G.O.D. Active**, and **Player Tabletop**.

- **Outside combat:** exploration, shopping, social encounters, ordinary roleplay, and skill use are free-play. Checks/actions do not automatically consume Initiative.
- **In active combat:** the established continuous, descending Initiative timeline is authoritative, with real movement and other defined action costs, interrupts, defenses, reactions, and unfinished actions. It is *not* a conventional turn-order game.
- **G.O.D. controls meaningful decisions:** starts/finishes Sessions and Scenes, starts Combat Encounters, prepares participants, directs narrative, chooses manual/automatic controls, and resolves genuine ambiguities. The engine automates safe arithmetic and bookkeeping.
- **Map is real gameplay data:** accurate grid and physical scale, dynamic positions, collisions, barriers, conditions, vision, movement and trigger geometry; not decorative images with fictional distances.
- **Worlds remains the mapmaker:** only an explicitly published, approved, player-safe, version-pinned, read-only Atlas representation enters Tabletop. Tabletop owns tokens and temporary/live overlays and cannot silently change Atlas sources.
- **Rolls and outcomes are auditable:** one chronological play-by-play with source evidence, actual roll, modifiers, successes, defenses, location, armor/soak/damage calculation, state deltas, and who/what applied any change.

## 2. New Pathways entry and routing

**Every authenticated account sees a Tabletop card on the `/access` (“Choose Your Path” / Pathways) screen, regardless of its other destination cards.** This adds to—not replaces—Heavens, Realms, Worlds, and Crossroads.

```text
Pathways / Choose Your Path (/access)
  └─ TABLETOP (/tabletop)
        ├─ I'm Here to Play (/tabletop/play)
        │    └─ Campaign + owned Character selection → Player Tabletop
        └─ I'm Here as G.O.D. (/tabletop/god)
             ├─ Prepare (/tabletop/god/prepare)
             │    └─ Campaign → Session → Scenes → map & encounter preparation
             └─ Run Active (/tabletop/god/live)
                  └─ Active Campaign/Session → live tabletop
```

The Tabletop chooser is **not a Store**; users enter it to create or play, not to buy content. A separate **Marketplace** card is proposed for Pathways when milestone M1 is ready; do not add an empty paid-flow card before its own review. The two-role choice is a **purpose selection**, not a way to bypass permissions. Every authenticated user can see/select either card; the server checks eligibility before exposing G.O.D.-private Campaign information or allowing mutations. Users with both roles may switch without signing out. A Player who wishes to become a Campaign G.O.D. needs a clear account/creation or eligibility path consistent with Serrian Tide's role policy; selecting the G.O.D. card never silently promotes a Player to administrator or grants access to another Campaign. The exact self-service G.O.D. onboarding policy is an owner product-policy signoff item.

The repository already contains `src/app/tabletop/source-use-actions.ts` but no new hub route; mount the new pages around that existing module. Existing deep links `/heavens/tabletop?...` and `/realms/tabletop?...` must continue working during rollout. After feature parity, redirect or adapt old destinations while preserving Campaign, Character, Session, Scene and Encounter selections. Update `src/features/navigation/access-directory.ts`, authenticated navigation/breadcrumbs, contextual return links, mobile paths, and role tests. Do not leave two independent runtime implementations behind the new routes.

## 3. Three experiences — concrete screens

### A. G.O.D. Preparation (improved original Tabletop)

**Layout:** Campaign/Session selector across the top; manageable left library of Sessions/Scenes/Encounters/maps; spacious middle preparation workspace and context-sensitive inspector on the right. No crowding the map with permanent giant forms. Major workspaces stay searchable, collapsible, and accessible.

**Keep and improve original tools:** Campaign context, Session number/title/planned date/notes, Session roster and notes, Scene library, location placement, Town/Shop/Place/NPC record links and reveal controls, Encounters (combat/social/exploration/chase/hazard/other), Creature Catalog picker and counts, NPC associations, shop visits/commerce policies, Called Checks, roll tray/ledger, source-use requests, session closeout and G.O.D. awards. Retain exact persistent identities, approval rules, historical Sessions and existing migrations. Restore the value of old Heavens Tabletop without reintroducing retired Heavens Town/Shop *authoring*; those definitions belong to Worlds.

**New preparation workflow:** select Campaign/World context → create or open Session → choose linked location/map/era and pin a published safe map version → prepare Scene(s) and participating people → choose actual creature templates and quantities → position tokens, entrances, hidden states, hazards, terrain overlays, light, fog and optional behavior instructions → review validation checklist → explicitly activate Scene/Encounter later. Map-less dialogue or shopping Scenes are fully supported. A Scene may be prepped without activation. Location associations make NPCs **available as suggestions**, never forcibly present or simulated by an invented day/night schedule.

**Reusable aids:** scene templates, encounter templates, reusable creature groups, named map overlays, behavior instructions, trap recipes with fully defined mechanics and clearly indicated manual fields. Preview differences before applying. Reuse Campaign records, don't clone Character or creature persistent state. Preserve prepare-in-advance benefits without imposing extra steps during live play.

**Proposed native Adventure Blueprints:** use the *same* G.O.D. Preparation controls to draft an adventure containing premise, optional chapters/scenes, objective/branch notes, linked World locations and immutable approved maps, NPC/Creature/Encounter starting definitions, clues/secrets, rewards and G.O.D.-only notes. A Blueprint is **reusable prepared content**, not a running Campaign, a copy of real Players' Characters, or a second authoring application. The normal blank-Campaign path remains unrestricted. See §§14–17 for publication, Canon, variations, license checks and independent activation; do not introduce Blueprint publishing as a hidden side effect of Session save.

### B. G.O.D. Active Tabletop (live command center)

**Layout:** map occupies the center when a map is relevant; compact status strip at the top; hideable Scene/party/initiative navigation at left; contextual selected-token/scene/rules inspector at right; bottom expandable chronological play-by-play and action queue. Zoom/pan applies only to map canvas, never scrolls the whole page. For social/shop/no-map Scenes, the center becomes the active scene/conversation/shop experience rather than a meaningless blank grid.

**Top live controls:** Active Session and current Scene, split-party Scene switcher, G.O.D. Pause, Initiative Automatic Flow, separate Automatic/Manual **Round Transition** toggle, targeting Automatic/Manual, NPC/Creature manual/behavior mode per unit or group, forced movement automatic/manual, and any other contextual switches. Avoid a wall of toggles by exposing advanced options in one compact drawer and saving the chosen settings by appropriate scope. Session/Scene/Combat start/complete remain explicit G.O.D. actions. One G.O.D. action starts prepared Combat and initializes Initiative atomically after validation.

**Current-action focus:** actor, target, timing, pending response, why a decision is required, and the smallest meaningful possible actions. G.O.D. should be able to assume temporary delegated control of an absent Player Character; take actions with the same rules and complete audit attribution; hand control back cleanly on return. Do not lose the Player's Character ownership. A G.O.D. emergency override or correction must be deliberate, explained, and visible in history at the correct secrecy level.

**Live tools retained:** direct NPC/creature management; Character/health/injury/mana/effect views; inventory, equipment, ammunition, spells, abilities, roll tray and Called Checks; shop visits, commerce and requests; map overlays and notes; no-roll narrative actions; encounter participant arrivals/withdrawals; XP/award closeout. Put details in a selected-entity drawer rather than forcing navigation away from the Tabletop.

### C. Player Tabletop (true play experience)

**Entry:** choose owned playable Campaign Character, then enter their active Session or see a friendly waiting/character-state view. No fake empty battle if the G.O.D. is running dialogue, shopping or downtime.

**Layout:** central shared map or contextual Scene, visible allied token(s) and permitted enemies, obvious actionable choices, concise current Character state (Health, Mana, conditions, Initiative in combat), and retractable drawers for Character Sheet, skills, spells, special/derived abilities, items/equipment, ammunition, shops, rolls, requests, journal/history, and chat. A player's available actions are limited to what they can legitimately do, with reasons when disabled. Inline onboarding: choose token → choose destination/action → preview legality/Initiative → commit. No need to understand the old operations dashboard.

**Free-play:** explore locations, interact, talk, search, use authorized equipment/spells, shop, make requested or voluntary checks, read discovered information. No Initiative meter outside combat. NPC conversation text/decisions remain G.O.D.-controlled unless the G.O.D. deliberately authors scripted content.

**Combat:** own-token path selection on mandatory square grid, action/range previews, attacks, defensive responses, Hold/Pass, movement, posture, prepared sources, and participation without page changes. Only legitimate rights and knowledge are shown. Opt-in standing auto-actions and G.O.D. timeout/takeover behavior supported. The player's play-by-play shows only permissible narrative and mechanical detail, never private enemy data, secret difficulty or concealed map metadata.

**Reconnection:** return to exact Campaign/Character/Scene and outstanding decisions; stale requests revalidate, no double-commit. Mobile touch, keyboard, accessible focus and high-contrast status must be real product requirements.

## 4. Consolidated owner-approved decision register 001–050

This register preserves earlier answers and their corrections; it is the backbone for later QA.

| # | Recorded requirement |
|---|---|
| 001 | G.O.D. explicitly starts Session. |
| 002 | G.O.D. explicitly finalizes Session after blockers and awards review; persistent Character state remains. |
| 003 | Player roster remains original model; use Worlds location links to suggest relevant NPCs. |
| 004 | Only NPCs actually participating/present are active in Scene; all worldwide NPCs are not loaded. |
| 005 | Normally visible NPCs auto-reveal; hidden identities, secrets and disguises obey G.O.D. control and server privacy. |
| 006 | No complex automated NPC residence/work schedule simulation; G.O.D. determines presence. |
| 007 | Location selection prepares but does not auto-activate Scene; several Scenes can be active for split parties; one Character cannot occupy two active Scenes. |
| 008 | Empty Scene suggests completion; G.O.D. confirms. |
| 009 | Encounters may be auto-prepared; one-click G.O.D. activation; actual creature types/numbers chosen by G.O.D.; detailed prep/live UX review required. |
| 010 | Participation flexible, including retreat, reentry, conditional NPCs, and history; flagged for mechanical integration audit. |
| 011 | One G.O.D. combat-start action automatically validates and initializes calculated Initiative; no Initiative roll. |
| 012 | Automatically progress continuous Initiative between meaningful events; stop for choices, responses, and *genuinely* required rulings; G.O.D. Pause. |
| 013 | G.O.D. toggles automatic or manual Round transitions independently of within-Round progression. |
| 014 | Player standing auto-actions and optional wait/timeout; temporary G.O.D. delegated control until Player resumes. |
| 015 | NPC/Creature automated or manual actions independently configurable; map data prerequisite. |
| 016 | G.O.D. can configure automatic versus G.O.D.-approved targeting validation. |
| 017 | Legal player-selected movement executes automatically with accurate distance, Initiative, and intervening action opportunities. |
| 018 | Clear map/rules-supported escapes auto-confirm; ambiguity goes to G.O.D. |
| 019 | Fleeing or hiding while active retains timeline membership. Unlimited signed carry. No inactivity cap. Actual departure and paralysis have distinct rules under §26. |
| 020 | Reinforcement groups: preauthorized trigger or manual G.O.D. activation. |
| 021 | Late arrival eligible now or next Round per G.O.D.; must physically approach and pay movement Initiative, never teleport or retroact. |
| 022 | All tactical Encounter maps use square-grid snapping, not freeform movement. |
| 023 | Map-specific accurate physical scale, prefer 3 ft × 3 ft squares; G.O.D. override and audited correction. |
| 024 | Geometrically accurate diagonal physical distance. |
| 025 | Initial nearest-rounded per-step choice superseded by 026; do not implement nearest rounding. |
| 026 | **Final**: round each grid step's calculated movement Initiative cost **up** to a whole unit (minimum one for a positive step); retain exact physical distance. |
| 027 | Permanent terrain/obstacles authored in Atlas; temporary/override Tabletop overlays allowed in Prep and live play, including cave-ins; never change Atlas source. |
| 028 | Interrupted Player movement stops for new choice; automated NPCs may reroute under approved behavior. |
| 029 | Enforce size-aware token footprints/occupied squares, with G.O.D. override. |
| 030 | All occupied squares, even allies, block passage by default; G.O.D. may authorize exceptions. |
| 031 | Strict diagonal corner clearance with G.O.D. override; displacement can change occupied squares and routes. |
| 032 | Automatic/manual forced-movement resolution per Encounter; correctly defined displacement rules apply, no invented Initiative cost for victim. |
| 033 | Defined prone/grappled/incapacitated/other conditions automatically affect legal actions, movement and positions; G.O.D. rules ambiguity. |
| 034 | Contextual Stand+Move/Crawl/remain prone, with real cost and timing; not free standing. |
| 035 | Automatically resolve confined-space suitability when sizes, dimensions and rules are defined; G.O.D. handles unknowns. |
| 036 | Defined grapple/carry/drag linked movement automated; checks, resistance, occupied spaces and costs honored. |
| 037 | Choose opposed Grappling or Strength against the matching ability. Use the modified initiation cost even on failure. See §26. |
| 038 | Automatic/manual fog of war per map, live overrides and secrets. |
| 039 | Automatic/manual lighting and individual vision per map, live overrides. |
| 040 | Individual/shared-party vision per map/Scene; action LOS always personal to acting Character. |
| 041 | Explored geography remains dimmed; current hidden units/changes not revealed; exploration memory persists. |
| 042 | Optional G.O.D.-configured last-known enemy position markers; do not track true hidden position. |
| 043 | Per-map/Scene automatic/manual sound detection; preference for rules-aware mechanics and overrides. |
| 044 | Rule-based passive detection, player active searching, and **G.O.D.-assigned Called Checks** retained. |
| 045 | Free-play exploration/social/shop without Initiative; only combat action timing invokes Initiative, according to actual rules. |
| 046 | G.O.D.-chosen secret/visible per check; passive hidden-information checks secret by default. |
| 047 | Rechecks when rule allows or material circumstances/method/tools/info change; G.O.D. reroll authority; never leak secret on rejection. |
| 048 | Automatic or manual triggering per prepared trap/hazard, configurable in prep or live. |
| 049 | Player chooses disarm/bypass/reset; engine applies fully defined tools/skills/costs/outcomes; G.O.D. handles ambiguity. |
| 050 | Configurable rules-aware persistent hazards (fire, gas, flooding, collapsing terrain) and live overrides; physical/timing effects logged. |

## 5. Remaining design questions answered by delegation — proposed defaults 051–080

These are recommended answers rather than claims that the current program implements them. They preserve the owner's patterns and require no additional Q&A unless the owner objects or specific canonical mechanics are missing.

| # | Topic | Proposed default |
|---|---|---|
| 051 | Trap lifecycle | Armed, discovered, triggered, bypassed, disarmed, reset, destroyed and rearmed are separate durable states. A single-use trap never self-resets without an authored rule or G.O.D. act. |
| 052 | Ongoing hazard clocks | Defined durations/ticks fire at actual combat Step/Round boundaries; free-play advances through deliberate G.O.D. scene/time decisions, not browser time. |
| 053 | Hazard spread and movement | Use authored geometry/propagation and condition rules. Unknown spread rate, damage, immunity or extinguishing method requires G.O.D. ruling. |
| 054 | Doors, gates, windows, levers | Atlas provides authored geometry/links; Tabletop stores live open/closed/locked/broken/blocked states, and checks spatial/skill rules. |
| 055 | Multi-floor and cross-map transitions | Use actual connected entrances/stairs/ladders/portals/decks; preserve Character identity and map-location continuity; no invented exit or teleports. |
| 056 | Map-less Scenes | Conversation, visits, social challenges, shopping and downtime can be run without tactical grids; show a narrative/context view instead. |
| 057 | NPC location context | Worlds association suggests local NPCs, Shop staff and places; G.O.D. decides actual active presence; no time-of-day simulation. |
| 058 | NPC dialog and roleplay | G.O.D. owns narrative and roleplay choices; scripts and content may be prepared but no uncontrolled story-generation or invented character motives. |
| 059 | NPC tactical behavior | Per NPC/group approved behaviors with fallback to a meaningful G.O.D. prompt; no invented target knowledge or navigation through unknown obstacles. |
| 060 | Player/party position | Server-authoritative exact grid cell(s), footprint, posture, floor, path progress and known visibility; no client-only position authority. |
| 061 | Map update after publication | Existing Encounter pins immutable map version. A newer Atlas version is an explicit G.O.D. update with diff preview, position/overlay compatibility check and history; never hot-swap silently. |
| 062 | Wall/cover/LOS/range | Calculate from authoritative geometry where known; configurable targeting mode (016) and explainable G.O.D. exceptions; no guessed elevation or cover. |
| 063 | Hidden map data | Server filters secret objects, private notes, hidden tokens, unrevealed trap geometry and unpublished maps; browser never receives whole private master bundle. |
| 064 | Player actions | One contextual action UI makes legal choices obvious; one declaration/commit to original engine, no second initiative or duplicate inventory system. |
| 065 | Reactions, interrupts | Always honor valid response windows and held interventions before continuing; no automatic flow can skip meaningful consent or a live reaction. |
| 066 | Combat rolls | Use immutable existing percentile roll snapshots, approved methods, corrections/rerolls and recorded attribution; never fabricate roll totals. |
| 067 | Damage and armor | Apply fully defined body location, successes, defense, armor/Soak, injury, health and special effects through original authoritative services; only truly missing mechanics prompt G.O.D. |
| 068 | Magic and AoE | Use actual authored spells, items, abilities, range templates, area geometry, mana/charges and Initiative. Unknown mechanics or area membership call G.O.D., not the UI for routine computations. |
| 069 | Ammo, weapons, equipment | Existing weapon, firearm, ammunition, draw/reload, equipment and ownership services remain the source of truth; action choices surface from present state. |
| 070 | Visibility and discovery | Decisions 038–047 apply to both tactical and exploration maps; server-filtered, versioned knowledge, not inferred awareness from browsing a route. |
| 071 | Group movement | Offer an optional grouped path preview, but each Character pays their own legal costs; participants cannot duplicate positions or silently share Initiative. |
| 072 | Shopping | Reuse Shop visit, stock, currency, price, approval/instant commerce and receipts; shopping does not become a separate micro-app or consume Initiative outside combat. |
| 073 | Loot and rewards | Items/coins are not silently added. Pickups can use defined ownership rules; G.O.D. reviews meaningful XP, Fame, story rewards and Session closeout. |
| 074 | Character reference | Preserve complete Sheet/skill/spell/equipment/ability data via compact drawers; never simplify by deleting data. |
| 075 | Split parties | Separate simultaneously active Scenes allowed; per Character one active Scene; visibility, shop, maps, requests and timeline all scoped correctly. |
| 076 | Communication | Reuse Crossroads/chat if appropriate, plus private G.O.D. notices and in-scene pings; do not build another unrelated message store. |
| 077 | Audit and corrections | Every mutation has who/why/time/revision, source event and controlled correction. No silent history rewrites or fake automatic approvals. |
| 078 | Failures/reconnection | Durable server state, idempotency keys, stale-state checks and reconnect to open choices; no double-spend, duplicate roll/attack or lost effect. |
| 079 | Interface/accessibility | Fast CPU-friendly 2D canvas; keyboard, touch, screen-reader labels, adjustable panels, no whole-page scrolling on map zoom and no mandatory heavy GPU. |
| 080 | Rollout and acceptance | One focused approved implementation pass at a time, inspect pushed code/migrations/CI and perform real owner usability tests; no final cutover until old features and history are preserved. |

## 6. Architecture and data ownership

**Continue using existing runtime owners**, never copy them into a new `tabletop_v2` game engine:

| Domain | Authoritative source | New work |
|---|---|---|
| Login/roles/navigation | Existing Better Auth and roles, `access-directory` | Universal Pathways Tabletop card, route chooser, role/campaign guard, breadcrumbs |
| Product access and entitlements | **New F1 shared platform service**, reusing current identities/roles and existing catalog visibility patterns | Single server-authoritative permission API for future free/paid/subscription grants; no client-side paywall as security |
| Canon World and releases | **Worlds source ownership + F2 publication/use grants** | Admin designation, immutable published World/map release, rights to use without ownership, and deliberate variation/fork permissions |
| Campaign and Characters | Existing Campaign/Character services and active-state roots | Consistent selectors and contextual projections; no Character state snapshots pretending to be authoritative |
| Sessions/Scenes/Encounters | `src/features/tabletop-operations/*`, existing schemas | Improved preparation and live screens; original lifecycle gates |
| Initiative/action/reactions | `initiative-runtime.ts`, declaration/reaction/effect services | Rules-contract update for 019/026; one-action combat start; safe automatic scheduler |
| World geography/Maps | Worlds Atlas services, stable IDs, accepted map/timeline versions | Read-only **publish/consume contract** with safe map snapshot, resolved scale and geometry, permissions |
| Tabletop map state | **New** Campaign/Session/Scene/Map gameplay tables | Token position, grid scale/pins, obstacle/light/fog/trap/knowledge overlays, encounter coordinates and revision history |
| Adventure Blueprints / Series | **New** F1/T2/B1 reusable authored-preparation records; separate immutable releases and Campaign source-pin records | Author/draft in existing Prep; validated publish, creator attribution, optional chapters, variations and transactional independent instantiate; **no cloned live game state** |
| Marketplace | **New** M1/M2 commercial app over shared F1 product/grant contracts | Catalog/listing, free/paid acquisition, subscription account views, receipts and policy; **not** gameplay shop commerce |
| Inventory/Shop | Existing Item/equipment/money/shop-visit/shop-commerce | Contextual UI; exact transaction reuse |
| Rolls and checks | Roll ledger and Called Checks | Auto/manual classification, privacy, contextual UI, evidence linkage |
| History/play-by-play | Existing events, roll/mechanical snapshots, applied effects | Correlated chronological read model and redaction, not duplicate calculation |

### Read-only Atlas contract (hard prerequisite)

Create an explicit **Publish to Tabletop** (or approve version) operation in the Worlds-authorized flow only when Atlas itself is ready for that contract. **F2 must authorize published Canon World use across creator ownership boundaries without transferring edit rights; the pre-existing same-owner `world_campaign_context` association cannot serve as cross-owner permission by itself.** The publisher freezes a **source identity/version and permission-checked player-safe representation**, with its World, map, timeline/year, floor/level, physical scale, artwork/asset version refs, stable entrances and geometry. Publishing is not changing the master authoring map.

Prepare/Live G.O.D. can choose among **authorized published snapshots** for the Campaign's explicitly associated Worlds. The chosen Tabletop map is pinned to exact source versions. The Tabletop may create **gameplay overlays**: actor tokens, doors states, light/vision, fog, traps, rubble, environmental effects and notes. No mutation endpoint writes from Tabletop into Atlas authoring tables. Historical views must not borrow current-period geometry where dated appearance is unknown. If a Town/Shop/Place belongs to several maps or towns, preserve stable identities and explicit source links, not names as lookup keys.

The consumer needs real, documented **units and geometry**, not just pixel artwork or a decorative grid label. Normalize measurements to a canonical physical unit for gameplay; map zoom, tile resolution, and device pixel ratio are never mechanical distances. The proposed default tactical grid is square **3 ft** cells with G.O.D. calibration override. Unknown or uncalibrated scales block automatic spatial mechanics and produce a precise preparation issue, not made-up numbers.

**Critical:** the published safe object and server projections must *never* include unrevealed secret rooms/objects or G.O.D. notes in Player response JSON, HTML, initial payload or client cache. A hidden collision must be adjudicated server-side without leaking the object or exact nature through an error message. Private artwork must be served through authorized, bounded endpoints—no public upload path.

### Session and gameplay state

- Session is explicitly started/finalized by G.O.D.; closed Sessions are historical; no clearing persistent health/inventory/spell/effect state.
- Location selection prepares Scene/maps/local suggestions. G.O.D. activates Scene; multiple Scenes/Encounters per Session can be concurrently active with one active Scene per Character. One active Encounter per Scene.
- Combat starts in one G.O.D. operation that validates combatants/movement/capacity, activates Encounter and initializes Initiative atomically. No auto creature spawning; G.O.D. preselects templates/quantities and can configure reinforcement triggers.
- Initiative automatically progresses between meaningful events, never bypassing a player choice, reaction, unresolved rule, pending effect or legitimate stop. G.O.D. Pause, automatic/manual Round boundary, and per-NPC auto/manual behavior remain distinct.
- During active combat, a fleeing or hiding combatant **stays on the timeline**; separate physical proximity/engagement and actor eligibility from enrollment. Retreat/reentry and reinforcement movements consume ordinary movement Initiative and cannot rewind time or grant a fresh tactical bonus.
- **019 settled.** Keep unlimited accumulation, including Hold and defense. Bank signed debt and outstanding work. Apply the suspension and absence rules in §26.
- **026 special rule (explicit final choice):** per traversed square, compute actual geometric step distance and effective movement rate; round the cost **up** to whole Initiative for that step. Straight/diagonal exact distance is retained separately. This differs from current continuous distance/speed computation and must be implemented consistently across all movement paths and injury modifiers. Combat action opportunities can interrupt between reached grid positions and at defined action timing. No free movement or per-path exploit.

## 7. Required G.O.D.-rulings audit — a first-class workstream

Before turning on broad automation, enumerate every *current* “needs-god-ruling,” “approval required,” “manual” and incomplete-source path from service code and schema—not merely UI buttons. Use these categories for each branch:

| Class | Handling | Example |
|---|---|---|
| **A — Deterministic** | Engine resolves automatically, no G.O.D. click | Known distance/range band, validated hit location, authored armor protection, numeric soak, sourced Initiative costs |
| **B — Player decision** | Only the controlling Player (or valid delegate) chooses; engine calculates | Target, path, spell/weapon, defense, Hold/Pass, search, grapple escape |
| **C — True G.O.D. ruling** | Stop with precise fact(s), options and explanatory reason; audit it | Authored source missing mechanic, unclear cover/height, narrative consequence, absent resistance rule, secret adjudication |
| **D — G.O.D. policy switch** | Configurable automatic/manual scoped to Encounter/Scene/map/trap; never infer from a previous toggle | Target confirmation, forced movement, fog, sound, NPC behavior, environmental triggers, Round transitions |
| **E — Prepared missing data** | Preparation checklist highlights and repairs it before live play | Invalid movement mode, uncalibrated map, missing ability data, creature stats, trap effect details |

The audit must cover attack range and beyond-long, called shot penalty/location, Creature Attack governance, defense and opposing interventions, AoE membership, spell/item/derived/special ability effects, armor/soak and location-specific damage, magic/health/conditions, Initiative/debt, movement/terrain/LOS, perception/stealth, shop requests and awards. Existing manual results that are *truly* interpretive remain manual; do not manufacture mechanics.

Use source code evidence to identify which existing warnings are unnecessary. Example: the current ranged attack UI requests entered distance/G.O.D. approval because authoritative positions are missing. With calibrated positions and line-of-sight geometry, routine distance validation can become automatic under Decision 016. Conversely, a spell whose governing effect has only prose remains a genuine ruling, even if the map is precise.

**G.O.D. inbox rule:** display **why** a decision is required, what data is known, what action will be blocked, and whether the G.O.D. may approve, modify, defer, or reject. Don't call a mechanical read-only review “mandatory approval” when it is not necessary. Any automatic calculation must be attributable to the correct server-side rules/evidence.

## 8. Combat play-by-play (permanent event read model)

Build a server-derived, chronological, filterable Encounter log. Each logical event has sequence, Round/Step/Initiative (or “free play” context), actor, targets, action, map/path/location, authority, roll/reaction/effect record IDs, before/after state, and public/private narrative. Events have statuses such as **declared**, **pending**, **interrupted**, **resolved**, **applied**, **corrected**; never claim unapproved damage was dealt.

**Readable line:** “Wolf attacks Warrior; no response declared; strikes left arm; 3 successes; 6 damage applied.”  
**Expandable details:** exact roll method and raw value, roll target and governing skill/attribute, all modifiers, success arithmetic, hit-location source, eligible defenses or their declined status, original damage, rider effects, armor/Soak by relevant location, final body-location damage, Health/Injury changes, Initiative spent and current balance, source authoring snapshot/rule, map/obstruction/cover evidence, any G.O.D. override and reason. All figures **must be actual stored outcomes** rather than hardcoded sample numbers.

Player visibility is per Character/party and actual knowledge; private G.O.D. reasons, hidden NPC metadata, unrevealed traps and secret rolls stay server-side. Public logs may describe “a concealed attack” without secretly resolving identity. The full G.O.D. log supports drill-down, replay/read-only review, correction chains, filters/search and later reporting/export. Integrate with existing immutable roll/mechanical/event records rather than reimplementing arithmetic.

## 9. Build sequence and acceptance gates

**No single giant Cody prompt.** Each Phase is an owner-approved bounded pass, followed by independent review of exact pushed code, schema/migrations, tests and usability before the next pass. Keep the website functional while building; isolate new feature routes behind appropriate access/feature boundaries. Printing/export should not take priority over a complete playable mapmaker/consumer.

### Phase 0 — Source/requirements reconciliation (NO feature implementation)

**Prerequisites:** owner accepts W1; the minimum product/access matrix P0 and shared F1/F2 service contracts have been agreed and implemented to the extent required by this phase. Do not conflate F1/F2 work with Tabletop engine changes. W2 Project Earth can be undertaken by the Worlds workstream before T0, with Canon sharing after F2. The Phase 0 audit also records Blueprint/Series/Marketplace interfaces from §§14–18 and maps the existing Prep versus live Session storage boundary.

Inventory existing Tabletop routes/services/schema/automation/ruling branches and available Worlds Atlas geometry/map versions. Reconcile 001–050 and proposed 051–080 against the canonical rules. Identify exactly what map data or mechanical rule is missing. Produce one ownership/permission/dataflow diagram and a complete coverage matrix. Owner accepts specification before Phase 1.

**Gate:** no original feature omitted; no ungrounded rules; 019 and 026 conflicts, G.O.D. role onboarding, security and current Atlas publishing gaps explicitly documented.

### Phase 1 — Pathways and three-workspace shell

**Prerequisite:** F1 roles/entitlement interfaces exist and preserve today's actual Campaign permission checks. Do not sell a Tabletop subscription or claim premium gating without the separate policy decision.

Add universal Tabletop card, Play/G.O.D. chooser, G.O.D. Prepare/Run chooser, Campaign/Character selection and appropriate empty states. Implement correct navigation/backlinks, responsive workspace skeletons and reliable role/ownership gates. Preserve legacy deep links during migration.

**Gate:** all role permutations; selecting card never grants Campaign ownership; player can reach owned Character, God can see only owned Campaign controls; mobile navigation and redirects work.

### Phase 2 — Preserve/modernize G.O.D. Preparation

**Also establish Blueprint authoring as an incremental capability inside Prep, not a separate creator route.** The same Scene, Encounter, map-link, NPC, reward and secret-note editors can target either a live Campaign's *planned* context or a private reusable Blueprint draft, using explicit mode/context and save semantics. Begin with draft identity, ownership, chapter/scene relationships, selection of prepared content and reference/dependency manifests. Publish/copy only after the requisite F1/F2 and T3 contracts exist; don't serialize a live Session ledger to create a Blueprint.

Mount and reorgan original Session, roster, Scene, location, Encounter, Creature picker, Called Checks, rolls, shop/commerce, source requests and closeout inside the new Preparation experience. Keep genuine identities and old service authority, improve contextual teaching and preparation validation. Avoid changing live combat mechanics prematurely.

**Gate:** original no-map Session/Scene/Encounter/Shop/Called Check journey works without regression; all Session historical data intact; separate G.O.D. start activation remains. Blueprint private draft can be created/edited from the *same Prep interface* with correct ownership and secret-notes separation. **No public release or paid dependency implied by this gate.**

### Phase 3 — Worlds read-only publish/consume bridge (hard map prerequisite)

**Prerequisite:** F2 World-use and per-release authorization. Publishing is owned by Worlds; approved versions can be referenced by a non-owner Campaign under an explicit use license without transferring World ownership or giving Tabletop write access. This is the stable map dependency for Blueprint releases.

Design and implement authoritative version-pinned publish/approve contract, Campaign-World authorization and timeline selection, player-safe map projections, stable floor/level links and physical calibration. Include same-World Town/Shop/NPC/location ties, asset/terrain private storage and rollback of reference selection. Do *not* edit Atlas from Tabletop.

**Gate:** selected approved map renders in a G.O.D. preview and securely filtered Player preview. Old map version remains identical after live overlay edits; secret objects cannot be retrieved from any Player endpoint; no guessed scale or date.

### Phase 4 — Shared tactical map foundation for G.O.D. and Player

One CPU-friendly grid renderer and shared server-authoritative map state: token creation/placement, size footprints, walls/door states, collision, 3-ft preferred/override grid calibration, exact diagonal metrics, chosen routes, overlays, portals, floors, basic map controls and good navigation. Make it work for both roles from the start.

**Gate:** map center works on desktop/mobile without page zoom scrolling; same token positions across two clients/reconnects; occupied ally/enemy squares block; diagonal corner collision correct; G.O.D. exceptions audited.

### Phase 5 — Continuous Initiative + movement contract upgrades

Implement one-operation combat start; autonomous advancement of safe timeline positions; meaningful event pauses; G.O.D. Pause and independent Round transition toggle; exact grid-step upward rounding; partial-route progress, obstacles, interruption, injuries and movement mode transitions; late reinforcements and flee/return without teleporting or Initiative reset. Preserve 019 unlimited signed carry and test suspended commitments separately.

**Gate:** cross-initiative walking/dodging/attack examples reproduce; no skipped reaction; no free movement; no action rewind; full-Round carryover/debt cases and existing multi-Round actions tested.

### Phase 6 — G.O.D. Active and core Combat integration

Integrate original attack/defense/firearm/spell/item/ability/effect services into map-focused live controls. Build automated/manual targeting, NPC behavior modes, G.O.D. delegated Player control, condition/forced movement and effect review. First implement deterministic ruling classifications and preparation fixes, then add exceptional G.O.D. decisions. Introduce full event evidence and private/public play-by-play in this phase, not as an optional last-minute UI.

**Gate:** two Players, several creatures, reactions, armor/soak/damage, G.O.D. pauses, source approvals and disconnect/reconnect produce correct identical results with/without safe auto-flow; every applied effect has reproducible audit.

### Phase 7 — Player experience completion

Turn the existing Player console into compact map/free-play UI with all source/tool drawers, combat action workflow, personal fog/known-data projection, Shops, Called Checks, Player permissions, real-time queue, history and role transitions. Include optional Player auto-action preferences and no duplicate server character state.

**Gate:** Player completes free-play exploration, shopping and a multi-Round fight using visible self-service controls; tools don't disappear; no privilege escalation or private info leakage.

### Phase 8 — Visibility and discovery systems

Complete fog, dimmed explored history, individual vs shared vision, light/darkness, supported sensory abilities, last-known markers, sound clues, passive/active/G.O.D. Called Checks, secret roll privacy, retry policy and temporal knowledge. Ensure source geometry is filtered before client data reaches the browser.

**Gate:** split party with secret door/trap/wolf in darkness; Player A cannot inspect Player B's hidden data or move a marker to disclose secret positions; lighting and visibility update on state changes.

### Phase 9 — Interactive world / environmental effects

Enable Prep/live doors, obstacles, cave-ins, falling rubble, traps and hazards; disarm/bypass/reset; recurring effects and their authoritative time domain; linked grappling, crawling, posture, confinement, size-aware interaction, forced movement, dynamic route recalculation; scripted/preset NPC behavior with G.O.D. fallback.

**Gate:** cave-in interrupts planned movement precisely; emitted trap at an entering square resolves legitimate responses; no damage without mechanics; G.O.D. can correct; Atlas source remains unchanged.

### Phase 10 — Full integration, cleanup and production readiness

**Include B1 (reusable releases and Series) and B2 (independent Campaign creation/variations) as explicit acceptance workstreams within final Tabletop integration.** T2 should have delivered private authoring already; T10 completes map/dependency resolution, publication/instantiation contracts, role-safe previews and cross-campaign isolation. Do not postpone all Blueprint planning until after the Marketplace or turn a copy of existing live Session tables into the master Blueprint.

End-to-end Campaign→World→Map→Session→Scene→Combat/Free-play→Shop→Closeout→History loops across split parties, multi-level maps, alternate dated appearances and role combinations. Benchmarks with GPU disabled, low-end device, keyboard/touch/mobile, security/CSRF/privacy, game-state concurrency, corrupted/missing assets, multiple browser reconnects and historical migration replay. Replace retired entry routes only after parity; retain old migration/schema compatibility and historical receipts. Keep deployment separately authorized.

**Gate:** owner hands-on acceptance of all three workspaces, no known blockers or unsourced rulings in the covered automation, original feature parity, successful validated build/CI/migration and replay tests. B1/B2 must prove one released Adventure spawns two fully independent Campaigns with distinct progress, Player Characters, NPC instances, secrets, maps/fog, inventory and outcomes; a publisher revision does not overwrite either. **Only then expose Tabletop broadly.** The separate Marketplace and billing milestones M1/M2 are *after* this internal Tabletop acceptance, not required to author a private adventure.

## 10. Essential demonstration journeys for owner acceptance

The original ten gameplay journeys remain mandatory. Add the Blueprint, shared World and commercial handoff journeys in §18; this preserves source-authoritative testing and proves independent groups and permissions.

1. **Pathways:** ordinary signed-in Player sees new card → “I'm Here to Play” → selects owned Character; separately authorized G.O.D. sees same card → Prepare or Run Active, with Campaign ownership checked.
2. **Free-play:** party enters Town, visits linked Shop, buys with real account/currency stock policy, talks to placed NPC, makes G.O.D. Called Check, sees no Initiative anywhere.
3. **Combat start:** G.O.D. prepared four wolves, explicitly starts Encounter once; validated Movement/DEX initializes continuous Initiative; Player can choose attack/Hold/Pass; automatic flow stops at real choices, not ceremonial approvals.
4. **Movement:** 3-ft grid, exact diagonal distance with **per-step ceiling** Initiative, strict corner/occupied squares; movement crosses an action opportunity and pauses; a cave-in blocks route; Player replans, automated wolf reroutes if allowed.
5. **Injury:** wolf attacks Warrior's arm; response window, actual raw roll, successes, hit location, armor/Soak, final Health change and full explanation appear in correctly filtered play-by-play.
6. **Retreat/reinforcements:** fleeing Character moves out but stays in active Initiative; G.O.D.-triggered wolves approach via mapped route at legitimate Initiative timing; returning Character is not granted free reset; specific inactivity-cap scenario tested.
7. **Visibility:** Mage sees a wolf that Warrior cannot; optional shared party display doesn't grant Warrior line of sight; fog, torch light, hidden room, sound clue, secret Called Check and remembered location all work without server leaks.
8. **Trap/hazard:** prepared pressure plate triggers during path progress; bypass or disarm with tools; fire grows from defined timing; G.O.D. manual override recorded; map source version unchanged.
9. **Multi-level/split party:** different Characters occupy distinct active Scenes, dungeon→basement→Town links remain stable; no Character acts in two Scenes.
10. **Hand-off and finish:** distracted Player opts into auto preference; G.O.D. takes temporary control and gives it back; disconnect/reconnect causes no duplicate spending; Session closes only with G.O.D. approval, awards recorded and persistent Character state retained.

## 11. Explicit unresolved canonical mechanics — do not guess

- **019 closed.** §26 supersedes the earlier reset proposal.
- **037 closed.** §26 specifies the escape method, opposition and cost.
- **Prone/stand/crawl/squeeze and drag/carry:** require actual per-source costs, posture effects, size thresholds, resistant opposed rules and physical constraints; unresolved source text becomes a real G.O.D. case rather than guessed math.
- **Armor/Soak, hit locations, attacks, spells and special abilities:** perform source-aware audit on existing records; no universal substitutions when an Item/Creature/Ability authoring field is blank or prose-only.
- **Trap/hazard spread and timers:** no automatically inferred spread/attack/damage/light radius, especially during free-play. Need structured source for every mechanized effect and an explicit timebase.
- **Map physics:** many Atlas shapes are meaningful art/authoring geometry but do not by themselves establish game collision/LOS/height/cover/area. Require explicit semantic data and safe defaults; avoid rendering source artwork as if it were collision truth.
- **Role onboarding:** universal card availability is settled. Self-serve G.O.D. creation/eligibility and subscription/entitlement policy (if any) need product-policy review without weakening Campaign security.
- **Reusable-content modeling:** decide source snapshot/reference semantics, safe field allowlist, chapter links, missing-dependency handling and clone/instantiate mapping before writing Blueprint data; not all planned Session fields are reusable.
- **Canon and payments:** Administrator designation is not purchase entitlement, publisher consent to fork, runtime membership, or ownership; none of these become synonymous. Payment/consumer policy and World use across owners need owner decisions in P0/F1/F2. Do not infer an unrestricted public Atlas read policy from `is_system_canon` in unrelated catalogs.
- **Differential tests.** Preserve unlimited carry. Check 026 per-step ceiling against the old continuous distance/speed examples. Preserve history and rollback.

## 12. What not to do

- Do not copy Roll20's interface or implement a heavyweight 3D/video game.
- Do not place a map editor inside Tabletop or make Tabletop edits mutate approved Atlas source.
- Do not rebuild Towns/Shops/Items/Characters as duplicate Campaign tables.
- Do not create multiple Initiative/roll/health engines.
- Do not use a single god-only UI as the Player experience.
- Do not force combat Initiative on ordinary free-play exploration.
- Do not require G.O.D. approval for deterministic calculations, or automatically resolve true narrative judgments.
- Do not expose secret data in browser payloads, hidden DOM, client caches, request errors or unfiltered log exports.
- Do not generate/spawn surprise creatures or NPC appearances not approved by G.O.D.
- Do not implement all stages in one huge Cody prompt, change hosting/deployment, or alter irreversible migrations without specific approval and backup rehearsal.
- Do not retrofit payments into the in-game Shop ledger; Marketplace orders and subscriptions are real-money accounting and must be separate.
- Do not require a user to duplicate an entire World to run an Adventure there, nor grant copy ownership of official originals.
- Do not treat the label “Official Canon” as permission to access every unpublished source, secret note, asset, fork or paid adventure.
- Do not treat the Blueprint supplement, inferred decisions 051–080, pricing, provider, seller revenue split, or publish permissions as final until owner signoff.

## 13. Relevant verified repository anchors

- Pathways access cards: [`src/features/navigation/access-directory.ts`](https://github.com/Revty79/serrian-tide-website/blob/main/src/features/navigation/access-directory.ts)
- Current G.O.D. route: [`src/app/heavens/tabletop/page.tsx`](https://github.com/Revty79/serrian-tide-website/blob/main/src/app/heavens/tabletop/page.tsx)
- Original G.O.D. workspace: [`src/app/heavens/tabletop/tabletop-workspace.tsx`](https://github.com/Revty79/serrian-tide-website/blob/main/src/app/heavens/tabletop/tabletop-workspace.tsx)
- Current Player workspace: [`src/app/realms/tabletop/player-tabletop-workspace.tsx`](https://github.com/Revty79/serrian-tide-website/blob/main/src/app/realms/tabletop/player-tabletop-workspace.tsx)
- Original continuous Initiative: [`src/features/tabletop-operations/initiative-runtime.ts`](https://github.com/Revty79/serrian-tide-website/blob/main/src/features/tabletop-operations/initiative-runtime.ts)
- Current movement service: [`src/features/tabletop-operations/combat-movement-service.ts`](https://github.com/Revty79/serrian-tide-website/blob/main/src/features/tabletop-operations/combat-movement-service.ts)
- Combat operations and application contract: [`docs/architecture/tabletop-operations.md`](https://github.com/Revty79/serrian-tide-website/blob/main/docs/architecture/tabletop-operations.md)
- Active Atlas within Worlds: [`src/features/worlds/world-workspace.tsx`](https://github.com/Revty79/serrian-tide-website/blob/main/src/features/worlds/world-workspace.tsx)
- Worlds ↔ Atlas context integration: [`docs/operations/worlds-atlas-worlds-integration-s7a-matrix.md`](https://github.com/Revty79/serrian-tide-website/blob/main/docs/operations/worlds-atlas-worlds-integration-s7a-matrix.md)
- Current Atlas Tabletop boundary: [`docs/operations/worlds-atlas-specialized-templates-s6c-delivery.md`](https://github.com/Revty79/serrian-tide-website/blob/main/docs/operations/worlds-atlas-specialized-templates-s6c-delivery.md)
- Existing Called Checks: [`src/features/tabletop-operations/called-check-service.ts`](https://github.com/Revty79/serrian-tide-website/blob/main/src/features/tabletop-operations/called-check-service.ts)
- Existing Shop commerce: [`docs/architecture/tabletop-shop-commerce.md`](https://github.com/Revty79/serrian-tide-website/blob/main/docs/architecture/tabletop-shop-commerce.md)



## 14. Proposed Adventure Blueprint architecture — native to G.O.D. Preparation

**Design status: recommendation for owner approval, not an existing implemented feature.** The owner's creative freedom requirement is nonnegotiable: an original Campaign needs **no** Blueprint, chapter, prescribed plot or World purchase. The normal Prepare/Run/Player experiences remain the product; Blueprints extend Preparation and are not a separate story-writing application.

### 14.1 Five separate identities (do not merge)

| Identity | Meaning | Mutable authority | Reuse and separation |
|---|---|---|---|
| **World / Setting** | Source World, timelines, towns/places, lore, and editable Atlas geography | World's actual owner in Worlds; Administrator Canon protection on separately published releases | Eligible other Campaigns hold **use grants** to published snapshots, not World ownership; editable World variations require an explicit separate fork right |
| **Adventure Blueprint Draft** | Reusable authored preparation: premise, chapters, optional branches, Scenes/Encounters, map pins, NPC/Creature templates, G.O.D. secrets, rewards and starting conditions | Blueprint creator/editor under explicit authorization through G.O.D. Prep | Never contains real Player Character states, active Session timeline, live fog or Campaign progression |
| **Blueprint Published Release** | Immutable reviewed version plus asset/dependency manifest, permissions, author and provenance; potentially Official Canon | Authorized publisher and Administrator canon designation; published bytes never rewritten | May be acquired/used by many Campaigns; a new release never changes older pinned releases |
| **Campaign / Campaign Adventure Installation** | Independent G.O.D.-owned game configuration and **instantiated prepared** Scenes/Encounters, referencing the precise Blueprint release | Campaign G.O.D. owns and customizes their group's own preparation | Own independent Session/Character/NPC instance/loot/decisions/fog/combat/overlays, without cloning the entire World |
| **Adventure Variation** | New independent editable Blueprint draft derived from an allowed source release | Variation creator; parent release provenance stays pinned | May be kept private or published **if** license, permissions and review permit; cannot overwrite source release |

**Campaign Series** is an optional sixth *organizing* identity: an ordered or recommended collection of Blueprint releases, with suggested prerequisites/continuations. It is **not** a live Campaign, not a bundled snapshot of Player progress, and not a replacement for flexible Scene branching.

### 14.2 Three clear G.O.D. creation flows

1. **Create New Campaign** → regular Campaign settings and blank G.O.D. Preparation. G.O.D. may create or reuse private Scene/Encounter templates. No purchase, chapter or Blueprint requirement.
2. **Start From an Adventure** → browse authorized released Blueprint → inspect spoiler-safe public description, permissions, dependency/map availability and rules compatibility → select Campaign settings and permitted World/map use → **instantiate** independent prepared content into a **new Campaign**, recording `sourceBlueprintId`, immutable `releaseId`, per-object remapping and creator attribution → G.O.D. personalizes starting positions and participant identities before explicitly starting a Session. No automatic Player enrollment or combat start.
3. **Create Adventure Variation** → if `canFork` permission granted, copy reusable *authoring* structures into a private Blueprint draft; assign new local IDs; preserve provenance and license constraints; customize through normal Prep; optionally submit another published release. Variation does **not** automatically copy/rehost raw licensed images or promote it to Official Canon.

A G.O.D. may also **extract prepared content from their own Campaign into a Blueprint draft**, selecting only eligible pre-game records. Exclude all actual rolls, Player info, live progress, currency/inventory balances, discovered secrets, health, NPC live effects, chat transcripts, and closed Session outcomes. Show a field-level preview of what is included/excluded; never infer that all `Session` rows are safe to export.

### 14.3 Reuse the original Tabletop tools — with a safe authoring boundary

Reuse `campaign`, `campaign_session_*` concepts and existing Scene/Encounter normalized structures, source references, Worlds geography, Town/Shop/Place associations, Creature/Race/Item/Skill catalogs, shop-visit configuration, Called Check **definitions**, and prepared rewards. Do **not** duplicate live authoritative Campaign/Character/Initiative/combat/shop ledger engines. An editable Blueprint is a separate authoring domain (or typed reuse adapter), not another `active` Session. Compilation/instantiation of a Blueprint into existing Campaign Prep must be validated, transactional, idempotent and reversible before activation.

Blueprint authoring must support optional premise/intro, objectives and end states; ordered or non-linear chapters; reusable Scene definitions; optional branches/hints rather than mandatory linear scripts; linked real World/Town/Building/Floor/Dungeon/Craft maps; bounded starting NPC/Creature selection and counted encounter groups; G.O.D.-hidden notes; clues and alternative discoveries; map hazards/overlays; rewards and optional outcomes. Only define automatic progress triggers where fully authored mechanics exist. If Players go off-script, G.O.D. operates the normal free-play Tabletop without losing their place in the Blueprint.

Blueprint content may refer to original authored NPC/Creature **templates/identities** where authorized, but a new Campaign receives new compatible Campaign-scoped instances only when appropriate; original independent living NPC or another Campaign's persistent Character is never silently shared. Inventory, equipment, money and ongoing effects are always per-Campaign/per-Character game state. Map overlays are installed as Campaign-owned initial definitions, then evolve independently.

### 14.4 Publication, revision and spoiler model

- Explicit stages: **private draft → validate → publish immutable release → optional Administrator Canon designation**. Creator revises the draft and issues a *new* release; prior releases remain resolvable. A released Blueprint has stable creator account attribution, version, publication event and parent derivation if applicable.
- Validate dependency manifests: World/timeline/year, exact published map and artwork versions, licensed permissions, template availability, rule-system/Race/Creature/Item requirements, Character starting prerequisites, Shop/Place identities, broken entrances and all secret information boundaries. Reject or clearly require manual resolution of unavailable dependencies; no silent remap-by-name.
- Separate G.O.D.-only authored contents, public spoiler-safe product description, eligible subscriber/acquirer preview and Player-progress-filtered reveal. Player APIs must never receive secret Blueprint branches, future Encounters, trap locations, G.O.D.-only notes, hidden objectives or private World data, even as hidden JSON/HTML and even when the purchaser's G.O.D. can see them.
- **Revision pinning:** active Campaigns retain the installed Blueprint release and exact map dependencies. Upgrades are explicit G.O.D.-reviewed migrations with preview and conflict detection; never patch a running Encounter or apply fresh author changes to every Campaign.
- Retain release identity, attribution, license terms, dependency hashes/refs, installation origin, variant parent, audit and historical metadata after archive/unlisting. Unpublishing and suspension policy must be handled without deleting or rewriting people's saved Campaigns; exact access remedies require separate product/legal policy signoff.
- Canon status is an **Administrator-controlled designation on eligible published material**. It is not proof of copyright, pricing, creator identity, free license, or unrestricted fork permission. Administrator changes retain a structured, append-only audit.

### 14.5 Campaign Series and “Canon Campaigns” nomenclature

**Recommendation:** do *not* invent a second live `CanonCampaign` class or allow publication of an active Campaign as a reusable gameplay instance. Let the Store label a curated or Official **Adventure Series / Campaign Pack**, composed of immutable Blueprint releases. A Series has title, creator, ordered/suggested entries, optional prerequisite/outcome hints, entry map/reference context and its own release/version/availability. Characters/decisions carry over only within the G.O.D.'s **own** actual Campaign; Series itself never stores shared group progress.

A multi-chapter adventure does not require a Series. Begin with **one Blueprint containing multiple optional chapters**; add Series when several separately publishable adventures form an ordered set. Avoid complex cross-Series automation until ordinary Blueprint creation and running have owner-approved usability.

## 15. Shared platform foundation — what to build immediately AFTER Worlds/Atlas and product-policy signoff

This is a **website-wide prerequisite** (F1/F2), not a fourth Tabletop interface and not a fully functioning Store. It reduces the risk of inventing different permission/payment logic separately in Worlds, Tabletop, and each catalog.

### 15.1 F1 minimum records and behaviors (proposed contract, exact schema after design review)

- **Creator attribution:** source owner account ID, author account ID, visible credited handle at the appropriate release; preserve the actual ID if display name changes. For Project Earth, credit **Built by Revty79** to the real Revty79 account—not merely a manually entered string.
- **Resource types:** prepared Adventure/Series, published World/map, Race/Creature/Item/other content pack; type-specific validators under a shared product/release model. A “Campaign Pack” sold later is an Adventure/Series package, not a live Campaign database.
- **Source versus publication:** editable original and immutable versioned released artifact are distinct. Release references always resolve to the same content and protected dependencies; maintain legal/version provenance and archive states.
- **Ownership versus permission:** creator/owner/admin, right to view public preview, right to use in a Campaign, right to make a private editable variation, right to redistribute/resell, and right to manage live Campaigns are **different permissions**. Administrator canon status is a separate action. Grant only explicitly authorized rights.
- **Entitlement contract:** user/account acquisition and grants with source, effective/revoked state, optional duration/plan, exact resource/release (or approved version family) and server-side authorization. Initial grants may be free or explicitly created test grants; **do not connect payments yet**. Decide later how active sessions behave on expiration/revocation, while protecting existing game data.
- **Server-side enforcement:** all Worlds/Blueprint/source-use/Player/Store endpoints validate role, Campaign membership and entitlement, never rely on a hidden button as security. Preserve existing private World and catalog scopes. Test unauthorized cross-owner access and private asset URLs.
- **Publishing audit:** who approved/marked Canon, author and account reference, action, version, license terms and changes. No silent transfer of author credit, ownership or rights.
- **Compatibility migration:** additive changes only, stable legacy Campaign/Character/World/Item IDs, no full-copy World migration. Forward upgrade/backups and rollback behavior need disposable-db rehearsal and explicit authorization.

### 15.2 F2 Canon Worlds and shareable approved maps

The current `world_campaign_context` ties same-owner World/Campaign records together and cannot be treated as a legal mechanism for another G.O.D.'s use of a Canon World. Add a **separate, explicit cross-owner published-World use reference**, checked by the server against a valid World release/map version and a use entitlement. The existing owner-only Worlds editors remain owner-only; Player use goes through safely filtered published projections, never the source Atlas API.

**Canon Earth example:** Revty79 remains owner and recognized creator. An Administrator designates an accepted published release **Official Canon**, protects its authoritative original and selectively enables ordinary licensed use. Ten G.O.D.s may reference the same released World/map versions in ten independent Campaigns; each has their own sessions, overlays and discoveries. An eligible user who **forks** Earth receives a separate editable variation under permission, with source attribution; that is a different right and does not modify Canon Earth. No user has to duplicate the *entire World* merely to play in it.

Rights must remain version-aware and lifecycle-safe. The precise policy for free use, premium versions, future paid content, creator sharing, World forks and permanent/perpetual grants belongs in P0 and later commercial signoff. **Do not assume every Canon World, Adventure or asset is free simply because it is Canon.**

### 15.3 Foundation acceptance gate

Use a fully authorized free/test-only **identity and permission** scenario: Creator A authors an accepted World/map source; authorized publishing records its protected World/map release references (without claiming tactical geometry or Player-safe map payloads); Admin audits/designates Canon; Creator B obtains a valid **use-only** grant and may link an independent Campaign to the approved World/map reference; B cannot read A's private drafts or write A's World; creator C without a grant cannot retrieve restricted source; an authorized fork gets **new** editable IDs; all original records remain byte-identical. Test grants, revocation, revision pins, audit and failed/stale requests, with **no billing**. **T3 then adds actual publish/consume of complete gameplay-safe map geometry with Player projections**; B1/B2 Blueprint publication/instantiation waits for the relevant T3 and foundation gates. Do not falsely mark F2 acceptance as proof that a tactical map can already be played.

## 16. Marketplace belongs in its own Pathways card — AFTER Tabletop can publish and play content

**Placement recommendation:** new `/marketplace` (final route to be designed) as a separate **Pathways** destination, not inside G.O.D. Prep, not Worlds Atlas, and not the in-game Shop. Creators continue creating in Worlds and Prep. Marketplace **lists/distributes/licenses** valid published content. Add the actual card only when discovery and access are functional (M1), while F1 can already establish catalog-product placeholders/manifests and future integration hooks.

### M1 — listing and free-acquisition experience

- Unified product holder and release/asset manifest for Adventures, Series, Worlds/map sets, Race packs, Creature packs and extensible later types; keep each resource's own authoritative authoring domain.
- Search, filters, public sample/description, author attribution, “Official Canon” where legitimately designated, content warnings/compatibility, supported map/version dependencies, required other packs, license/use/fork terms and clear free or not-yet-purchasable status.
- Library views **Acquired / Available / Installed in Campaign** with exact use rights and version identity. **Acquire Free** grants an entitlement; “Start Adventure” sends the account back to G.O.D. Prep, not to a Market-specific game engine. No secret spoiler contents in public previews.
- Publisher submission/moderation, takedown/archive policy, attribution and basic creator management must have a reviewed minimal version before public user-generated listings. No seller payment or payout until M2 and specific policies.
- Acceptance: install two free Adventure versions into different owned Campaigns, show pinned source and access across G.O.D./Player views, prevent use without a grant, and preserve content/Character history after unlisting. **Only one central entitlement implementation**.

### M2 — paid checkout and subscriptions, policy and legal gates

- In the **separate monetization conversation**, settle what is free, creator/storage/concurrent limits, G.O.D. eligibility, one-time items versus subscription tiers, seller rules and revenue share, territorial taxes/legal obligations, refunds/chargebacks, entitlement retention on cancellation, rights to reuse/modify/resell, and upgrade rules. Do not guess prices or providers in this plan.
- Integrate a compatible supported payment provider only after the product/entitlement mapping is accepted. Validate secure checkout and webhooks with signature verification, replay/idempotency, asynchronous settlement, dispute/refund and cancellation reconciliation. Payment succeeds → authoritative order/entitlement assigned transactionally/idempotently; failure → no fictional access or duplicate purchases. Test in sandbox before taking actual funds.
- Separate **real-money Marketplace** accounting, receipts, tax and subscription data from Serrian Tide's in-game currency, Shop inventory and commerce receipts. A Character's Credits cannot purchase an account subscription, and a Marketplace refund must not rewrite a fictional Shop sale.
- Subscription gates should check **actions/capacity** through a central service, not destroy existing Campaigns, maps, Characters, history or licensed snapshots. Rules for viewing/editing/continuing already-started content after expiry must be decided and communicated *before launch*, not improvised on renewal failure.
- Acceptance: free buyer, successful purchase, retry, failed payment, cancellation, subscription renewal/expiry, duplicate webhook, chargeback, access revoke, seller unpublished asset and support recovery; no missing/duplicated entitlements, no leakage of private drafts, and no loss of unrelated gameplay state.

**Possible optional earlier product:** a standalone Worlds/Atlas premium creator offering **might** be viable after W1/F1/F2 and its own product/quality acceptance, even if Tabletop/Marketplace are unfinished. This is an explicit business **option**, not an approved release, subscription gate, or diversion from the current W1 priority. It requires separate monetization and deployment authorization.

## 17. Project Earth — separate Worlds acceptance, then Canon distribution

1. **W1 finish the genuine Worlds/Atlas authoring tools first.** Do not sacrifice mapmaker completeness for a polished one-off Earth screenshot.
2. **W2 create modern-day Earth using the *actual* current Atlas creation/editing features, normal authorization, saves/revisions, and its ordinary authoring workflows.** No importing a completed geographic dataset or silently seeding database/map shapes to claim it was built with the editor. Preserve reproducible workflow steps and real map artifact evidence; any automation must operate through supported end-user authoring controls and never bypass validation. If exact continental/projection/detail coverage is impossible with the accepted tool capabilities, disclose the limitation and request an owner decision rather than quietly substituting an imported finished map.
3. **Creator identity is permanent and real:** source belongs to the Revty79 user account, with visible **Built by Revty79** credit. Owner independently reviews visual accuracy, saved version integrity and scope; don't falsely represent an unaccepted Earth as an official permanent example.
4. **After F2**, an Administrator explicitly designates the eligible accepted authoritative Earth release as Official Canon, audits that action and locks ordinary writes against the protected Canon release. Master Worlds authoring and published snapshots remain separate; rules for an authorized future canonical revision require their own audited review.
5. Eligible G.O.D.s use approved Earth maps as read-only reference in their Campaigns; player-visible projections filter hidden/private information. Independently editable Earth forks exist only for permitted creators and keep provenance. Multiple official Revty79-authored Earth Adventures/Series may refer to the same protected World without duplicating its complete geography into each Campaign.
6. Earth can later serve as a stable regression/demo setting for the full Prep → Active → Player experience, without making an Earth story obligatory for private G.O.D. Campaigns. The first official adventure assignments remain unchosen until the owner authors/accepts them.

**Boundary:** Earth creation and acceptance belong to the **Worlds/Atlas thread**. Official distribution is the **F2** cross-owner publishing/permission work. Adventure authoring and gameplay belong to **Tabletop**; Store listings belong to **M1/M2**. No one development prompt should attempt all four.

## 18. Additional acceptance journeys, handoffs, signoffs and future-Cody discipline

### 18.1 Added end-to-end test journeys (in addition to §10)

1. **Worlds first:** creator finishes real Atlas work, saves and returns through Town → floor → dungeon → World → records; source and private history unchanged when viewed elsewhere.
2. **Earth real-authoring proof:** Earth created/opened and edited through normal Atlas UI, attributed to real Revty79 identity, saved/reloaded, owner reviewed; later Admin Canon designation leaves protected source intact and auditable.
3. **Two-source use:** two different G.O.D.s receive permitted use-only access to one Canon Earth release; each creates their own Campaign from a published Earth Adventure; original World owner and published map bytes remain unchanged.
4. **Blueprint independence:** two Campaigns start from one Blueprint release. One destroys a bridge, discovers a trap, damages an NPC and earns reward; the other has its own undiscovered bridge/trap, fresh NPC state and no imported combat log/Characters.
5. **Release evolution:** author publishes v2 with a different Scene/map version while Campaign A runs v1. A stays on v1; Campaign B may choose v2; no automatic changes to A. A deliberate v1→v2 upgrade previews map/object identity and overlay conflicts first.
6. **Variations and Series:** user with fork rights creates a private derivative and edits branches/rewards without changing source. A Series suggests several adventures without overwriting an individual Campaign's progress or forcing a prescribed outcome.
7. **Spoiler firewall:** unauthenticated visitor sees only approved public preview; licensed G.O.D. sees prepared secrets; Player sees only disclosed clues/places at proper Scene progression. HTTP responses, error paths, asset URLs and hidden client state cannot reveal unrevealed material.
8. **Free Marketplace integration:** published author asset appears in M1 catalog with attribution and compatible rules/maps; an eligible account acquires free license, opens G.O.D. Prep and installs exact released content. A non-entitled user cannot bypass acquisition via a direct URL.
9. **Billing sandbox:** after M2 approval, duplicate/reversed/refunded/expired payment events cannot grant or erase rights incorrectly; a billing incident cannot alter unrelated Campaign progress.
10. **Launch:** sign-in → Pathways → Acquire or Blank Campaign → Prepare → run Scene/Combat → Player rejoins → close Session → preserve progress → browse/upgrade owned content; admin and creator boundaries intact.

### 18.2 Required owner signoffs before respective implementation

| When | Owner decision needed | Until decided |
|---|---|---|
| **W1 completion / W2 start** | Worlds/Atlas genuinely complete; Earth quality/scope and real authoring proof standards accepted | No Tabletop or shortcut Earth implementation from this document |
| **P0 before F1** | Free/paid capabilities, initial entitlement types, who may become G.O.D., who may release/fork/adapt content; outline what content is intended to be distributable | No arbitrary paywalls, premium restrictions or developer-imposed price plan |
| **F1/F2 before live shared use** | Official Canon designation, public visibility, source protection and World use vs editable variation, grant duration/revocation policy | Existing owner-only World authoring remains authoritative |
| **T0 and relevant mechanics phases** | 019 and 037 settled in §26. Missing canonical costs, effects and geometry still need evidence. | Show missing rules honestly. No synthetic arithmetic. |
| **T2/B1/B2** | Approve Adventure Blueprint identity/content, release/fork rules, Series structure, publication/moderation defaults, migration/instantiation design | Prototype/draft work only if separately authorized; no unrestricted published Blueprint sharing |
| **M1/M2** | Store discovery, catalog eligibility, prices, subscription terms, payout/refund, support/compliance, payment provider, subscription-expiration use policy | Free/test entitlement only; no real transactions |
| **L** | End-to-end QA, security/privacy, real-money readiness and production hosting/deployment | No public paid launch |

### 18.3 Resuming from the Worlds/Atlas thread — exact operating checklist

1. Owner announces Worlds/Atlas completed and accepted; verify actual latest remote commit and implementation/DB/deployment status **then**, rather than assuming the November 6 checkpoint is still the HEAD.
2. Review the final Worlds/Atlas map-editor, hierarchy, publication and authorization capabilities, plus Earth accepted milestone/status; update any dependency facts in this document. No outdated conclusion becomes a guarantee.
3. Begin the **separate monetization/product-policy discussion** to settle the minimal F1 access/rights matrix. Prices/providers and full Marketplace may be deferred until their required gates, but schema constraints must be anticipated now.
4. Present the **F1 shared foundation design/implementation passes** **one at a time** for owner approval. Verify no change destroys old Catalog/World/Campaign permission semantics, DB rows, migrations, private files or account roles. Then F2 cross-owner published World-use/Canon protection as agreed.
5. Start original **Tabletop Phase 0**: independently audit actual code against Decisions 001–050 and inferred 051–080, plus the new Blueprint/Series and commercial handoffs. Owner approves exact requirements and first Stage 1 prompt.
6. Proceed strictly through **T1–T10**, adding scoped Blueprint draft authoring in T2, read-only published maps in T3, the rest of gameplay, then **B1/B2** as part of final integration. Do not switch to Marketplace payments before there is a working Blueprint release and independent Campaign installation.
7. Build **M1** product catalog and free acquisitions with accepted content; only after M1 validation and separate commercial signoff implement **M2** payments/subscriptions. Run full **L** acceptance, backup/deployment rehearsal and public-launch signoff.
8. At every pass: give Cody **one carefully scoped prompt**, wait for a push, independently check changed files/commit/migrations/CI and any applicable real browser journeys, report **PASS / CORRECTIONS REQUIRED / INCOMPLETE**, and await owner acceptance. Avoid dumping large image binaries into Git. Maintain prior accepted behaviors; repair regressions before advancing.

### 18.4 Explicitly out of scope for this revision

This revision is **planning only**. It does **not** select subscription prices, providers, seller revenue share, tax obligations, legal license terms, G.O.D. eligibility, indefinite access on canceled purchases, or final public release date. It does **not** authorize implementation or elevate Adventure Blueprints from proposal to approved feature scope. The earlier Tabletop Decisions 001–050 remain untouched and 051–080 remain inferred defaults. No database, repository, deployment or payment account changes have been made by writing this Markdown file.

---

## 19. Live Tabletop and self-guided adventures · December 28, 2026

### 19.1 What we are building next

Finish the focused Atlas correction and owner review. Resume Convergence design now, starting with the screens people use during play. The current repository already mounts Prepare, Run Active, Play and Campaign Communication. Noncombat workflows have been restored and the old combat interface is disabled. Verify actual behavior on DEV before accepting or replacing any of it.

**Agreed direction.** Players roam independently outside combat. The G.O.D. can delegate routine work, intervene and resume automation. One game engine will eventually support traditional groups, cooperative groups without a live G.O.D. and solo players. Prepared content can support all three without generative AI.

**Build order**

1. Design and complete the traditional multiplayer VTT. Audit current access, Campaign World permissions, retained rules, preparation and noncombat workflows. Connect approved Atlas versions, movement, sprites, player views, combat and visibility using the T0–T10 checks. Preserve no-map scenes.
2. Build configurable automation alongside each system. Verify a complete live session before depending on unattended play.
3. Extend G.O.D. Prepare with reusable Adventure Blueprints. Preserve the independent Campaign and release safeguards in §14.
4. Add authored dialogue, triggers, conditions, consequences and persistent progression.
5. Qualify solo and cooperative play separately. Advertise only modes a particular release supports.
6. Reconsider optional AI much later. No AI service, model costs or generated rulings are required for these stages.

Keep the Store after the working Tabletop and public launch after release review. Confirm minimum access rights before connecting content across accounts. The full Canon Earth project and the timing of unattended modes relative to launch need separate scheduling. The quick Atlas drawing test does not certify a Canon World. No new implementation, deployment or billing is authorized here.

### 19.2 A town is the first playable test

Five characters arrive together. One walks to the blacksmith, another visits the apothecary, a third enters the tavern, a fourth explores the market and the fifth keeps watch outside. All can act concurrently without taking turns or asking permission for each step.

- Moving through a linked entrance changes the traveling character’s location and view. Other players keep their own maps, activities and discoveries. Maintain one authoritative location per character. The G.O.D. can see the party by location and switch focus without moving anyone.
- Outside combat, allow movement, conversation, searches, checks, skills, equipment, spells and trade without automatic Initiative charges. Enforce walls, reach, access, line of sight and secrets. Preserve G.O.D. pause and intervention.
- Approach a merchant or enter a shop and choose **Interact**. Offer conversation, browsing, inspection, buying, selling and leaving. Reuse existing shop visits, prices, inventory, approvals, currency and receipts. A shop can also work in a narrative scene.
- Recheck presence, permissions, stock and funds at confirmation. If two people buy the last sword, complete one sale and explain the changed stock to the other. A retry cannot charge twice.
- Combat participants follow continuous descending Initiative, movement costs, reactions, interrupts and unfinished actions. Do not let a map transition bypass combat restrictions. Resume free roaming when legitimately released.

**The tavern fight.** Pause exploration in other Scenes during combat. The G.O.D. reconciles the same narrative period before reunion. No private Scene details go to uninvolved Players. See §26.

### 19.3 G.O.D. control across the whole game

| Mode | System behavior | G.O.D. role |
|---|---|---|
| Manual | Present relevant data, optional calculations and recording tools. | Choose and resolve the action. |
| Assisted | Show the proposed result, rules, costs and consequences before committing. | Approve, adjust or reject. |
| Automatic | Resolve a fully specified, authorized action and record the outcome. | Monitor, pause, override or take control. |

Choose independently for Initiative flow, Round transitions, targeting, NPC decisions and movement, movement validation, attacks, defense rolls, damage, armor, effects, forced movement, shops, traps, hazards, lighting, visibility, discovery, rewards and loot. Keep the separate controls in decisions 001–050. A manual ruling never disables account security or data integrity checks.

Use defaults with visible scoped exceptions for a Session, Scene, Encounter, map, group, individual creature or hazard as appropriate. Show the effective mode and scope. Keep advanced settings in a drawer. A G.O.D. can take over one NPC, change behavior, trigger an event, correct an outcome or pause everyone. Resume from the last committed state. Revalidate pending actions and record corrections without repeating rolls, damage, charges or rewards.

**Attack example.** Validate target, range and cost. Resolve attack, eligible defensive choices, armor, injury and effects under the actual rules. Update Initiative and the permission-filtered play-by-play. Assisted play previews consequences without granting repeated rerolls. Automatic flow stops for player decisions, reactions, conflicting state or missing rules. Refer unresolved mechanics to §§7 and 11.

Suggested rule-based NPC behaviors include aggressive, defensive, territorial, protective, cowardly, tactical and passive. Authors can specify objectives, targets, retreat conditions and fallback actions. A wounded wolf might flee while an undead guardian holds its post. Exact thresholds come from authored data.

### 19.4 One adventure, three ways to play

| Mode | Who directs play |
|---|---|
| Traditional | A live G.O.D. directs the story and chooses automation per system. |
| Cooperative | Multiple players make choices together while a prepared adventure runs approved events and rules. |
| Solo | One player progresses through a compatible prepared adventure, saves and resumes independently. |

Keep one authoritative character, inventory, map, combat and progression model. A Blueprint holds authored possibilities. Each Campaign owns its choices, discoveries, quest stages, relationships, reputation, stock, rewards and endings. Replaying or running another group never changes the source release.

Build events in Prepare using **trigger → conditions → choices or actions → consequences → saved state**. Support branching dialogue, conditional quests, skill checks, hidden discoveries, combat, loot, alternate endings and group votes. Authors specify whether an outcome belongs to a character or the party and whether it may repeat.

**Example.** Entering the tavern prompts the innkeeper to greet the visitor. Asking about rumors reveals a missing-caravan quest if still available. Renting a room checks funds and applies permitted rest. Threatening the innkeeper may summon guards and start a prepared encounter. Reconnecting restores the current branch without paying twice or spawning duplicate guards.

For unattended play, explicit authored transitions may perform the start and finish actions normally reserved for a live G.O.D. Validate required dependencies, responses, refusal paths and fallback branches before marking a release compatible. Preserve player choices. A missing ruling must lead to a safe authored alternative or a resumable stop. Never invent a rule or silently appoint a player as G.O.D.

An authorized live G.O.D. can take over an automated adventure, handle an exception and return control without losing progress. Decide who can request and accept handoff, how voting ties and disconnects work, and what happens if nobody can resolve a blocked event. Protect secrets throughout.

Future Marketplace listings can show verified modes, recommended player count and experience, estimated playtime and replayability. A traditional adventure can remain traditional. Freeform conversation, improvisation and interpreting unexpected ideas remain possible future AI applications.

### 19.5 Acceptance journeys and next design session

- **Split town.** Run the five activities simultaneously. Verify distinct views, shop contention, character reconnect, G.O.D. scene switching and privacy. Test the bar fight once its timing policy is agreed.
- **Intervention.** Run the same encounter under each control mode. Pause before a defense, take over one opponent, correct a result and resume. Verify one committed outcome and an accurate log.
- **Unattended adventure.** Run the tavern story solo and with a group in independent Campaigns. Test different branches, reload, refusal, missing rules, a disconnected voter and live takeover. Verify no duplicate rewards or secret leakage.

## 20. G.O.D. Preparation and delivery order

**Design decision · December 28, 2026.** Redesign the G.O.D. Preparation interface around two equally supported ways to run a game. A G.O.D. can prepare an entire adventure or improvise from the first minute. Both paths lead to the same live Session. A group can switch between prepared material and improvisation at any time.

### 20.1 Scope and screen order

Preserve working Campaigns, memberships, Worlds, Sessions, Scenes, Encounters, Characters, NPCs, Creatures, Shops, inventory, transactions, permissions, identifiers and history. Reuse the existing services and controls that work well. Inspect the current screens before deciding which components need replacement. Record any necessary data changes separately and verify old records still open.

Design and review the screens in this order.

1. **G.O.D. Prepare** establishes the starting state and optional material.
2. **G.O.D. Run Active** controls what happens now and what each participant can see or do.
3. **Player Exploration** receives the permitted view of that state. The approved visual direction is already established.
4. **Player Combat** adds tactical information to the same play space.

The G.O.D. can start while participants are still joining. Joining, previewing or editing a draft never starts a Session, Scene or combat.

### 20.2 What the G.O.D. sees on opening Prepare

Across the top, show Campaign, Session, save status, **Quick Start** and **Start Session**. For a running Session, show **Resume Session** to avoid duplicate starts. Keep unrelated preparation drafts intact.

Open on **Overview**. The center answers three questions immediately. Who is playing? Where do they begin? Is anything actually preventing play? Show the roster, opening location or narrative scene, a small map preview when relevant and any specific problem with a direct way to resolve it. Separate optional suggestions from blockers. Never score readiness by counting completed forms.

Use a collapsible section list on the left, a generous central workspace and a contextual inspector on the right that opens on selection. Retain search and the selected Session when moving between sections. Use the website’s existing Convergence styling for preparation. Reserve the retro tile treatment for maps and play.

| Section | What the G.O.D. can prepare |
|---|---|
| Overview | Session details, invitations, roster, starting context and readiness |
| Maps | Approved Atlas revisions, entrances, starting positions and player-safe preview |
| Scenes | Locations, narrative scenes, participants, reveals and optional links in any order |
| Encounters | Combat or noncombat situations, checks, opponents and placement without activation |
| NPCs & Creatures | Find existing records, prepare groups, select appearances and assign roles |
| Shops & Loot | Link merchants, select stock and approval policies, prepare treasure and rewards |
| Events | Secrets, surprises, hazards and notes now, structured branching triggers in Pass 14 |
| Automation | Manual, Assisted and Automatic choices by system, with visible inherited settings |
| Notes | Private G.O.D. notes searchable by Session, Scene or subject |

These are navigation destinations, never a mandatory sequence. Expose features as they become functional. Keep detailed Atlas editing in Worlds and full commerce records in their existing systems.

### 20.3 Two ways into the same game

**Quick Start** opens a compact setup in the chosen Campaign. Select an approved map and a valid shared entry point or choose a mapless scene. Invite or select players as needed. Preview the opening and deliberately press **Start Session**. Use existing services to supply the minimum Session and Scene records without requiring the G.O.D. to author them separately. Cancel safely without activating anything or overwriting a prepared draft.

**Prepared Session** opens a new or existing draft. Prepare any subset of sections, select the opening scene and review the player view. **Start Session** opens that starting context. Additional scenes, hidden NPCs, encounters and rewards remain staged until activated or revealed.

**Start checks.** Verify Campaign authority, valid Session state and access to the selected opening. Validate map revision and entry placement when using a map. A missing map offers a deliberate choice to replace it or start mapless. Missing optional scenes, unfilled NPC biographies, absent players, unconfigured shops and incomplete future encounters do not block a valid opening. Validate each joining player’s membership, assignment and access individually. A retry or double click must never create two live Sessions.

**Player handoff.** Load the authorized Character, location, map version or narrative view, spawn, nearby interactions, visibility, lighting, current mode and pending choices. Show a clear waiting state if entry is not yet available. Keep unrevealed content and G.O.D. notes out of player responses. Rejoining restores the actual current position and state.

### 20.4 Improvisation during Run Active

Keep a compact **Quick Add** control within reach of the map or narrative view. Let the G.O.D. place a creature, invent an unnamed NPC, introduce an encounter, add treasure, set up a temporary merchant, reveal a passage, request a check, change weather or lighting, relocate selected characters or record a private note without leaving play. Ask only for information needed to perform that action safely. A quick NPC can speak before having a full biography. A merchant needs valid stock and prices before a sale.

**Save to Prep** gives a live creation a future life. Preview its reusable details, choose a destination and deliberately save or link it. A recurring bartender keeps one identity. Exclude transient injuries, live positions, player purchases, spent loot and private player state from reusable templates. Keep ordinary Session history even if nothing is promoted. Never silently edit Atlas, publish a Blueprint or change a canonical source.

### 20.5 Player visual reference

Use the approved **Alderwick at dusk** mockup as the direction for exploration. Use a top-down 16-bit tile map, small directional sprites, compact top and bottom bars, contextual interaction prompts and expandable tools. Preserve Atlas proportions. Use lighting and three visibility states from §19 and the original visibility rules. Show visible terrain and permitted actors, dim remembered terrain without current occupants, and conceal unexplored areas. Keep movement readable with WASD, arrows and click-to-move. Show grid, targeting, distance and Initiative previews when tactically relevant. Specific key bindings and final panel dimensions remain subject to usability testing.

### 20.6 Current implementation passes

**Updated December 29, 2026.** The authoritative sequence is in [§25](#25-delivery-and-continuity). The following 16-pass table remains as the historical cross-reference.

The screen review order in §20.1 guides Passes 2–3. A screen can be designed before every underlying feature ships. Maintain one authoritative game state and implement access checks, synchronization and automation support as each feature is built.

| Pass | Deliverable |
|---|---|
| 1 | Audit current Convergence workflows, data, combat rules and permissions. Identify reusable components and regression coverage. |
| 2 | Establish navigation and the shared interface. Review Prepare first, then Run Active, then player views. |
| 3 | Complete the Prep redesign, Quick Start, prepared launch, resume and handoff using available services. Verify mapless play. |
| 4 | Connect published Atlas versions, starting positions, player-safe previews and the live map. Verify mapped Quick Start. |
| 5 | Add equipped sprites, camera, movement controls and independent exploration. |
| 6 | Complete contextual interactions, live improvisation and Save to Prep for supported entities. |
| 7 | Qualify concurrent players, split locations, communication and recovery. |
| 8 | Reconcile and implement the combat simulator and continuous Initiative. |
| 9 | Complete tactical controls, player choices, G.O.D. intervention and play-by-play. |
| 10 | Complete per-system automation, assisted decisions and takeover. |
| 11 | Complete lighting, fog, perception, traps and environmental effects. |
| 12 | Run full traditional multiplayer sessions, optimize and review regressions. |
| 13 | Build reusable Adventure Blueprints in Prepare. |
| 14 | Add authored dialogue, conditions, quests and branching events. |
| 15 | Qualify solo and cooperative play without a live G.O.D. |
| 16 | Verify publication, dependencies and independent adventure instances. |

After this sequence, proceed to the Store, payment integration, release content, cleanup and public-launch review. Verify prerequisite ownership and access contracts before dependent work. Review one bounded pass at a time with actual test evidence, independent inspection and owner acceptance.

### 20.7 Acceptance walkthroughs

- **No preparation.** Open a Campaign, choose mapless Quick Start and begin. A player joins later. Request a check, invent a bartender, save the bartender to Prep and find the same character next Session.
- **Map first.** Choose an Atlas town, set an entrance and invite players. A player joins at the entrance without receiving the hidden ambush. Verify simultaneous start requests result in one Session.
- **Prepared with a detour.** Open a staged adventure. Players ignore the planned route. Add a temporary merchant, run a sale, switch locations and return to the prepared encounter. Verify the sale occurred once and unrevealed material remained private.
- **Recovery.** Reopen an older Session, cancel Quick Start over an existing draft, resolve an unavailable map and reconnect after interruption. Verify preserved records, permissions and positions.

### 20.8 Tools at the table · December 28, 2026

**Design rule.** Everyone can play a full Session without opening Atlas. The shared surface can show a narrative scene, handouts or a map. Changing the surface preserves character state, pending checks, notes, conversation and roll history. The G.O.D. can show a clue to selected players without moving their characters.

**Run Active and Play.** Keep the compact bottom bar from the Alderwick mockup. Make Dice and pending checks directly accessible alongside Activity, Chat and Notes. Open tools in collapsible panels without leaving the scene. Keep the party list, selected-character controls, Quick Add, Pause and player preview within reach of the G.O.D. Avoid filling the map with permanent windows.

**Percentile tray.** Use only percentile rolls, normally two distinguishable d10s representing tens and ones. Reuse the existing roll ledger and Called Checks. Show both dice, the interpreted result, applicable modifiers and outcome where authorized. Verify the existing zero convention and modifier rules before implementation. Support player-triggered digital rolls, approved automatic resolution and clearly attributed physical dice entry where permitted. Animation displays the committed roll and can be skipped. Reopening the tray never rerolls. The G.O.D. can request checks from one or several players, see outstanding responses and make secret rolls. Enforce public, restricted and G.O.D.-only audiences on the server across results, notifications, activity and history. Preserve original rolls and link authorized corrections.

**Delivery within the existing passes**

| Pass | Tabletop tools and acceptance |
|---|---|
| 1 | Check current dice rules, ledger, Called Checks, commerce, communication, character access, visibility and source permissions. Reconcile gaps during audit review. |
| 2 | Integrate the shared toolbar and percentile tray into live G.O.D. and player views. Keep character sheets, equipment, inventory, searchable rules, calculator, chat, personal and shared notes, journal and history accessible in context. |
| 3 | Demonstrate mapless Quick Start and a prepared narrative scene. Prepare a handout, share it with a chosen audience, request checks and resume the Session. |
| 4–5 | Add map distance, range and area measurement alongside movement. Preserve access to the same tools across maps. |
| 6–7 | Support live handouts, letters, puzzles, treasure maps, creature references, item and currency distribution, in-game time and private rulings. Verify concurrent checks, chat, selective sharing and reconnect. |
| 8–10 | Connect combat rolls, modifiers, reactions, conditions, timing, play-by-play and manual intervention to the same ledger. Support mapless combat with explicit G.O.D. rulings for unknown positioning. |
| 11–12 | Verify information boundaries, then complete both mapped and entirely mapless sessions through closeout. |
| 13–16 | Carry reusable handouts and authored checks into Blueprints. Keep each group's discoveries, personal notes and live results private. |

**Mapless acceptance test.** Invite players, begin from narration, show one player a sealed letter and everyone a puzzle. Request a group skill check, record a secret G.O.D. roll, consult a rule, adjust a character’s equipment, resolve a fight, distribute treasure and close out. Reconnect during a pending check. Verify no repeated roll, duplicate reward or private disclosure. No map or token placement may be required.

**Design review complete.** See §23 for the approved combat and dice references. Keep the localized bar-fight timing question and unresolved canonical mechanics open. The 16-pass order and independent review gates in §20.6 still apply.

## 21. Approved interface decisions · Group 1

These decisions refine the shared Player and G.O.D. interface. The UI numbers are separate from the original 001–050 register.

| ID | Decision |
|---|---|
| UI-01 | Default to full-browser play with website navigation hidden. Offer optional true fullscreen, a clear exit and a remembered personal display preference. |
| UI-02 | Allow moving, resizing, docking, snapping, pinning, collapsing and adjusting panel transparency. Save separate personal Player and G.O.D. layouts with reset to defaults. |
| UI-03 | Provide a customizable toolbar with sensible defaults, optional auto-hide and shortcuts users can add, remove or rearrange. Keep all authorized tools available through the main menu. |
| UI-04 | Support simultaneous windows, stacking, minimizing and pinning. Offer synchronized browser pop-outs for additional monitors. Keep an in-page fallback and prevent duplicate actions across windows. |
| UI-05 | Keep context menus to basic tabletop functions and authorized G.O.D. controls. Support keyboard and touch equivalents. Leave open-ended roleplay to the people at the table. |
| UI-06 | Offer an optional favorites bar for rolls, skills, spells, abilities and equipment. Reuse Frequently Used Skills from the character sheet so players need not maintain duplicate skill lists. |
| UI-07 | Show other players only observable appearance, visible equipment and apparent injuries by default. Allow voluntary sharing of selected details or a full sheet subject to G.O.D. permissions. Preserve authorized G.O.D. access. |
| UI-08 | Let the G.O.D. switch among Map, Table and Narrative views without disrupting active tools or play. |
| UI-09 | The G.O.D. can enforce character-following camera lock or allow free pan, zoom and recentering over explored areas. Directed focus temporarily points players at an event without moving their characters. Restore the prior camera policy afterward. Enforce individual visibility and fog throughout. |
| UI-10 | Personal themes, text size, interface scale, contrast, transparency, animation and reduced motion are independent of map content, rules and other users’ displays. Reuse website theme settings where practical. |

Review these controls in Pass 2. Verify map-dependent behavior in Passes 4–5 and visibility in Pass 11. Test that secret information stays private across pop-outs, player preview, shared sheets and directed camera changes.

## 22. Tabletop decisions · Groups 2–6 · December 28, 2026

**Status.** UI-01 through UI-10 in §21 and Q11–Q15 below are confirmed. Q16 and the remaining recommendations are editable working defaults for review. They carry forward §§4–5 and §§19–21 without changing confirmed rules. The open cases in §22.6 need a decision only if existing rules and the audit do not settle them. Keep the same 16 passes and review each before advancing.

### 22.1 Group 2 · Dice, checks and rules

| Decision | Confirmed behavior |
|---|---|
| Q11 | Percentile only. Normally use two d10s for tens and ones. Default to lightweight 2D animation. Offer instant display and optional 3D animation. Every presentation shows the same committed result. |
| Q12 | G.O.D. controls physical rolls per Session and per player, with optional confirmation. Identify manual entries and distinguish pending from accepted results. |
| Q13 | Most rolls are public to the table. The authorized G.O.D. sees every Session roll. A private player roll starts visible only to that player and the G.O.D. The roller can later share that result with selected participants or everyone. |
| Q14 | The G.O.D. may secretly check against actual Character statistics. Prepared triggers may do so automatically where rules and automation settings allow. Secret checks are distinct from private player rolls. Do not notify the subject or expose the check through history, counters, animation or pop-outs. |
| Q15 | Request a check from one player, a group or everyone. Choose skill or attribute, permitted modifiers, applicable difficulty or opposition, audience and allowed roll methods. Track each response, calculate defined outcomes and allow attributed G.O.D. correction. Keep voluntary checks available where permitted. |

**Q16 · Recommended history.** Keep a durable Session ledger with time, actor, roller, action, available die faces, original result, relevant statistics at roll time, modifiers, outcome, method, audience, sharing and linked corrections or rerolls. A manually entered total must not imply that the software observed physical dice. Show only authorized entries. Sharing a result never grants access to an entire sheet, secret difficulty or unrelated history.

**Tools.** Reuse the existing ledger and Called Checks. Open checks from the sheet, favorites or dice tray. Show the source rule and calculation when authorized. Keep searchable rules, calculator, outstanding requests and roll history accessible in all views. Use the verified percentile convention, including zeroes. A reconnect, animation replay or duplicate click cannot produce another result. Offer instant display when motion is reduced or graphics are constrained.

### 22.2 Group 3 · Exploration and interaction

Preserve free roaming and independent locations. Use WASD, arrows or click-to-move on maps. Keep interactions simple through selection, basic contextual controls and established links such as shops and doors. Leave improvised actions to conversation and Called Checks. Allow narrative scenes with no map.

Apply actual obstacles, visibility and access. When movement is interrupted, show the player what they can legitimately perceive and let them choose again. Enforce G.O.D. camera policy without changing character position. Preview a linked destination only when known. A shop checks presence, stock and funds at confirmation. Provide receipts and prevent duplicate purchases. Keep tools and outstanding checks available across transitions.

### 22.3 Group 4 · Combat and Initiative

Preserve continuous descending Initiative, calculated entry without an Initiative roll, meaningful reaction windows and separate Round transition controls. Retain tactical square snapping, exact diagonal distances and upward rounding of each positive step’s cost under decisions 022–031. Never derive a new combat rule from an illustrated map grid.

Offer a single action preview showing legal targets, known costs and relevant consequences. Request confirmation for irreversible or unusually costly choices. Pause for genuine decisions, reactions and missing rules. A committed action updates resources, Initiative and the authorized play-by-play once. Mapless play uses G.O.D. rulings for spatial facts that cannot be calculated.

### 22.4 Group 5 · Automation and authority

Use Assisted as the initial preset for consequential NPC choices and ambiguous situations. Automate confirmed arithmetic, routine legal movement, bookkeeping and explicitly configured triggers. Preserve Manual, Assisted and Automatic per system, with visible overrides for a scene, encounter or individual actor. A missing rule always needs resolution. Never turn an unanswered prompt into consent.

Show pending decisions in one G.O.D. list. Allow pause, temporary control, correction and return to automation. Revalidate pending work on resume. Record who changed what and why without repeating charges, attacks or rewards. Keep unrelated scenes active when a local issue permits it. A global pause remains available.

### 22.5 Group 6 · Multiplayer, permissions and continuity

Use one authoritative Session state. Save committed actions and restore each participant’s location, authorized information and outstanding choices after reconnect. Synchronize pop-outs. Verify access on every action, including shared rolls, sheets, handouts and camera changes.

Let authorized players join a running Session at a valid entry point. Protect private notes and discoveries. If the live G.O.D. disconnects, preserve the Session and pause actions requiring their authority. Never silently promote another player. Only a qualified self-guided adventure may continue unattended under its authored rules. Retain explicit G.O.D. closeout and awards review for traditional Sessions.

### 22.6 Exceptions to confirm before dependent implementation

| Question | Recommended working default | Confirm before |
|---|---|---|
| Who enters the tavern fight? | Only involved actors enter Initiative. Other exploration pauses for G.O.D. sequencing under §26. Joining still requires legal arrival and the original reinforcement rules. | Pass 7 synchronization and Pass 8 combat |
| Can two fights run at once? | Keep separate encounters and participant lists. Do not advance two combat clocks independently without a rule for reconciling them. Offer the G.O.D. a hold on the second fight until timing is settled. | Pass 8 |
| How does elapsed time work for split groups? | Resolved in §26. Freeze uninvolved exploration, let the G.O.D. resume and reconcile, apply elapsed effects once. | Passes 5–8 |
| What happens when a player disconnects? | Preserve their position and pending choices. Use only previously authorized standing orders or temporary delegation. Otherwise hold the affected decision and allow safe unrelated play. Return control on reconnect. | Pass 7 |
| Which character edits are allowed live? | Permit personal notes, favorites and legal equipment or inventory actions. Require G.O.D. approval for direct changes to base statistics, currency, advancement or injury records outside normal gameplay. | Pass 2 access design and Pass 6 enforcement |

**Rules audit follow-up.** Check §11 against actual source records before asking for mechanics. Bring back only missing or conflicting cases such as posture and carrying costs, incomplete armor or spell rules and hazard timing. Provide the evidence and a concrete play example for each. Do not invent numerical values.

**Review tests.** Replay a private physical roll shared with one recipient, a secret check with no visible notification, a group request interrupted by reconnect and a corrected combat roll. Verify access and exactly one result across windows. Run the split-town and mapless exercises from §§19–20 with the selected timing and disconnect policies.

## 23. Approved Tabletop visual references · December 28, 2026

The owner approved all eight mockups. Use the companion [Tabletop design guide](serrian-tide-tabletop-design-guide.pdf) for layout and interaction intent. Each page includes an implementation note and a hands-on check. Written rules, source permissions and the exceptions below govern behavior. The drawings illustrate example data and artwork.

| Guide page | Screen | Passes | Purpose |
|---|---|---|---|
| 2 | G.O.D. Preparation | 2–4 | Overview, optional planning, Quick Start and explicit launch |
| 3 | G.O.D. Active Gameplay | 2–7 | Split party, Quick Add, selected actor and player preview |
| 4 | Player Exploration | 2, 4–7, 11 | Compact controls, top-down tiles, visibility and free roaming |
| 5 | Player Combat | 2, 8–9 | Tactical path preview, costs and confirmation |
| 6 | Mapless Table View | 2–3, 6–7 | Share handouts while protecting private material |
| 7 | Percentile Dice Tray | 2, 7–10 | Corrected d10 pair, visibility, physical rolls and Called Checks |
| 8 | G.O.D. Combat | 2, 8–10 | Initiative flow, Round controls, intervention and history |
| 9 | Narrative View | 2–3, 6–7 | Optional illustration, speaker controls and private scene cues |

### 23.1 Implementation corrections

- Use the corrected percentile tray on page 7. Blue tens and gold ones are the default. Use percentile dice only across icons, animations and checks. Use a percentile pair or text for Request check as on page 9. Preserve the verified rules for zeroes. The pictured private roll demonstrates a choice. Public remains the normal default.
- Player view is a G.O.D. preview tool. Remove the G.O.D. preview switch from the actual player screen on page 5. Use “G.O.D. only” for restricted handouts on page 6. Enforce all projections on the server, including thumbnails, history and pop-outs.
- A dim map remembers explored terrain. Never reveal live actors outside permitted vision. Keep the original map revision and artwork aligned between views. Use site themes and real records, with the approved 16-bit look for native maps. Preserve imported illustration quality.
- Initiative values and movement costs illustrate placement. Calculate real values from the audited rules. Pausing, inspecting another token or previewing a move must never advance Initiative or reveal private intentions.
- Give both roles access to the shared tools in §20.8. Keep tabs and default positions customizable under §21. Allow play without a map, written script or illustration.

### 23.2 Handoff after the Pass 1 audit

Review Cody’s findings against §§20–23 and record any capability gaps. For Pass 2, provide both files together. Establish the shared interface with real working controls in the approved screen order. Later passes supply the remaining behaviors according to §20.6. At review, compare the working screen with its reference and run the matching guide check when the dependency is available. Report deviations, unfinished behavior and permission checks separately. Visual approval does not constitute acceptance of running code or settle the open questions in §22.6.

## 24. Website appearance takes precedence over mockup styling

**Applies to all eight screens and every later pass.** The owner approved the layouts and workflows. The existing website controls colors, type, branding, surfaces, buttons, interaction states and accessibility. The theme edition of the companion guide replaces the earlier styling examples. Pages 2–9 use the built-in Serrian Tide preset. Page 10 shows the same Preparation overview with Classic. These are static design examples, not captures of the currently published DEV settings.

### Implementation guidance for Cody

1. Start with the current repository’s `docs/architecture/theme-development.md`, `src/features/appearance/appearance.ts`, `src/app/layout.tsx` and `src/app/globals.css`. The guide was prepared against commit `17c78b3665e1198aa1fc9be2db9e46e475b12a4d`. Check current main for changes.
2. Inherit the published root appearance. Use the existing `--st-*` roles for surfaces, text, borders, inputs, primary and secondary actions, focus, selection, shadows and status. Never copy screenshot colors, pin a preset or add a competing Tabletop theme. New reusable roles belong in the shared root and preview scope.
3. Match Pathways and Convergence. Import `NavigationCard` for destination choices and `CardPanel` for content from `@/components/cards`. Preserve compact workspace controls. Use `.st-field`, `.st-control` and `.st-button` with the existing role variants, including in dialogs, menus and pop-outs.
4. Reuse the website wordmark, Evanescent brand treatment, gradient, existing text styles, nebula and alchemy shell. Avoid duplicate backgrounds or animation over the board. Full-browser mode may hide navigation. Keep normal website text readable and reserve pixel art for game content.
5. Keep Atlas artwork, portraits, dice faces and shared materials distinct from UI appearance. Preserve percentile-only imagery. Never convey selection, secrecy, combat status or danger solely by color.
6. UI-10 still applies. Personal preferences use supported shared appearance scopes and accessibility controls. Default to the published website appearance. Respect reduced motion and prevent a personal or preview selection from changing other users’ views.

### Pass 2 acceptance

Compare Prepare, Run Active and Play with Pathways and Convergence under the same published appearance. Exercise both built-in presets and an isolated custom preview without changing shared DEV or production settings for testing. Check active, hover, keyboard focus, disabled and error states, native select options, docked trays, pop-outs and legibility over light and dark maps. Supply representative screenshots and computed theme values. Record any unverified states. A fixed screenshot match that fails when the site appearance changes requires correction.

## 25. Delivery and continuity

Effective December 29, 2026. This dated addendum revises §20.6. The updated assignment supersedes older numerical labels only. The confirmed mechanics, eight visual references, acceptance journeys and §24 theme authority still apply. T0–T10 are separate historical phases.

| Earlier pass | Current pass | Work retained |
|---|---|---|
| 1–3 | 1–3 | Audit, interface and preparation |
| 7 | 4 | Multiplayer and recovery |
| 8 | 5 | Simulator and Initiative |
| 4–5 | 6 | Atlas, sprites and movement |
| 6 | 7 | World interactions including NPCs and shops |
| 9–10 | 8 | Tactical play and automation |
| 11 | 9 | Visibility and environment |
| 12 | 10 | Traditional VTT qualification |
| 13–14 | 11 | Blueprints and authored progression |
| 15–16 | 12 | Unattended adventures and publication |

Pass 4 qualifies mapless multiplayer and recovery. Pass 5 uses only isolated, deterministic simulation. The original 6A analysis limit has been superseded by §26. Permanent geography, merchants, catalog and base pricing remain in Worlds. Preparation selects appearances. Tabletop operates visits, local stock and prices, transactions and receipts. A temporary merchant remains local until explicitly saved with permission.

See the [complete requirements and gates](../../architecture/tabletop-rebuild/overnight-04-05-06a.md) and [durable checklist](../../architecture/tabletop-rebuild/STATUS.md). A checkpoint does not confer owner acceptance or production authorization.

## 26. Owner decisions and Pass 6 continuation

Effective December 29, 2026 after c43226ae. The [complete decisions and assignment](../../architecture/tabletop-rebuild/continuation-05-06.md) and [mechanical contract](../../rules/tabletop-continuation.md) control earlier proposals, including §§4, 7, 11, 19 and 22.6. Keep §24 and the §25 crosswalk.

1. **019** Carry every unspent point and all debt without limit. Eligible actors receive their calculated allocation each Round. Departure earns nothing. Paralysis freezes the balance and outstanding work. Recover the rounded remaining share of the common Round exactly once. Keep committed trajectories, awareness, independent effects and costs distinct.
2. **026 and 037** An interrupted step costs that entire step only. Preserve the actual stop. Escape by opposed Grappling or Strength against like ability, using Grapple initiation cost and modifiers. The defender wins ties.
3. **Split play** Pause uninvolved exploration during a fight. Preserve location, decisions, private communication and allowed tools. The G.O.D. controls focus, resumption and reconciliation before reunion. No parallel combat clocks or duplicate effects.
4. **Direct conflicts** Resolve incompatible same-point outcomes by opposed percentile, higher wins, defender wins ties. Ask the G.O.D. on an unassigned defensive tie. Preserve independent completions, even mutual fatalities.
5. **Atlas** Adopt an independent authorized Campaign revision. Review optional external changes. Automatically reflect compatible published Campaign edits. Keep unsafe revisions pending, preserve all state and retain the safe pin. Recheck scope, artwork and withdrawal on each delivery.

Proceed through isolated 5, authorized 6A correction, then mapped Quick Start, equipped sprites, camera, independent movement and transitions within 6. No live combat, later interaction pass, Store or shared environment operation. Follow the [checklist](../../architecture/tabletop-rebuild/STATUS.md).
