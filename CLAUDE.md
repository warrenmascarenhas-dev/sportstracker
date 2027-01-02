# SportNexIQ

A web app for running a hockey team: roster, schedule, attendance and live game stats.
Next.js (App Router), React, TypeScript, Tailwind CSS 4, PostgreSQL (Supabase through `pg`, or PGlite inside the app), Zod, Vitest.

The site is public, but must not be given real players' details until the steps in
[Opening the site](docs/features/sign-up.md#opening-the-site) are done. See [README.md](README.md).

## Commands

Needs Node.js 22.12 or newer.

| Command | What it does |
|---|---|
| `npm run dev` | Live reloading on http://localhost:3000 (offline use is off in this mode) |
| `npm run build` then `npm start` | Production build and run |
| `npm test` | Run all tests |
| `npx vitest run tests/stats.test.ts` | Run one test file |
| `npm run typecheck` | Check types |
| `npm run reset` | Delete local PGlite data. Stop the app first |
| `npm run db:check` | Check the Supabase connection. Reads only |
| `npm run signup:code "note"` | Make an owner's sign-up code. Writes to the shared database |
| `npm run password:link <email>` | Make a password reset link. Writes to the shared database |

There is no linter. Before calling a change finished, run `npm test` and `npm run typecheck`.

The `sportstracker` entry in `.claude/launch.json` runs `next start`, so run `npm run build` first or the
preview shows an old build.

## Deploying

A push to `main` deploys to https://sportnexiq.vercel.app through `.github/workflows/deploy.yml`, if the tests and
type check pass. The site is public; Vercel Authentication stays on Standard Protection, which keeps other deployment
addresses private. `DATABASE_URL` and `RESEND_API_KEY` are set in Vercel for Production only.

## Next.js version

Next.js 16 differs from older versions. Read the relevant guide in `node_modules/next/dist/docs/` before
using a Next.js API.

## Where things are

| Path | Holds |
|---|---|
| `src/app/` | Pages and API routes. Team pages are under `t/[team]/` |
| `src/features/<area>/` | Server actions (`actions.ts`), server code (`server.ts`) and components for accounts, teams, roster, schedule, games |
| `src/features/games/client/` | Live trackers, including the offline queue (`store.ts`) |
| `src/sports/hockey/stats.ts` | Stats engine: every hockey formula |
| `src/lib/` | Database, sign-in, permissions, team access, time zones, schema |
| `src/server/seed.ts` | Made-up sample data |
| `public/sw.js` | Service worker for offline tracking |
| `docs/` | The spec |

Import from `src/` with `@/`.

## Rules to keep

**Stats**
- A game is a list of rows in `game_event`. Totals are calculated from them. `player_game_stats` is a
  recalculated copy, never typed in. Season totals from a file are kept apart in `imported_stats` and added by
  `seasonTotals`.
- Formulas go in `src/sports/hockey/stats.ts`, with no database or screen code, so the device and server agree.
- Undo marks an event as voided; it does not delete it. Corrections to a locked game need a reason and are
  written to `change_log`.

**Access**
- Roles are per team. `src/lib/permissions.ts` mirrors `docs/product/permissions.md`: change both together.
- Check access on the server in every page, action and API route (`requireTeam`, `teamContext`,
  `gameAccess`). Hiding something on screen is not enough.
- Hidden stats must not reach the browser. This covers the stat visibility switches and the "own players
  only" setting for parents and players, in tables, live views and highlights.
- Always limit queries to the current team. Don't trust ids sent by the browser.

**Accounts**
- Passwords are hashed in `src/lib/password.ts` and kept in `user_password`, apart from `users`, because pages load
  whole `users` rows. Never log or return a password, code or link token; the database holds only their hashes.
- Only a sign-up code makes someone an owner of a new club. An invite never changes an account that already exists.
- Picking a sample person needs `testSignInAllowed`: a local request and no `DATABASE_URL`.
- Claim codes, invites and links with one `update` or `delete ... returning`, inside `inTransaction`.

**Email**
- `src/lib/mail.ts` sends through Resend. Links use `siteUrl()`, never the request's host. Without `RESEND_API_KEY`,
  show links to copy. Never put a player's name in an email or log an address. Tests must stub `fetch`.

**Live tracking**
- Entries are queued on the device and may be sent late or more than once, so applying one twice must
  give the same result (`applyOps` in `src/features/games/server.ts`).
- After a change, `publish(gameId)` tells open pages to fetch their own filtered view. Don't send game data
  through the stream itself.

**Database**
- `DATABASE_URL` in `.env.local` points at Supabase. That one database is shared by local work and
  production: don't add test data to it, and ask before deleting or changing existing data or columns.
- Without `DATABASE_URL`, the app uses PGlite in `.data/` with sample data. Tests always use PGlite in memory.
- The app connects through Supabase's transaction pooler (`serverAddress` in `src/lib/db.ts`), so nothing may outlive
  one query or transaction on a connection: no `set`, `listen`, temporary tables or session locks.
- SQL must work on both. Pass arrays bound for `jsonb` columns through `JSON.stringify`.
- Row level security is switched on for every table, with no policies. The app connects as the owner.
- The schema is one SQL string in `src/lib/schema.ts`, run on every start. There are no migration files, so
  every statement must be safe to run again on existing data: `create table if not exists`, and
  `alter table ... add column if not exists` for a new column on an existing table.
- A new table holding team data must also be added to `src/features/teams/deleteTeam.ts` (children before
  parents) and to the table list in `tests/delete.test.ts`.

## Tests

Tests in `tests/` run against an in-memory database (`DATA_DIR=memory`). Action tests stub only Next.js and
sign-in; `account.test.ts` uses the real sign-in.

## Spec

Start at [docs/README.md](docs/README.md). `docs/product/permissions.md` wins on access and
`docs/features/roster-and-stats.md` wins on formulas.

Parts of `docs/technical/` and the build plan describe the intended hosted version (row-level security
policies, Supabase live updates, Playwright). Only the Supabase database is in place. The differences are listed in
[README.md](README.md).

Product decisions in `docs/product/decisions.md` are proposed defaults unless marked confirmed.

## Writing

Screen text, comments and docs use plain, short language.

## Design

Dark theme only. Colours are defined in `src/app/globals.css`: purple is us and the main action, blue is
them and links. Use the `.btn`, `.card` and `.input` classes. Tracker buttons are at least 56 px tall, and
colour is never the only signal.
