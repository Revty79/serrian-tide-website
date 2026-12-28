# G.O.D. decisions and automation

[Pass 1](README.md) · [Combat reconciliation](combat.md) · [Ownership](ownership.md)

A deterministic calculation, B actual Player choice, C referee judgment, D configurable intervention, E missing rule or source, F implementation limitation. Classify the reason for the **stop**, not an entire feature. Separate stages in one workflow can have different owners. Source names below refer to `src/features/tabletop-operations` (T), `src/app/heavens/tabletop` (G) or other named feature paths. Combat rows are dormant. No permission failure is a ruling opportunity.

| Category and workflow | Source and reason it stops today | Required fact and recommended handling | Pass |
|---|---|---|---|
| C Plan, reveal, start or end | G/actions, scene-actions, encounter-actions and location-actions require owner commands | Narrative readiness, audience, roster and correct scope. Keep explicit in live play. Authored trigger only with approved authority. | 3,14 |
| A Membership, overlapping scenes and stale roster | T/scene-membership-service and session-roster reject inconsistent hierarchy | Lock Session and validate exact IDs. Report conflict to refresh, never ask for an exception to another Character's rights. | 3,7 |
| C Location refresh and private notes | T/location-placement-service and location-public-projection separate placement, changes and reveal | Preview source differences and who should learn them. Keep deliberate publication. | 3,6 |
| B Declare use, target or physical result | T/roll-runtime, called-check-service, source-use-service | Identity, intended source, exact targets and physical dice result if selected. Prompt only the relevant actor. | 2,3 |
| A Percentile, Attribute and exact Skill | T/called-check and percentile-resolution compute objective evidence | Final target, exact allocation chain, approved modifiers and original Roll. Compute once, preserve private projection. | 3,8 |
| B High/Low and alternate paths | T/called-check-service records who calls and who rolls, repeated paths can differ | Preserve mode, caller, selected legal branch and response. Do not pick a skill by name or substitute a call. | 3 |
| E Invalid source | T/called-check.resolveCalledCheckSource flags invalid/ambiguous path, missing Character or unsupported Creature source | Supply exact facts, supported identity and allowed system. Reject stale input. Missing definition is not a random fallback. | 3,8 |
| C Circumstance, critical and disputed result | T/percentile-resolution, G/roll-actions and called-check-actions retain rulings, void, corrections, reroll and reveal | Preserve objective counts, reason, prior evidence and visibility. Only an explicit reroll makes a new linked Roll. | 3,8 |
| D Requests with manual effects | T/source-use-service requires active Session, pending request, owner approval and current source | Freeze signature, targets and costs. Compare before confirmation. Execute supported portion once, reject altered inputs and track manual disposition. | 3,10 |
| E Incomplete Item, Ability or Spell | T/source-use, action-source-resolver-service and combat-source-resolution-service cannot infer prose | Missing governing skill, exact value, target, timing, damage type, cooldown or activation. Supply structured data or explicit scoped ruling where lawful. Block unattended use. | 3,8 |
| D Enter, restrict or end visit | T/shop-visit-service admits selected members and mode | Derive from presence, reveal and store access when approved. Keep owner exceptions scoped and logged. | 6,10 |
| D Purchase/sale review | T/shop-commerce-service supports immediate or owner-approved buy, reviewed terms, override and configured sale finalization | Use policy, exact offering, funds and current membership. Revalidate all at settlement. No automation of policy change itself. | 6,10 |
| B Accept revised terms | app/realms/tabletop/shop-visit-actions.acceptShopTerms when Character-owner acceptance is configured | Show current terms version and wait for that owner. Expire old consent on a revised quote. | 6 |
| A Stock, balance and retry | T/shop-commerce-service locks quantities, request lines, ownership and money | Execute once under lock. Rejection or sold-out is not a referee dispute. | 6 |
| C Money grant, deliberate correction and transaction override | G/shop-visit-actions owner-only tools | Identify recipient, reason, exact amount, old/new values and actor. Record compensating difference separately. | 6,10 |
| A Closeout blockers | T/session-closeout and encounter-closeout reject active children, unresolved plans or pending work | Aggregate all branches, identify the precise unresolved item. No fabrication, silent cancellation or implicit migration. | 3,12 |
| C Manual awards and attribution | T/closeout-award-service, combat-xp-service, combat-fame-service | Explicit recipients, mode, narrative award or disputed credit. Display distribution preview. | 3,8 |
| A Settled awards | Same services and T/combat-xp | Confirmed value, selected eligible killer/remainder and exact occurrence. Preserve once-only award evidence. | 8,10 |
| B Hold, Pass, defense, intervention and continuation | T/initiative-runtime, defense-intervention-service and declaration-checkpoint-service | Free participant chooses among legal options, including decline. Respect secrecy, costs and pending choice. | 8,9 |
| A Busy responder and timing | T/action-declaration-service and initiative-affordability | Reconcile closed/busy windows, elapsed cost, known unaffordability and due completion mechanically. No phantom input. | 8 |
| D Clock and Round transition | G/initiative-actions and T/initiative-runtime support advance and manual boundary | Require legal event, resolved windows and scope revision. Separate force and correction from ordinary advance. | 8,10 |
| E Inactivity and ties | Pure reset cannot distinguish departure from every suspension. Shared-point conflicts lack complete precedence. | Obtain state-specific policy, permit confirmed simultaneous consequences. Never use network order or heartbeat. | 7,8 |
| C Interruption, awareness and retarget | T/defense-intervention-service, player-combat-ruling-service and combat-participation-service | Fictional awareness, exceptional action progress, target departure, intervention disposition and adjudicator. Record reason and retain elapsed costs. | 8,9 |
| F Manual distance, path, LOS, AoE membership | T/construction-effect-range, combat-movement-service and action-effect-plan-service lack board occupancy | Replace measurable facts with authorized geometry and pin. Retain actual exceptional judgments. | 4,5,8,11 |
| E Grapple, posture and forced motion | T/runtime-integration contains timings without a complete contest or placement solver | Require escape, resisting, dragging, carrying, collision, prone, stand and displacement rules. | 8 |
| A Ordinary Health and ammo outcomes | T/combat-damage-outcome-service, combat-injury-timing, firearm-progress-service | Exact anatomy, remaining HP, injury, fired portion, resource and legal weapon. Apply once with audience-safe alert. | 8 |
| E Unresolved protection and anatomy | F/incoming-effects/resolve-incoming-effect, T/creature-protection and combat-spell-location-service | Missing armor coverage, overlapping modifiers, unknown source facts or exceptional pools. Obtain specific data or ruling, never default to zero. | 8 |
| C Exceptional healing, revival or force end | T/combat-recovery-service, combat-spell-recovery-service and combat-force-end-service | Require lawful source, state, unfinished work and explicit adjudication. Separate force end from normal rewards. | 8,10 |
| F Unsupported controls | T/combat-inventory-service, ability-response-service and retained clients distinguish backend paths from available UI | Expose only qualified future actions. A missing input control or disabled combat is not a canonical reason to ask a G.O.D. | 8,9 |
| D NPC routine and effect handling | T/creature-attack-runtime, duration-lifecycle-service, periodic-health. Existing calculations do not choose tactics. | Supply controller, legal intent and trigger. Automate approved deterministic ticks only. Allow takeover. | 8,10,14 |
| E Hazard/trigger timing | F/map-rendering/map-mechanics stores notes, not event semantics | Obtain trigger order, repeat/reset, movement interruption, sight, effect duration and cross-scope policy. | 8,11,14 |
| F Failed delivery and uncertain confirmation | T/tabletop-live-refresh and T/source-use-service | Retrieve state and committed receipt using original key. A transport loss is not a request to spend or rule twice. | 7 |

## One resolution path for three modes

Future recommendation only. Keep commands authenticated and server-authoritative from the first UI change. A policy record chooses **manual**, **assisted** or **automatic** independently per subsystem and scope. Give each change a revision, effective event boundary, issuer and reason. Apply to future work, revalidate open proposals when it changes and retain already committed outcomes.

| Independent settings | Shared input and hold points |
|---|---|
| Initiative advancement, Round reset, movement and forced movement | Timeline, pause, legal path, exact cost, unresolved crossings, participant choices |
| NPC control, enemy behavior, target selection, attacks and defenses | Authorized controller, behavior and limited knowledge, valid targets, reaction opportunity and sealed decisions |
| Damage, armor, conditions, healing and durations | Frozen evidence, anatomy, protection trace, expiry and exceptions |
| Shop transactions and rewards | Store rules, revised terms, stock, currency, eligibility and credit |
| Traps, environmental effects, visibility, discovery and lighting | Explicit authored timing, scoped geometry, audience and persistent discovery |

1. Resolve the actor and permitted scope. Check pause, entitlement, controller, command identity and expected revisions. Acquire canonical state and validate the proposed intent.
2. Compute a bounded proposal with rule/source versions, original Roll references, costs, recipient projections and unresolved inputs. Manual mode waits for authorized decisions, assisted presents the same proposal for approval, rejection or adjustment, automatic proceeds only on complete approved rules with no outstanding choice. Never sample a fresh Roll on preview refresh. Record any required commitment at its actual rules-defined phase.
3. Revalidate in the command transaction. Commit each consequence under its own scoped identity, including portions and periodic ticks. Save prior/current state references, evidence, policy revision and receipt with the change. Notify only after commit. [Transport and recovery](multiplayer.md).
4. G.O.D. may pause scope, claim one NPC, change behavior, trigger an authorized event, override or return control. Version the control lease so a delayed routine cannot act for a taken-over NPC. Corrections append an attributed difference linked to the original event. Require dependency review if later actions used its result. Preserve original charges, Roll, debits and awards. Do not run the original command again.
5. Unresolved data, judgment, reactions and meaningful choices stop only dependent work unless the approved pause scope is wider. Permissions, integrity and unsupported rules are never bypassable by switching mode.
