# Sports Tracker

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

Data is kept in `.data/`, which is not committed.

## This is a local version

Do not put it on the internet or enter real players' details: **sign-in has no password.**
It only answers on this computer.

Differences from the spec:

| Spec | Here |
|---|---|
| Supabase database | PostgreSQL running inside the app (PGlite) |
| Email link or Google sign-in | Pick a name or type an email |
| Access enforced by the server and database rules | Server only |
| Invite and reminder emails, push notifications | Not sent; invite links are shown to copy |
| Roster import from CSV, Excel, photos, PDFs, web links | CSV and Excel only |
| Live updates through Supabase Realtime | Sent by the app itself |

Also not built yet: player photos, exporting or deleting one player's data, merging duplicate opponents,
resending invites, and a history of role changes.
