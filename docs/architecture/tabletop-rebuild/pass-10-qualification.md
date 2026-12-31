# Traditional adventure verification

[Register](pass-10-register.md) · [Rules](pass-10-mechanics.md) · [Owner instructions](pass-10-playtest.md) · [Screens](pass-10-gallery.md)

## Evidence boundaries

The baseline for the current work is the qualified visual release 61add47a. The [Pass 8 and 9 matrix](battle.md) records prior controlled examples and failures. The catalog, simulation and live browser prove different things. The adventure accounts are independently authenticated synthetic people on loopback, with server-side fixture setup for authoritative sources, deterministic positions, scripted outcomes and competing or denied writes. Normal browser input exercises the actual interface. Browser captures and logged database comparisons complement one another. No owner World, account or live database is used. A benchmark of 20 animated actors does not imply 20 connected Players.

### Reproduce

Use an independent Windows checkout with Node dependencies, a populated offline install cache, PG18 tools, Chrome and enough dedicated temporary space. See the [verification prerequisites](verification.md). Never start a second website with inherited environment files. The harness makes its own cluster, distinct file roots and loopback application. Only run one stage at a time. For an unchanged production build the harness compares its application bytes before reuse. Start with reuse off after changing application code or switching build modes. The scripts keep earlier stage directories under a time suffix. Require the actual process to exit successfully and inspect `results.json` and `transport.json`.

```powershell
$env:SERRIAN_TABLETOP_REBUILD_AUDIT = '1'
$env:SERRIAN_TABLETOP_PASS_THREE = '1'
$env:SERRIAN_TABLETOP_PASS_FOUR = '1'
$env:SERRIAN_TABLETOP_PASS_SIX = '1'
$env:SERRIAN_TABLETOP_PASS_SEVEN = '1'
$env:SERRIAN_TABLETOP_PASS_EIGHT = '1'
$env:SERRIAN_RESTORATION_REUSE_PRODUCTION = '0'
foreach ($stage in 'WALKOPT','PACKOPT','IMPROVOPT','TOWNLIVEOPT','TACTICOPT','O','N','Q','CROWDOPT','CRELOPT','AUTOOPT','SENTRYOPT','FOGOPT','VEILOPT','LIGHTOPT','ARMOROPT','PACEOPT','TRAPOPT','CLUEOPT','F','BIGOPT','MARKET') {
  $env:SERRIAN_RESTORATION_PASS = $stage
  node --conditions=react-server --import tsx scripts/atlas-convergence-disposable.test.ts
  if ($LASTEXITCODE -ne 0) { throw "Review $stage before continuing" }
  $env:SERRIAN_RESTORATION_REUSE_PRODUCTION = '1'
}
```

Use individual case names from [battle.md](battle.md) when checking affected dependencies. Do not count a failed process as a pass because earlier assertions printed PASS. Keep deliberate refusal cases, actual errors and resolved observer faults distinct. For renderer-only probes use [these instructions](pass-10-rendering.md).

## Adventure coverage

| Brief | Exercise and evidence | Limit |
| --- | --- | --- |
| A | IMPROVOPT on a real mapless Session. Cancel a draft without losing notes. Invite, reject the wrong account, start alone, admit and speak in character, narrate, upload a handout, share privately, reconnect, withdraw, request a percentile check, bring in a Creature, fight, split five XP, close, search, bookmark, correct missed XP and prepare the next gathering. | The database fixtures supply accounts and eligible source material. The G.O.D. makes the explicit decisions. |
| B | TOWNLIVEOPT. Four Players plus G.O.D., three approved interiors, two tavern arrivals, a smith and an alley. Automatic and selected links, conversation and concurrent trade, concealed route, controlled chest, one remaining chart contested by two buyers, restart and reunion. Other trade checks in N, F, MARKET and the independent database suite. | A single town run does not exercise every inventory restriction. Merchant and hazard setup includes service fixtures. |
| C | The same party enters the Vault, lights the passage, discovers different information, disarms a wire, casts, moves, fights through five response windows and sees a sourced injury. Pause, takeover, reconnect, return control, review loot, drop and recover the chart, return home. Additional TACTICOPT, ARMOROPT, PACEOPT, SENTRYOPT and PACKOPT encounters cover paid interruptions, Grappling, armor, multiple Creatures and arrivals. | Complementary fights use controlled starting facts. They do not all occur in the one Vault encounter. |
| D | The town party separates, visits optional locations, follows a private route, introduces a stranger, preserves the NPC and original shop, then returns to town. MASKOPT and IMPROVOPT exercise separate planned material, unannounced changes, private preparation and recovery. | The detour is directed by people. No automated storyline. |
| E | TOWNLIVEOPT. Close the first mapped Session, open a second with the ferryman and no map, revoke and restore the test participant, close, return to the original approved town in the third. Check participant identities, saved injury, stock, equipment, money, prior transactions and dialogue, original map pin and absence of the temporary merchant. Separate receipts cover XP and retrospective correction, retained Scene and occurrence history, memory, compatible adoption and permissions. | A closed Session’s events stay attached to it. A newly started Scene does not inherit an active fight, another Scene’s current containers or an undisclosed message. |
| F | See the numbered journeys below. | Technical evidence remains distinct from artistic quality, physical devices and the owner’s live table review. |

### Master plan §10 and §18

| Journey | Cases to compare | Boundary |
| --- | --- | --- |
| 1 · Pathways | F role matrix, IMPROVOPT invitations, CRELOPT Campaign creation | Choose only authorized Campaigns and Characters. |
| 2 · Free play | TOWNLIVEOPT, F, N | Shop visit, conversation and check do not start Initiative. |
| 3 · Combat entry | PACKOPT, PACEOPT, MASKOPT | Representative fixture Creatures replace the illustrative wolf species. Check separate IDs and calculated start. |
| 4 · Movement | O, TACTICOPT, CLAIMOPT, DOOR | Paid steps, interrupted diagonal, strict corner and blocking. An illustration alone does not create a cave-in. |
| 5 · Injury | ARMOROPT, SENTRYOPT, TOWNLIVEOPT, controlled damage cases | Use actual leg and head examples and relevant defense cases. No predetermined arm hit. |
| 6 · Withdrawal | Simulator departure, PACEOPT, AUTOOPT | §26 supersedes a historical inactivity cap. Confirm active versus departed and new versus returning actors separately. |
| 7 · Visibility | O, FOGOPT, LIGHTOPT, CLUEOPT, VEILOPT | Personal reach and targeting cannot come from shared sight. Compare the independent Player and G.O.D. preview payloads. |
| 8 · Hazard | TRAPOPT, TOWNLIVEOPT, F | Actual disarm, trigger, explicit weather and approval. Missing cadence stays a ruling. |
| 9 · Split | N, O, TOWNLIVEOPT, CLAIMOPT | One active Scene per Character. Moving the G.O.D.’s focus does not transfer the party. |
| 10 · Hand-off | AUTOOPT, N, IMPROVOPT and TOWNLIVEOPT | Consent, temporary control, reconnect, paid outcomes and explicit finish. |

UI-01–05 are exercised by F, including tools and narrow display. UI-06–07 use WALKOPT and Character eligibility. UI-08–10 use F, N, O and TOWNLIVEOPT. Q11–15 use F, N and IMPROVOPT. Later proposed defaults are subordinate to actual rulings. Keep optional voice outside gameplay. The [feasibility record](voice-feasibility.md) covers the outstanding hosting, permission, privacy and moderation work.

For §18, retain Worlds source creation, history and independent continuity evidence under the original Atlas authorizations. O checks version pinning, deliberate change and withdrawal. F and the town, lighting, discovery and direct-request cases cover the existing spoiler boundary, rejoin and blank-Campaign route. No new Earth authoring, public Canon release, cross-owner entitlement, Blueprint installation or conversion, Series, fork, unattended route, billing, catalog acquisition or commercial launch is authorized. These portions of journeys 2–10 require their own decisions and releases.

## Loopback measurements

First optimized application W7fLb5s4IMVkK6DE-fRhI. Same Q method as [the prior release](battle.md), four messages per group. Entries are median / p95 milliseconds. Reconnection is one interrupted broadcast per group, with 1, 4 and 11 peer observations respectively.

| Accounts | Owner acknowledgement | Peer display | Earlier display | Reconnect | Earlier reconnect | Frame | Aborted POSTs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 100 / 108 | 834 / 844 | 812 / 830 | 309 / 309 | 304 / 304 | 17 / 19 | 6 |
| 5 | 59 / 91 | 816 / 849 | 825 / 848 | 825 / 825 | 842 / 842 | 17 / 20 | 23 |
| 12 | 111 / 118 | 1,346 / 1,367 | 1,366 / 1,377 | 848 / 849 | 1,378 / 1,381 | 17 / 21 | 59 |

Q detected no duplicate messages, failed recoveries or blocked connections. At 12 accounts the database sample saw 33 connections. After cleanup the app had 21 pooled connections, no event streams or chat listeners, and zero blocked queries. Peak sampled JS heap by group was 16.8, 15.9 and 13.6 MB in this probe. Browser cancellations increased from 5/21/57. The first IMPROVOPT and TOWNLIVEOPT logs each include six Next destination-stream-closed messages. Keep these reports with context when investigating browser navigation and restarts. A passing user-visible state check is not a claim of zero transport errors. N replaced only the owned server and recovered the interrupted second response in 6,159 ms. The town restart and rejoin took 9,690 ms. Both include startup.

The separate CROWDOPT movement run used eleven Players and one G.O.D. Twelve movements appeared in the controlling Players’ location readouts in 221–848 ms with no new movement pose requests. It recorded 104 initial pose fetches across the participating pages. During the movement sample aggregate heap varied from roughly 247 to 259 MB, DOM nodes from 28,072 to 28,316 and listener counts from 8,477 to 10,605 before teardown. Traffic rose from 58.34 to 59.35 MB after warmup. These are uncollected samples during active refresh. They warrant continued long-session observation and do not establish a memory leak or prove its absence. The isolated stage reports zero retained painted labels on disposal. See [rendering](pass-10-rendering.md). Q measures transport under load. The richer 2–5 account adventures provide separate evidence for NPCs, shops, checks, combat and recovery. Do not extrapolate a local result to a public internet session.

BIGOPT repeated the eleven-Player load with an actual 1,024 × 1,024 published board and a deliberately selected entrance. The same 12 updates reached mover readouts in 329–867 ms. Initial pose requests totaled 104, then zero further downloads for movement. During movement, total observed traffic grew from 60.62 to 62.79 MB, JS heap samples ranged from 249.9 to 271.6 MB and listeners from 8,387 to 8,668. The sample directly after switching all Player pages to Narrative had 276.1 MB and 10,362 listeners. The actor canvases detached and the probe found no browser failures or blocked queries. This does not measure a settled heap after collection. The separate F workspace run recorded 16 early destination-stream closures during navigation alongside the expected retired-action and authentication refusals. Inspect those notices alongside the retained transport log if investigating navigation. All 38 workspace groups finished.
