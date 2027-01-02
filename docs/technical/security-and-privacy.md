# Security and privacy

## Enforcing access

Two layers, both required:

1. **Server API:** checks the role for each action through one shared permissions module that mirrors [permissions.md](../product/permissions.md).
2. **Database row-level security:** on for every table, denying by default. Someone calling the database directly still gets only what they're allowed.

### Hidden stats

Row-level security controls rows, not individual stats. So:

- Contributors, Parents and Players can't read `player_game_stats`, detailed game events or roster totals directly.
- They get stats from a server function that removes hidden ones first.
- The same applies to exports, highlights, notifications and the follower feed.

### Access tests

For each table and role, tests confirm what's allowed and what's refused, including:

- A member of one team can't read anything from another, even with a known id.
- A pending member can't read team data.
- A Contributor can't record a stat they aren't assigned to.
- A Parent can't answer attendance for another family's child.
- A Coach can't change roles or lock a game.

## Sign-in and invites

- Sign in with an email address and password. Only a salted, slow hash of the password is stored; see [sign-up](../features/sign-up.md).
- Email invites work once, expire after 14 days, and only for the invited address.
- Only a hash of each invite link is stored. An emailed link isn't shown to the person who sent it.
- Resend sends the emails, so it holds each address, the team name, the role and the link. Players' names are never in them. The privacy policy must name it.
- Code attempts are rate-limited, and code users need approval.

## Players' data

Many players will be minors. The app should hold as little about them as possible.

- **Not collected:** birth date, home address, phone number, health information. Free-text notes carry a reminder not to include medical details.
- Photos are optional, stored privately and opened through short-lived links.
- Team pages are private and hidden from search engines.
- Players don't need accounts. For younger players, the parent's account is used.
- No advertising or cross-site tracking. Logs and error reports exclude names, emails and notes.
- Owner or Admin can export or delete a player's data on a family's request.

**Before real player data is entered:** find out which children's privacy laws apply where the players live (for example COPPA in the United States or PIPEDA in Canada), write a privacy policy, decide how parental consent is recorded, and choose the hosting region. Get legal advice before offering this to paying customers. This document isn't legal advice.

## Outside content

- **Calendar and roster links:** the server fetches only public web addresses. It blocks private network addresses, including after redirects, and limits size and time.
- **Uploads:** type and size are checked, and files are stored privately. Team logos are checked by their contents, can't be SVG, and open only for team members. Import files are deleted after 30 days.
- **AI roster reading:** the file is sent to an outside service. The app says so first, uses a provider whose terms exclude training on the data, and treats the result as unverified until a person reviews it.
- Notes and imported text are always displayed as plain text.

## Operations

- Secrets are kept in the hosting service's settings, never in the repository.
- Daily backups, with a tested restore.
- Role changes, locked game corrections, exports and deletions are recorded in the change log.
