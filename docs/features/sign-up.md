# Sign-up and passwords

**Status:** built. The site is still private; see [Opening the site](#opening-the-site).

## Summary

- A new owner signs up with a **sign-up code** that you give them.
- Everyone else creates their account when they open an invite or a team's join link.
- Everyone signs in with an email address and a password.
- The app sends no email. Addresses aren't checked, and you make password reset links with a command.
- The hosted site stays private for now. See [Opening the site](#opening-the-site).

### Decided

| Topic | Choice | By |
|---|---|---|
| Where passwords are kept | In our database, salted and hashed | Owner |
| Who can sign up as an owner | People with a code | Owner |
| Email | None for now | Owner |
| Other roles | Covered, through invites and join links | Owner |
| Opening the site | Build now, open later | Owner |

### Not included

Email checking, emailed resets, Google sign-in, two-step sign-in, changing your email address, deleting
your own account, and a screen for managing sign-up codes.

## What changes for each person

| Person | Today | After |
|---|---|---|
| New owner | Types any email, then creates a team | Needs a code. Becomes an owner at sign-up |
| Invited coach, parent or player | Types the invited email | Opens the link, chooses a name and password |
| Someone with a join link | Types any email | Same, then waits for approval as now |
| Someone with an account and no password | Signs in by email | Needs a password link from you, once |
| Sample people (local database only) | Picked from a list | No change |

## Pages

### Sign up: `/sign-up`

Fields: sign-up code, your name, email, password.

1. The code is checked first. Until it's right, the page says nothing about whether an address has an account.
2. In one transaction: create the user and their password, use up the code, then create their club (`client`) and
   ownership (`client_owner`). If any part fails, none of it is saved and the code still works.
3. They are signed in and land on Client Home, which offers **Create a new team**.

The club is named "{name}'s teams", as now. No screen shows that name, so the form doesn't ask for one.

**Already signed in:** the page asks only for a code and adds a club to that account. This is how a coach or
parent becomes an owner of their own club. Someone who already owns a club goes to `/home`.

| Problem | Message |
|---|---|
| Code is wrong, used, cancelled or expired | That code isn't valid. Ask for a new one. |
| Address already has an account | This address already has an account. Sign in first, then enter your code. |
| Password is too short | Use at least 12 characters. |
| Password is too easy to guess | That password is too easy to guess. Choose another. |
| Too many tries | Too many tries. Wait 15 minutes and try again. |

After an error the form keeps the code, name and email. It never sends the password back.

### Sign in: `/sign-in`

- Fields: email and password. It keeps the current `next` behaviour and its `safeNext` check.
- Any failure shows **Email or password is wrong**. An unknown address, an account without a password and a
  wrong password must look the same and take about the same time, so always run one hash, against a dummy if
  needed.
- Links: **I have a sign-up code**, and the text "Forgot your password? Ask whoever gave you access to
  SportNexIQ for a reset link."
- The list of sample people appears only on a local request **and** when `DATABASE_URL` isn't set. The
  `signInAsSample` action makes the same two checks.

### Join: `/join/[code]`

The page must now open without signing in.

| Link | Signed out | Signed in |
|---|---|---|
| Personal invite, address has no account | Name and password. The address is shown and can't be changed. One button creates the account and accepts | As now |
| Personal invite, address has an account | **Sign in to accept** | As now |
| Team join link | Name, email, password, role and player's name. Creates the account and the waiting request. Also offers **I already have an account** | As now |
| No longer valid | "This invite or code is no longer valid." | As now |

**An invite must never set a password on an account that already exists**, even one without a password.
Team Admins can see and copy invite links, so this would let an Admin take over someone else's account.

### Choose a password: `/password/[token]`

Opened from a link you make. Opening the page only shows the form, because link previews also open pages.
Saving the new password uses up the link, signs the person out everywhere and signs them in here.

### My settings: `/settings`

Add **Change password**: current password and new password. It signs out their other devices and keeps this one.

## Who can create a team

Today anyone without a team can create one, and that makes them an owner. This would let someone get around the
sign-up code by using a join link. So:

- `insertTeam` in `src/features/teams/actions.ts` requires an existing `client_owner` row. It no longer creates a club.
- `/teams/new` checks the same thing on the server and sends others to `/`.
- The start page (`src/app/page.tsx`) offers **I have a sign-up code** in place of "create a team".

The Owner column in [permissions](../product/permissions.md) doesn't change. Making a member an Owner of an
existing club also stays as it is.

## Commands for you

Both use `DATABASE_URL` from `.env.local`, so they act on the **shared, live database**. They print the secret
once; only its hash is saved. If the tables don't exist yet, they say to start the app first.

| Command | What it does |
|---|---|
| `npm run signup:code "Jamie, Rockets"` | Makes a code for one owner. Works once, for 14 days. The note says who it's for |
| `npm run signup:code list` | Lists codes by note and state, never the code itself |
| `npm run signup:code cancel <id>` | Cancels an unused code |
| `npm run password:link jamie@example.com` | Makes a link to choose a password. Works once, for 24 hours. Cancels earlier links |

- Codes are 16 random letters and digits, such as `K7QM-3XVT-9HRD-W2PC`, without lookalikes (0/O, 1/I/L).
  Case, spaces and dashes are ignored when typed.
- Links start with `APP_URL` from `.env.local`, or `http://localhost:3000` if it's empty.
- Before sending a reset link, make sure the request really came from that person, for example by calling them.
  Whoever has the link gets the account.

## Passwords

- **Length:** 12 to 128 characters. Any characters, including spaces. No rules about symbols or capitals, and no
  regular forced changes.
- **Refused:** the person's own email or name, "sportnexiq", one repeated character, simple sequences, and a
  list of common passwords kept in the code. Passwords are never sent to an outside checker.
- **Hashing:** salting alone isn't enough, because fast hashes can be guessed by the billion. Use `scrypt` from
  Node's own `node:crypto`, so no new package is needed:
  - a new 16-byte random salt for each password
  - N = 32768, r = 8, p = 3, 32-byte result, `maxmem` 64 MB (Node's default limit is too low)
  - the async version, so other requests aren't held up
  - compared with `timingSafeEqual`
- Each hash took about 0.35 seconds on the development computer. Measure it on Vercel before opening the site.
- **Saved as** `scrypt$32768$8$3$<salt>$<hash>`. Keeping the settings with the hash lets them be raised later; an
  older hash is replaced the next time its owner signs in.
- Normalise with Unicode NFC before hashing, so an accented password works on every device. Never trim it.
- Never write passwords, codes or link tokens to logs, `change_log` or error messages.
- Fields use `autocomplete="new-password"` or `"current-password"`, allow pasting, and have a **Show** button.

## Sessions

The current cookie is signed with a secret kept in `.data/secret`. Vercel has no lasting disk, so that can't work
there, and a signed cookie can't be cancelled after a password reset. Move sessions to the database:

- The cookie holds a random 32-byte token. The database holds only its SHA-256 hash.
- Cookie: `HttpOnly`, `SameSite=Lax`, path `/`, 30 days, and `Secure` unless the request is local.
- Signing out deletes the session row. Changing or resetting a password deletes the person's sessions.
- Expired rows are deleted when someone signs in.
- `getUser` no longer needs `isLocalRequest`. That check stays for the test sign-in only.

Everyone has to sign in once after this change. Stats waiting on a device are kept, because the queue is saved
per user and sends after the same person signs in again.

## Limiting guesses

Counts are kept in the database, because Vercel may run several copies of the app.

| Action | Limit in 15 minutes |
|---|---|
| Sign in, per address typed | 10 failures |
| Sign in, per network address | 30 failures |
| Sign-up code, per network address | 10 failures |
| New account from a join link, per network address | 10 accounts |

- Save the attempt **before** checking the password or code, so sending many at once doesn't get around the limit.
  Remove it if the check passes, except for new accounts.
- Unknown addresses count too, so the limit doesn't reveal which ones exist.
- On Vercel the network address comes from `x-forwarded-for`, which Vercel overwrites, so visitors can't fake it.
  Locally, use `local`.
- Delete attempts after a day. They contain addresses, which are personal information.

## Database

Add to `src/lib/schema.ts`. Every statement is safe to run again, and the block at the end of the schema already
switches on row level security for new tables.

```sql
-- Kept apart from users, because pages load whole users rows.
create table if not exists user_password (
  user_id uuid primary key references users on delete cascade,
  hash text not null,
  changed_at timestamptz not null default now()
);
create table if not exists session (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists session_by_user on session (user_id);
create table if not exists signup_code (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  note text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references users on delete set null,
  revoked_at timestamptz
);
create table if not exists password_link (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table if not exists auth_attempt (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('sign_in_email','sign_in_ip','signup_ip','join_ip')),
  key text not null,
  at timestamptz not null default now()
);
create index if not exists auth_attempt_lookup on auth_attempt (kind, key, at);
```

None of these hold team data, so `deleteTeam.ts` doesn't change.

**Single use.** Codes, invites and links are claimed with one statement, and the work goes ahead only if it
returns a row. Two people sending the same code at the same moment can't both succeed:

```sql
update signup_code set used_at = now()
where code_hash = $1 and used_at is null and revoked_at is null and expires_at > now()
returning id;
```

Invites work the same way. A password link is deleted instead of marked, which has the same effect.

**Addresses** are trimmed, put in lower case and limited to 254 characters before saving or looking up. The
existing unique rule on `users.email` decides if two sign-ups clash.

## Code

| File | Change |
|---|---|
| `src/lib/password.ts` | New. Hash, verify and check password rules. No database or screen code |
| `src/lib/auth.ts` | Database sessions. Remove the signed cookie and `.data/secret` |
| `src/features/account/actions.ts` | New. Sign up, sign in, sign out, choose and change password |
| `src/features/account/server.ts` | New. Create an account, claim a code, limit guesses |
| `src/features/teams/actions.ts` | Move sign-in out. New rule in `insertTeam`. Join with a new account |
| `src/app/sign-up/`, `src/app/password/[token]/` | New pages |
| `src/app/sign-in/`, `join/[code]/`, `settings/`, `teams/new/`, `page.tsx` | As described above |
| `scripts/signup-code.mjs`, `scripts/password-link.mjs` | New commands, connecting the way `db-check.mjs` does |
| `src/server/seed.ts` | Add one sample sign-up code for trying the page. The local database only |
| `next.config.mjs` | `Referrer-Policy: same-origin` for `/join/*` and `/password/*`, whose addresses contain secrets. `no-referrer` would break forms when JavaScript is off |

Don't call `redirect` inside a database transaction: it works by throwing an error, which would undo the work.

## Known limits

- **Addresses aren't checked.** Someone with a code or join link can use an address that isn't theirs. They still
  can't see a team without an invite link or approval, and you can fix the account by hand. Never treat an address
  alone as proof of who someone is.
- **Anyone can lock an address out for 15 minutes** by typing wrong passwords. People already signed in aren't affected.
- **The sign-up page's own limits count per network.** People on one rink's Wi-Fi share a limit of 10 new accounts in
  15 minutes from join links.
- **Resets depend on you.** Add an email service before there are many teams.

## Tests

Use the in-memory database, as the other tests do.

- [x] Sign-up creates the user, password, club and ownership, and lands on `/home`
- [x] A wrong, used, cancelled or expired code creates nothing
- [x] A failed sign-up, such as a taken address, leaves the code usable
- [x] Two sign-ups at once with one code create one account
- [x] A signed-in coach can use a code to start a club and keeps their other team
- [x] Two people with the same password have different hashes
- [x] The sign-in failure message is the same for an unknown address, no password and a wrong password
- [x] The limits apply, and end after 15 minutes
- [x] A password change or reset ends other sessions; signing out ends this one
- [x] A password link works once, and not after 24 hours
- [x] An invite creates an account only for its own address, and never changes an existing account
- [x] Someone who joined by link sees nothing until approved, and can't create a team
- [x] The sample people list and its action are refused when `DATABASE_URL` is set or the request isn't local
- [x] No password hash reaches the browser

They are in `tests/account.test.ts`.

**Done when:** these pass with `npm test` and `npm run typecheck`, and one person has signed up, created a team, and
invited a second person who joined, using only the screens and a code.

## Build order

1. Tables, password code and database sessions
2. Sign-in page, `password:link`, choosing and changing a password
3. Sign-up page, `signup:code` and the new team rule
4. Joining with a new account
5. Update `README.md` and `CLAUDE.md`, which say sign-in has no password

After step 2, run `npm run password:link` for your own address. Your account in Supabase has no password, so the old
way in stops working.

## Opening the site

Today https://sportnexiq.vercel.app shows Vercel's own login before any page of the app. Only people with access to
the Vercel project get past it. That's deliberate, and a new owner couldn't reach `/sign-up` until it's removed.

Do these in order:

1. [x] Everything above is built and tested.
2. [ ] The [privacy steps](../technical/security-and-privacy.md#players-data) are done. Many players are minors, so
   this comes before any real player's details.
3. [ ] Decide whether the live site should have its own database. Today local work shares it.
4. [ ] Set `DATABASE_URL` in Vercel for Production only. Check that `certs/prod-ca-2021.crt` is included in the
   deployed app, and that the number of connections fits Supabase's limit.
5. [ ] With Vercel's login still on, try the hosted site: sign up, create a team, invite someone, track a game.
   Live updates are sent within one copy of the app, so viewers on another copy may wait up to 15 seconds.
6. [ ] Change the **Check the site is private** step in `.github/workflows/deploy.yml`. It fails every deploy to a
   public site. Check instead that `/sign-in` opens and doesn't list sample people.
7. [ ] In Vercel, open the **sportnexiq** project, then **Settings**, then **Deployment Protection**. Under **Vercel
   Authentication**, change **All Deployments** to **Standard Protection**, which is meant to open the live address and
   keep test versions private.
8. [ ] Open the site in a private browser window. If Vercel's login still appears, either add your own domain or turn
   Vercel Authentication off. Turning it off also makes test versions public.

To close the site again, set it back to **All Deployments**.
