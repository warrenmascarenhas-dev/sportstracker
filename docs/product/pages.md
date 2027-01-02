# Pages

"All" means every member of that team. No team page is visible to the public.

| Page | Address | Who can open it |
|---|---|---|
| Sign in | `/sign-in` | Anyone |
| Sign up as an owner | `/sign-up` | Anyone; needs a sign-up code |
| Choose a password | `/password/[token]` | Anyone with the link |
| Accept invite | `/join/[code]` | Anyone with the code |
| Client Home | `/home` | Owner |
| Create team | `/teams/new` | Owner |
| Team Page | `/t/[team]` | All |
| Roster and stats | `/t/[team]/roster` | All, limited by stat visibility |
| Player profile | `/t/[team]/players/[player]` | All, limited by stat visibility |
| Line stats | `/t/[team]/lines` | Owner, Admin, Coach |
| Calendar and attendance | `/t/[team]/calendar` | All |
| Event details | `/t/[team]/events/[event]` | All |
| Previous games | `/t/[team]/games` | All |
| Game (live or final) | `/t/[team]/games/[game]` | All |
| Game setup and lineup | `/t/[team]/games/[game]/setup` | Owner, Admin, Coach |
| Track goals | `/t/[team]/games/[game]/goals` | Owner, Admin, assigned Contributor |
| Track shots | `/t/[team]/games/[game]/shots` | Owner, Admin, assigned Contributor |
| Track faceoffs | `/t/[team]/games/[game]/faceoffs` | Owner, Admin, assigned Contributor |
| Game notes | `/t/[team]/games/[game]/notes` | Owner, Admin, Coach |
| Advanced dashboard | `/t/[team]/games/[game]/dashboard` | Owner, Admin, Coach |
| Game prep | `/t/[team]/prep` | All; past notes for Owner, Admin, Coach only |
| Team settings | `/t/[team]/settings` | Owner, Admin |
| My settings | `/settings` | Each user, for themselves |

## Navigation

After signing in:

- An Owner lands on Client Home.
- Someone on one team lands on that Team Page.
- Someone on several teams, who is not an Owner, gets a simple team list.

Someone who can open more than one team gets a drop-down on the team's name, to switch between them. It lists the teams they own or have been let into, but not archived teams or ones they're waiting to join. Switching from Roster, Calendar or Games opens the same page for the other team; from anywhere else it opens that team's Home. **All teams** goes back to Client Home or the team list.

Inside a team, phones and tablets show a bar with **Home, Roster, Calendar, Games** that stays at the bottom, whichever way up they're held. Owners and Admins also get **Settings**. Computers show the same links as tabs in the header. **My settings** keeps the menu of the team it was opened from. Client Home, the team list and **Create a team** have no menu, because they aren't part of one team. While a game is live, a banner on every team page links to it.

## Changes from the flow diagram

The diagram had no route from Team Home to Game Tracker. Users now reach a game from the Upcoming Game card, the live banner, the calendar or the Games list. The one-way arrows from goals, shots, faceoffs and notes are treated as data feeding into the game.
