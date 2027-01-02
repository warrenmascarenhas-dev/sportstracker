# Roster and stats

## Roster page

A sortable table of players for the chosen season (current by default). On phones, the name and number stay in place while stats scroll sideways.

Columns: Position, Jersey Number, LH/RH, Goals, Assists, Total Points, Plus, Minus, Plus/Minus, Faceoff %, Attendance %.

- Columns follow the [visibility settings](../product/permissions.md#stat-visibility).
- A team can limit parents and players to [their own players' stats](../product/permissions.md#stat-visibility).
- Goalies appear in their own table: games, shots against, goals against, save %, attendance %. For members, this table follows the Goals setting, except attendance.
- Filter by position; search by name or number.
- Selecting a player opens their profile with season totals and a game-by-game list.

**Player fields:** first name, last name, preferred name, jersey number, position (C, LW, RW, D, G), shoots or catches (L/R), optional photo, active or inactive. Two active players can't share a number in the same season.

## Single-game roster view

Selecting a finished game (from Games, recent results, a player's game list or game prep) opens a roster for that game only.

- Lists the players who dressed or recorded a stat, including any who have since left the roster.
- Same columns and visibility rules as the Roster page, without Attendance % and goalie games played.
- Shows the date and final score, with links to the game summary and the season roster.
- A **Faceoffs** section lists each player who took one, with won, lost, drawn and faceoff %, plus a team total. It follows the Faceoff % visibility setting.
- A game that has ended but isn't submitted says its stats aren't in the season totals yet.

## Stat formulas

Season totals include **locked games**, plus any [imported stats](#stats-import-owner-and-admin). A live game shows its own running totals.

| Stat | Formula |
|---|---|
| Goals | Goals for where the player is the scorer |
| Assists | Goals for where the player is the first or second assist |
| Total Points | Goals + Assists |
| Plus | Full-strength or shorthanded goals **for** while the player was on the ice |
| Minus | Goals **against** while on the ice, unless our team was shorthanded |
| Plus/Minus | Plus − Minus, plus any imported single Plus/Minus number |
| Faceoff % | Wins ÷ (Wins + Losses); draws ignored |
| Attendance % | Events attended ÷ events counted |
| Shots for / against | Shots entered + goals |
| Save % | (Shots against − Goals against) ÷ Shots against, per goalie |

Where a percentage has nothing to divide by, show "–", not 0%.

### Goal type and plus/minus

Goal type always describes **our** team's situation.

| Goal | Our situation | Effect on our skaters on the ice |
|---|---|---|
| For | Full strength | +1 |
| For | Powerplay | None |
| For | Shorthanded | +1 |
| Against | Full strength | −1 |
| Against | Powerplay | −1 |
| Against | Shorthanded | None |

Goalies don't receive plus/minus. Shootout goals affect no player stats.

### Attendance %

**Counted:** events that have ended, weren't cancelled, and took place while the player was active on the roster.

**Attended:** the Owner's or Admin's correction if there is one; otherwise a Yes answer. No, Maybe and no answer count as not attended.

## Line stats (Owner, Admin, Coach)

Forward lines and D pairs are shown in separate tables with goals for, goals against and difference.

- A goal counts for a line when all three of its forwards were on the ice, and for a D pair when both were.
- The same players count as the same line across games, in any order or position.
- Totals can be filtered by goal type: all (default), full strength, powerplay, shorthanded.
- Lines and pairs are set for each game; see [live game](live-game.md#1-set-up-the-game).

## Roster import (Owner and Admin)

| Source | How | Phase |
|---|---|---|
| CSV or Excel file | Match columns to fields | 1 |
| Photo, PDF or Word document | An AI service reads the names and numbers | 5 |
| Web link | Fetch the page, then read it the same way | 5 |

Every import ends on a review screen. Nothing is saved until the user confirms. The screen highlights missing fields, duplicate numbers and likely matches with existing players, so re-importing updates players instead of duplicating them.

If the file also has stats columns, the same upload can save them. It works like the [stats import](#stats-import-owner-and-admin), with its own tick box. A row whose stats can't be used still saves the player.

## Stats import (Owner and Admin)

For a team that starts using the app mid-season. A CSV or Excel file gives each player's season totals so far, and they're added to what is tracked here.

- **Columns:** games played, goals, assists, plus, minus, plus/minus, faceoffs won, lost and taken, shots against, saves, goals against. Points and percentages are always calculated, never imported.
- **Pairs:** plus with minus, two of faceoffs won, lost and taken, and goals against with shots against or saves. Half a pair is left out, because it would make a wrong total or percentage.
- **One Plus/Minus number** changes that total only, not the separate Plus and Minus columns.
- **Players** must already be on the season's roster. Rows are matched by name, and by number if the row has no name or two players share one. Anything uncertain is skipped until the user picks a player.
- **Empty cells** count as 0. A row with anything but whole numbers is skipped.
- **Importing again** replaces the stats that are in the new file and keeps the others. It never adds the same file twice.
- **Double counting:** the file must leave out games tracked in the app. The screen says how many are already counted.
- **Removing** takes out all imported stats for the season. Tracked games aren't changed.
- Imported stats are totals only. They don't appear in the game list, single-game view, line stats, team record or attendance.
- They follow the same visibility rules as tracked stats. Imports and removals are written to the change log.

## Acceptance checks

- Goal for, full strength, five skaters selected: each gets +1, the scorer gets one goal, and shots for goes up by one.
- Goal against while shorthanded: nobody gets a minus, and the goalie gets one shot and one goal against.
- 6 wins, 4 losses and 2 draws gives 60%.
- Correcting a locked game updates the affected season totals.
