# Traditional tabletop playtest

Use a disposable Campaign, one G.O.D. and two separate player accounts. Start with [the docks exercise](pass-10-playtest.md) and repeat with [a prepared adventure](phase-11-playtest.md). Keep a record of who saw what. After an interruption, compare location, Health, Initiative, messages, inventory and awards with their previous values before acting again.

## Evidence by task

This is a combined audit of the original site. It draws on independent browser journeys with synthetic accounts, seeded game records and local PostgreSQL, plus transaction and rule tests. A route exercised in one fixture does not prove every route in one continuous game. See the [revised register](revised-phase-11-register.md) for the builds and retests. No human group or device acceptance is implied.

| # | What to try | Evidence and remaining checks |
| --- | --- | --- |
| 1 | Select a Campaign | IMPROVOPT and MERCHANTOPT use owned Campaigns. New-Campaign setup from an empty account still needs a human trial. |
| 2 | Invite two players | Invite, revoke, decline, resend, accept, replay and wrong-account refusal in IMPROVOPT. |
| 3 | Choose Characters | Existing Characters and a new assigned Character. Full creation and appearance customization are separate workflows. |
| 4 | Assign and admit | Assignment, delayed admission and cross-Character refusal. Joining a Campaign and entering the current Scene are different decisions. |
| 5 | Prepare or improvise | One mapless Quick Start and a separate reusable private adventure. Cancelling leaves unsaved Prep alone. |
| 6 | Use a published Atlas map | MERCHANTOPT checks availability in both destinations and refuses a missing revision. Opening the map remains explicit. |
| 7 | Place the cast | WALKOPT for player positions, MASKOPT for an existing NPC, PACKOPT for four separately placed Creatures. |
| 8 | Join one game | Separate signed-in windows. N checks presence, split Scenes, role loss and stale windows. |
| 9 | Explore | WALKOPT checks visible movement and equipment. TRAPOPT checks discovery and disarm. N contests the last item in a shop. |
| 10 | Talk and roll | Late arrivals cannot read earlier private messages. N checks private rolls, physical confirmation, withdrawal and a lost acknowledgement. |
| 11 | Start an encounter | Mapless play in IMPROVOPT and one Campaign’s planned encounter in MERCHANTOPT. |
| 12 | Resolve Initiative | TACTICOPT checks committed costs and remaining balance. Also see the independent [mechanics matrix](pass-10-mechanics.md). |
| 13 | Move, attack, defend | Check the proposed cost before committing. Compare tactical interruption, grapple and defender choices in separate fights. |
| 14 | Spells and abilities | CASTOPT and TACTICCIRCLEOPT check targeted and area resolution, cancellation, private decisions and Mana. Test an actual racial ability with its authored conditions. Item powers alone do not cover this. |
| 15 | Injury and recovery | Check ARMOROPT for a local injury, TRAPOPT for separately keyed pools and DELAYOPT for periodic healing. Try an exceptional anatomy manually. |
| 16 | Unconsciousness and death | Rule tests cover thresholds. RULINGSOPT verifies prior lethal injury prevents entry without a second charge. Full in-session knockout, revival and death still need a human trial. |
| 17 | Leave combat | CLAIMOPT checks return to exploration and a new step after reconciliation. Verify the other Scene has not advanced. |
| 18 | Rewards | Recipient-only receipts, split credits and XP, no repeat correction on retry. Confirm actual advancement choices outside combat. |
| 19 | Finish | Complete Scene, finalize, reopen authorized history and check the private Chronicle. Ending play and closing a browser are different. |
| 20 | Resume | Check ordinary reconnect, server replacement with an unanswered check and reopening finished history separately. A historical correction must retain the original rewards. |

## Questions for the test group

- Could a first-time player find the invitation, assigned Character and active Scene without prompting?
- Did anyone receive private text, a hidden marker, a roll or a handout they should not have received? Stop and preserve the circumstances if so. Keep passwords, recovery codes and private conversations out of issue reports.
- Record the rule source when a ruling was needed. Review [outstanding mechanics](../../rules/owner-rulings-2026-12-31.md) before testing unusual anatomy, poison, overloaded movement or recovery.
- Repeat with a real network interruption and a small physical screen. Record browser, device, number of participants, last confirmed action, expected outcome and what actually persisted.
