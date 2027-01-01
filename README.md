# SportNexIQ

A web app for running a hockey team: roster, schedule, attendance and live game stats.
The full spec is in [docs](docs/README.md).

## Run it on this computer

Needs Node.js 22.12 or newer.

```powershell
npm install
```

```powershell
npm run build
```

```powershell
npm start
```

Then open http://localhost:3000 and pick one of the sample people to sign in as.

| Command | What it does |
|---|---|
| `npm run dev` | Run with live reloading while changing code (offline use is off in this mode) |
| `npm test` | Run the tests |
| `npm run typecheck` | Check types |
| `npm run reset` | Delete the local data; sample data returns on the next start. Stop the app first |

Without Supabase set up, data is kept in `.data/`, which is not committed.

## Use the Supabase database

One Supabase project holds the data for both this computer and, later, production.

1. In Supabase, press **Connect** and copy the **Session pooler** address.
2. Put it in `.env.local` as `DATABASE_URL` (see `.env.example`), with the database password.
3. Under **Database Settings**, then **SSL Configuration**, download the certificate and save it as `certs/prod-ca-2021.crt`.
4. Check the connection:

```powershell
npm run db:check
```

The tables are created the first time the app starts. No sample data is added, so sign in with your own
email and create a team. Data already in `.data/` is not copied.

Because the database is shared, anything changed or deleted on this computer is changed in production.
`npm test` and `npm run reset` never touch it.

## This is a local version

Do not put it on the internet or enter real players' details: **sign-in has no password.**
It only answers on this computer.

Differences from the spec:

| Spec | Here |
|---|---|
| Supabase database | Supabase, or PostgreSQL inside the app (PGlite) if none is set |
| Email link or Google sign-in | Pick a name or type an email |
| Access enforced by the server and database rules | Server only; the database refuses Supabase's web API |
| Invite and reminder emails, push notifications | Not sent; invite links are shown to copy |
| Roster import from CSV, Excel, photos, PDFs, web links | CSV and Excel only |
| Live updates through Supabase Realtime | Sent by the app itself |

Also not built yet: player photos, exporting or deleting one player's data, merging duplicate opponents,
resending invites, and a history of role changes.
