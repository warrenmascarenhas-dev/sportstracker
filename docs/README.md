# SportNexIQ: web app spec

A web app for running a sports team: roster, schedule, attendance and live game stats. Hockey is the first sport. Baseball, soccer and basketball appear as "coming soon".

This spec is based on the December 2026 product notes and the flow diagram in [Tracker.drawio.html](../Tracker.drawio.html).

## Where to start

- **To check that this is the right product:** read [overview](product/overview.md), then [decisions](product/decisions.md).
- **To build it:** read [architecture](technical/architecture.md), then follow the [build plan](plan/build-plan.md).

## Contents

| Folder | Document | Covers |
|---|---|---|
| product | [overview.md](product/overview.md) | Who it is for, what is in scope, terms used |
| product | [pages.md](product/pages.md) | Every page, its address and who can open it |
| product | [permissions.md](product/permissions.md) | What each role can see and do |
| product | [decisions.md](product/decisions.md) | Gaps and conflicts in the notes, the choice made for each, open questions |
| features | [teams.md](features/teams.md) | Client Home, creating a team, invites, settings |
| features | [sign-up.md](features/sign-up.md) | Owner sign-up, passwords, sessions, opening the site |
| features | [roster-and-stats.md](features/roster-and-stats.md) | Roster, stat formulas, line stats, roster import |
| features | [schedule-and-attendance.md](features/schedule-and-attendance.md) | Calendar, imported schedules, attendance, notifications |
| features | [live-game.md](features/live-game.md) | Lineups, goals, shots, faceoffs, penalties, dashboard, locking |
| features | [team-page.md](features/team-page.md) | Team record, previous games, game prep, highlights |
| technical | [architecture.md](technical/architecture.md) | Technology choices and how the parts fit together |
| technical | [data-model.md](technical/data-model.md) | Database tables and rules |
| technical | [live-sync.md](technical/live-sync.md) | Real-time updates, working offline, undo |
| technical | [security-and-privacy.md](technical/security-and-privacy.md) | Access enforcement and protecting minors' data |
| plan | [build-plan.md](plan/build-plan.md) | Build phases, and what "done" means for each |

If two documents disagree, `permissions.md` wins on access and `roster-and-stats.md` wins on formulas.
