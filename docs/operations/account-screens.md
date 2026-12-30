# Account screen update · December 30, 2026

The owner requested the other Serrian Tide login screen with the working site's account information. This updates the normal account routes on main. The home page, signed-in destinations, appearance settings and authentication backend are unchanged. The dashboard display is controlled separately in [the dashboard record](dashboard-preview.md).

## What to try

Open `/login`. Use your existing username or email and password. Remember Me starts checked to match the previous session behavior. Clear it on a shared device. Use Profile after signing in to save recovery codes. Create Account and Recover also work as direct paths and with browser Back. The three navigation choices are real links, so they also support opening a new tab. Use Tab or the arrow keys, Home and End to focus a choice. Enter opens it.

| Route | Existing information and behavior |
| --- | --- |
| `/login` | Username or email, password, Show and Hide, Enter. The optional Remember Me control uses the existing sign-in clients. |
| `/register` | Display name, permanent username, email, password and confirmation. Check matching passwords and the existing 8–128 character bounds. |
| `/forgot-password` | One previously saved recovery code. Code guidance and help for a lost code are preserved. |
| `/reset-password` | Only a valid recovery flow permits setting and confirming a new password. A successful reset removes the token from the address and invalidates the old sessions and recovery codes. |

## Design and verification

Adapted the layout, wordmark treatment, compact form spacing, focus states and navigation from [Serrian-tide-web-final at 3428b1d2](https://github.com/Revty79/Serrian-tide-web-final/tree/3428b1d2fd3da7ae8f0aa4af60ba995f84c63db3/src/app/login). The account panel uses `src/components/auth-card.tsx` and its CSS module. PageGuidance adds Back to Home only on these four paths. The original POST-only CredentialForm, password controls, own-site API calls and account rules remain in use. There is no email reset service or change to roles, schema or server configuration. No new dependencies.

The original, donor and updated forms were captured on disposable loopback sites at 1440 × 1000 and 390 × 844. The donor uses email recovery and has no equivalent native saved-code reset form. Additional Classic checks at 320 × 640 covered the narrow layout. The isolated test compared field names, types, autocomplete, required and length attributes to the working-site baseline. Both username and email sign-in passed with both session lifetimes. Navigation, returning from recovery with cleared password, mismatched confirmation, new registration and subsequent login passed.

The expanded `scripts/password-recovery-disposable-browser.test.ts` exercises production-mode login, registration and recovery on disposable PostgreSQL. Run `npm.cmd run validate:password-recovery` in an isolated test copy. The bounded build uses the same three phase settings and separate production type verification described in [the dashboard record](dashboard-preview.md#build-and-review). It passed the disabled-without-scripts POST guard, visibility toggles, saving codes, one-use recovery, expiry, concurrent use, old-session invalidation, password replacement and returning through sign-in. Also verified the normal DEV login response without submitting a real account.

The screenshots and local test results are private under `artifacts/phase0-convergence/dashboard/account/` and the adjacent `login-*.log` files. Device and owner acceptance are separate. For code rollback, revert only the account screen commit. The normal dashboard, Tabletop and existing data are independent.

Local final checks passed 3,402 unit tests, 47 navigation tests, 12 appearance tests, changed-file lint, 3,315 original TypeScript roots, the three-phase optimized build and 3,640 production files. The extended password recovery suite passed all eight groups on the built application. The separate dashboard record documents earlier build and browser diagnostics.
