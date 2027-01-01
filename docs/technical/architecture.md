# Architecture

## Technology choices

| Need | Choice | Why |
|---|---|---|
| Web app and server code | Next.js (App Router) with TypeScript | Pages and server code in one project and one language |
| Styling | Tailwind CSS | Quick to build consistent, phone-first screens |
| Database, files, live updates | Supabase (PostgreSQL) | One service covers all three; access rules live in the database |
| Sign-in | Built into the app: email and password | See [sign-up](../features/sign-up.md) |
| Offline storage | IndexedDB, through Dexie | Keeps unsent stats safe if the browser closes |
| Installable app and push | Web app manifest, service worker, Web Push | Home screen icon and notifications without app stores |
| Input checks | Zod | The same rules on the device and the server |
| Email | A transactional email provider (choose in Phase 1) | Invites and notifications |
| Hosting | Vercel | Built for Next.js; separate preview for each change |
| Tests | Vitest, Playwright, pgTAP | Formulas, full user flows, database access rules |

Confirm current versions, prices and free-tier limits before setting up accounts.

## How the parts fit

```mermaid
flowchart TB
    device["Web app on phone or computer<br/>Saves game stats offline first"]
    server["App server (Next.js)<br/>Permissions, stats, scheduled jobs"]
    notify["Email and push<br/>Invites, reminders"]
    calendar["Team calendar<br/>Schedule import"]

    subgraph supabase["Supabase"]
        live["Live updates"]
        db[("Database")]
    end

    device <--> server
    server --> notify
    calendar --> server
    server <--> supabase
    live --> device
```

Phase 5 adds one more outside service: an AI reader for importing rosters from photos and documents.

## Main design rules

1. **Games are a list of events.** Goals, shots, faceoffs and so on are saved as individual records. Totals are calculated from them, never typed in or stored as the only copy. This makes undo, corrections and late entries reliable.
2. **One stats engine.** All formulas live in one TypeScript module with no database or screen code. The phone uses it for live totals and the server uses it for official ones, so they can't disagree.
3. **Access is enforced on the server and in the database.** Screens hide what isn't allowed, but are never the only protection.
4. **Sport-specific code stays together.** Hockey's positions, stats, events and formulas live in one folder. Teams, schedule, attendance and permissions know nothing about hockey. No generic multi-sport system is built until a second sport is needed.

## Project layout

```
src/
  app/                 pages and API routes
  features/            teams, roster, schedule, attendance, games
  sports/hockey/       stats engine, event types, entry screens
  lib/                 database access, sign-in, permissions, offline queue
supabase/
  migrations/          database structure and access rules
  tests/               access rule tests
  seed.sql             made-up sample team
tests/e2e/             full user flow tests
docs/                  this spec
```

## Environments

- **Local:** Supabase running locally in Docker, with made-up data
- **Preview:** one per change, using a separate test database
- **Production:** real data, with automatic backups; practice a restore before launch

Real player data is never copied out of production.

## Quality targets

- A tap on a stat button responds within 100 ms, with or without signal.
- Online users see a new stat within about 2 seconds.
- Main pages are usable within 3 seconds on an average phone over 4G.
- Works in current versions of Safari on iPhone, Chrome, Edge and Firefox.
- Meets WCAG 2.2 AA; tracker buttons are at least 56 px tall. Colour is never the only signal.
