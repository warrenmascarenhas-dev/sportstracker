# Client Home, teams and invites

## Client Home (Owner only)

- A card for each team: name, sport, current record, next event, and a link to its Team Page
- **Manage team stats** on each card, opening that team's stat visibility settings
- **Create a new team**
- Other teams the Owner is on without owning them, such as one they coach

## Create a team

1. **Sport:** Hockey can be selected. Baseball, Soccer and Basketball are shown as "Coming soon" and disabled.
2. **Team name**, time zone, and season name with start and end dates.
3. **Invite people** (can be skipped): paste or upload email addresses, or generate an invite code.

**Roster spreadsheet.** The create page also takes an optional Excel (.xlsx) or CSV file, so the roster is added with the team. The Owner checks the column matching and a preview first. If there are columns headed "email", each is marked as a parent's or the player's (or left out), and an option emails an invite to every address. A link that couldn't be emailed is shown once with **Email** (opens a written message in the Owner's mail app) and **Copy link**. Accepting it also links the person to their players.
4. **Schedule** (can be skipped): paste a calendar link, or add events by hand later.

The team exists after step 2. Leaving during step 3 or 4 loses nothing.

## Invites

**By email**
- Paste a list or upload a CSV, and choose a role for the group.
- Each address gets a personal link that works once and expires after 14 days.
- The app emails the link through Resend, from `invites@sportnexiq.com`. The email names the team and role, never a player.
- If an email can't be sent, or email isn't set up, the link is shown once to copy.
- The list shows each invite as emailed, not emailed, accepted or expired, with **Send again** and **Cancel**. Sending again makes a new link and stops the old one.
- "Emailed" means Resend accepted it. Bounced emails are listed in Resend, not in the app.
- In 24 hours a club can send 100 invite emails, and 3 to the same address.
- Duplicate and invalid addresses are left out.

**By code**
- One shareable code and link per team. It can be replaced or switched off.
- Someone using it chooses Parent, Player or Contributor and says which player they are or are linked to.
- They see nothing about the team until an Owner or Admin approves them.
- A code can never grant Owner, Admin or Coach.

**Linking parents and players**
- A parent can be linked to several players, and a player to several parents.
- A player doesn't need an account. Parents can do everything for them.

## Team settings (Owner and Admin)

- Team name, logo, time zone, seasons
- Members: approve, change roles, link to players, remove
- Stat visibility: which stats members see, and whether parents and players see the whole team's or only their own player's
- Schedule link: last update time, errors, refresh now
- Archive team (Owner only): hides the team and keeps its history

**Save all changes**, at the bottom of the page, saves every edit to members, stat visibility, and team name and time zone together. If one is invalid, none are saved. It doesn't approve waiting members; each section's own button still works.

**Delete a team (Owner only):** on the Owner's **My settings** page, which also lists archived teams. The Owner types the team's name to confirm. It permanently removes the roster, schedule, games, stats, notes, logo and invites. People keep their accounts, and only the team's name, who deleted it and when are recorded.

**Team logo:** shown beside the team name on every team page and on Client Home. An Owner selects it there, or in settings, to add or change it. For everyone else it's a link to the team's Home page, with the SportNexIQ logo if the team has none; Admins change it in settings. Settings also has **Remove logo**. PNG, JPG or WebP; the picture is shrunk before it's sent.

Removing a member removes their access at once, but keeps the stats and notes they entered.

## Acceptance checks

- An Admin can't create a team, even by opening the address directly.
- Someone with an unapproved code sees only a "waiting for approval" page.
- Turning off a stat removes it for a Parent on their next page load.
