# Decisions and open questions

The product notes left some gaps and contained a few conflicts. This page records the choice used throughout the spec. **These are proposed defaults, not confirmed by the owner, unless marked confirmed.**

## Decisions

| # | Topic | Issue in the notes | Choice in this spec |
|---|---|---|---|
| 1 | Platform | Not stated | Web app (**confirmed**), installable to a phone's home screen |
| 2 | Assists | On the roster, but never collected | Goal entry has up to two optional assists |
| 3 | Powerplay opportunities | On the dashboard, but nothing records penalties | A short penalty entry on the Goals page |
| 4 | Plus/minus | No formula given | Standard rule: powerplay goals don't count, all others do |
| 5 | Goals and shots | Not linked | Every goal also counts as a shot automatically |
| 6 | Goalie stats | Shots tracked per goalie, no goalie stats listed | Add shots against, goals against and save % |
| 7 | Attendance % | Yes/No/Maybe shows intent, not who came | Yes counts as attended unless Owner or Admin corrects it |
| 8 | Faceoff "Draw" | Effect on faceoff % not stated | Recorded, but left out of the percentage |
| 9 | Creating teams | "Owner/Admin" creates, yet Admin can't | Owner only |
| 10 | Stat visibility | Owner and Admin, but on an Owner-only page | Both, in team settings, linked from Client Home |
| 11 | Starting a game | Coach included in one place, not another | Owner, Admin and Coach |
| 12 | Assigning trackers | Under a step Coaches can do, but "assigned by Owner or Admin" | Owner and Admin only |
| 13 | Coach on Team Page | Not listed | View everything, write notes, set lineups |
| 14 | Player permissions | Text copied from Parent | Own profile and own attendance only |
| 15 | Owner and attendance | Only Admin listed for "Edit All" | Owner and Admin |
| 16 | Joining by code | Not stated who gets in | Owner or Admin approves each person |
| 17 | Seasons | "Season record" mentioned, no season defined | Stats, rosters and records belong to a season |
| 18 | When stats become official | "Lock in" at game end | Season totals include locked games only |
| 19 | Undo with several trackers | "Most recent stat" is ambiguous | Undoes the most recent entry *you* made on that page |
| 20 | Shootouts | Not mentioned | Record the winner only; no player stats |
| 21 | Default visibility | Not stated | Plus/minus, faceoff % and attendance % start hidden from members |
| 22 | Ending periods (**confirmed**) | No separate "start period" step wanted | Period 1 end, Period 2 end, then Game ended or OT |
| 23 | After Game ended (**confirmed**) | What stays open | Only Game notes, with Submit and close to finish |
| 24 | Who closes, and mistakes | Not stated | Owner or Admin submits; they can still correct stats with a reason |
| 25 | Sign-in (**confirmed**) | Not stated | Email and password, kept in our database. See [sign-up](../features/sign-up.md) |
| 26 | Who can become an owner (**confirmed**) | Not stated | People given a sign-up code. Everyone else joins by invite or join link |
| 27 | Email checking and resets (**confirmed**) | Not stated | None for now; reset links are made with a command |

## Open questions

None of these blocks Phase 1.

| Question | Needed before | Assumed for now |
|---|---|---|
| Is penalty entry wanted in the first version? | Phase 3 | Yes, in the short form described |
| Is this for one team first, or for paying customers from the start? | Launch | One team first; the design already keeps clients separate |
| Which website holds the team schedule? | Phase 2 | It offers a calendar (iCal) link |
| What age are the players, and where do they live? | Real player data is entered | Some are under 13, so strict privacy rules apply |
| What is the product name? | Launch | "SportNexIQ" |
| How does the league record overtime losses? | Phase 4 | Wins, losses, ties and overtime losses |
