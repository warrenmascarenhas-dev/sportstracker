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

Then open http://localhost:3000 and pick one of the sample people to sign in as. To try the sign-up page, use the
sample code `TEST-TEST-TEST-TEST`, which works once. `npm run reset` brings it back.

The sample people and sample code exist only in the local database, when `DATABASE_URL` isn't set.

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

The app changes that address to the **Transaction pooler** (port 6543) by itself, because the Session pooler allows only
15 connections in total. The commands in `scripts/` use the address as it is.

The tables are created the first time the app starts. No sample data is added, so make yourself a sign-up code
(below), open http://localhost:3000/sign-up and create a team. Data already in `.data/` is not copied.

Because the database is shared, anything changed or deleted on this computer is changed in production.
`npm test` and `npm run reset` never touch it.

## Accounts and passwords

The app only emails invites, so you make codes and password links with these commands and send them yourself. They act on the
shared database, so start the app once first. Each code or link is shown once.

| Command | What it does |
|---|---|
| `npm run signup:code "Jamie, Rockets"` | Makes a code for one new owner. Works once, for 14 days |
| `npm run signup:code list` | Lists the codes made so far and whether they were used |
| `npm run signup:code cancel <id>` | Cancels an unused code |
| `npm run password:link jamie@example.com` | Makes a link to choose a new password. Works once, for 24 hours |

- **Coaches, parents and players** don't need a code. They create an account from their invite or the team's join link.
- **An account from before passwords** needs a password link once.
- Before sending a password link, check that the request really came from that person. Whoever has it gets the account.
- Links start with `APP_URL` from `.env.local`, or http://localhost:3000 if it's empty.

## Invite emails

Invites are sent through [Resend](https://resend.com) from `invites@sportnexiq.com`. The domain's DNS records are in Vercel.
`RESEND_API_KEY` is set in Vercel for Production only. Without it, as on this computer, the app shows each link to copy
instead. Links point to `APP_URL`, or https://www.sportnexiq.com on Vercel if that's empty.

Resend's free plan allows 100 emails a day across all clubs. Bounced emails are listed in Resend.

How accounts work, and the steps before opening the site, are in [the sign-up spec](docs/features/sign-up.md).

## Deploying to Vercel

Every push to `main` runs `.github/workflows/deploy.yml`: the tests and type check, then a deploy to
https://sportnexiq.vercel.app. If a check fails, nothing is deployed.

- **The site is public**, at that address and https://www.sportnexiq.com. Vercel's own login guards every other deployment
  address (Vercel Authentication, Standard Protection). The workflow checks both.
- **It uses the shared Supabase database.** `DATABASE_URL` is set in Vercel for Production only.
- **No token is stored in GitHub.** Vercel trusts this repository's `main` branch through the OIDC policy
  `sportnexiq-deploy-from-main`. Renaming or moving the repository breaks it until the policy is updated.

## Before real teams use it

Do not enter real players' details until the steps in
[Opening the site](docs/features/sign-up.md#opening-the-site) are done. They include the privacy steps for minors.

Differences from the spec:

| Spec | Here |
|---|---|
| Supabase database | Supabase, or PostgreSQL inside the app (PGlite) if none is set |
| Access enforced by the server and database rules | Server only; the database refuses Supabase's web API |
| Reminder emails, push notifications | Not sent. Invites are emailed |
| Roster import from CSV, Excel, photos, PDFs, web links | CSV and Excel only |
| Live updates through Supabase Realtime | Sent by the app itself |

Also not built yet: player photos, exporting or deleting one player's data, merging duplicate opponents,
and a history of role changes.
