# Serrian Tide Website

[Tabletop rebuild · Pass 1 audit, architecture and regression baseline](docs/architecture/tabletop-rebuild/README.md)

The web edition of **Serrian Tide**, converted from the STSTandAlone desktop application into a shared Next.js/PostgreSQL application.

The conversion keeps STSTandAlone as the mechanical reference while using the visual language established by this website and StFinal.

All development occurs directly on synchronized `main`. Read [the permanent owner development, proportionate-testing and verified-release requirements](docs/operations/development-workflow.md) and [AGENTS.md](AGENTS.md) before work. A completed assignment requires a tested, signed, published release eligible for the owner's ordinary `serrian-update` command; Git push alone is insufficient. Deployment remains the owner's action.

The [repository cleanup and retention inventory](docs/operations/repository-cleanup.md) lists removed code and explains why older editors, tests, data and release evidence are kept.

## Application Areas

### The Heavens — G.O.D. tools

- Campaign Control and Campaign authoring
- Races
- Skills
- Equipment
- Inventory
- Creatures and Challenge Rating
- Race NPCs
- Creature NPC individuals
- G.O.D. Character editing

Shared system libraries are global Serrian Tide content. `createdByUserId` on shared library records is audit information, not private ownership.

Campaigns are private creator-owned records. Only the Campaign creator may administratively mutate the Campaign or its Player/Character context.

### The Realms — Player tools

- Campaign and Character dashboard
- Character creation and Character sheet
- Guided Random Character
- Completely Random Character
- Character advancement
- Experience and Quintessence spending
- Spellbook
- Magic Calculator / Spell Construction

Player Character records remain ownership-protected server-side. Completing Character creation permanently locks the creation record for ordinary Player editing; later progression happens through advancement systems.

## Technology

- Next.js 16 / React 19 / TypeScript
- PostgreSQL
- Drizzle ORM / Drizzle Kit
- Better Auth
- Tailwind CSS 4 plus feature-specific styles

## Database Setup

The application reads its PostgreSQL connection and authentication settings from environment variables. Copy `.env.example` to `.env.local`, then set `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`. For local development, `BETTER_AUTH_URL` is normally `http://localhost:3000`. Environment files and credentials must never be committed.

Schema files are registered in `drizzle.config.ts`. A new database applies the immutable `drizzle/0000_serrian_tide_baseline.sql` first and then all forward migrations in [journal order](drizzle/meta/_journal.json). An existing database follows the reviewed update procedure from its recorded ledger and exact schema. [Guided database updates](docs/architecture/guided-database-updates.md)

Generate a forward migration for an authorized schema change, then review it in an isolated rehearsal:

```bash
npx drizzle-kit generate
```

Verify the complete baseline SQL in a transaction-isolated temporary schema with:

```bash
npm run validate:baseline
```

Do not run the canonical-data importer before the required schema migration has been applied.

Crossroads deployment, SSE proxy requirements, clean-build recovery, backups, and its production smoke test are documented in [Operating The Crossroads](docs/operations/crossroads.md).

## STSTandAlone Canon Import

The website includes an idempotent bootstrap/import command for the canonical STSTandAlone shared libraries:

```bash
npm run db:import:canon
```

After importing, verify the checked-in Firearm Skill rows and parent relationships with:

```bash
npm run audit:firearm-skills
```

By default it reads the canonical source files from the public STSTandAlone repository. For an offline/local import, set `STSTANDALONE_DATA_DIR` to the old repository's `data` directory before running the command.

The command is safe for both a freshly migrated PostgreSQL database and an existing development database. It imports the dependency chain in order—Skills and spell extensions first, then Races, Creatures, Equipment, and Inventory—while leaving G.O.D.-created records outside the canonical source identities in place. The consolidated Drizzle baseline independently seeds the Firearm branch so those Skills exist before the broader canon import runs.

The expected archive currently contains:

- 1,142 canonical Skills, including the five website-owned Firearm Skills
- 1,027 final canonical parent relationships, including the Firearm branch and shared Spellcraft/Talismanism/Faith Sphere branches
- 371 Spell Construction extensions and 371 source/reference extensions
- 56 Races and 283 Race-to-Skill links
- 87 Creatures and all 50 Challenge Rating references
- 1,007 Items: 494 Equipment and 513 Inventory records

Spell Construction import preserves the original STSTandAlone behavior: if an authored construction/source extension already exists for a canonical Skill, the bootstrap does not overwrite that document.

## Validation

Choose applicable local checks according to the [risk-based validation standard](docs/operations/development-workflow.md#choose-validation-according-to-risk). Reuse valid unchanged evidence and let GitHub Actions perform mandatory automated checks without redundant local duplication. Documentation-only changes do not need repeated application tests. Common application checks include:

```bash
npm run typecheck
npm run lint
npm run build
```

The required main workflows cover normal validation and comprehensive feature tests, environment recovery, the actual production build/deployment regressions and signed prebuilt-image publication. Confirm all required final release gates and updater eligibility before declaring completion; retain necessary security, data integrity, mechanical accuracy and deployment safety checks.

## Development

```bash
npm run dev
```

The local site is normally available at `http://localhost:3000`.

## Production operation

Use the reviewed Ubuntu deployment instructions for a new installation. The owner uses `serrian-update` for normal updates to the managed website. [Deployment standard](docs/operations/pass-deployment-standard.md) · [Verified prebuilt updates](docs/operations/deployment-a5-prebuilt.md)
