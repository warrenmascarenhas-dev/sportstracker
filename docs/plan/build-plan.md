# Build plan

Each phase ends with something a real team could try. Finish and test one before starting the next.

## Phase 0: Setup

- Install Node.js (LTS) and Docker Desktop
- Create the Next.js project, local Supabase, tests and automatic checks on each change
- Create a sample team with made-up players
- Set up a private preview site

**Done when:** a small change passes its checks and appears on the preview site.

## Phase 1: Teams and roster

- Sign-in, Client Home, create team, seasons
- Roles, permissions module and database access rules
- Email invites, invite codes, approvals, parent and player links
- Roster by hand and from CSV or Excel; stat visibility settings
- Basic Team Page

**Done when:**
- An Owner can create a team, import a roster and invite one person in every role.
- Every row of the permissions table that applies so far has a passing test.

## Phase 2: Schedule and attendance

- Events by hand, Month and List views
- Calendar link import, review and hourly updates; opponents
- Attendance answers, corrections and Attendance %
- Email notifications and the three switches

**Done when:** a team can run a full week of events, and importing its schedule twice creates no duplicates.

## Phase 3: Live game

Build in this order:

1. Stats engine and its tests, before any screens
2. Game setup: lineup, starting goalie, trackers
3. Shots, with offline queue and undo; the simplest screen proves the sync design
4. Goals, periods and penalties
5. Faceoffs
6. Game page with live updates
7. Game notes, ending and locking, corrections

**Done when:**
- Three people track a complete practice game on real phones, including at least ten minutes without signal, and the totals match a paper scoresheet.
- All tests in [live sync](../technical/live-sync.md#tests-that-must-pass) pass.

## Phase 4: Stats and insights

- Season totals, player profiles, goalie stats, line stats
- Team record and previous games
- Advanced dashboard and momentum chart
- Game prep, highlights and past notes

**Done when:** season totals match a hand calculation over at least three games, including one corrected after locking.

## Phase 5: Extras

- Push notifications
- Roster import from photos, PDF, Word documents and web links

**Done when:** notifications arrive on an iPhone and an Android phone, and an imported photo can be corrected before saving.

## Before launch

- [ ] Open questions in [decisions](../product/decisions.md#open-questions) answered
- [ ] Privacy steps in [security and privacy](../technical/security-and-privacy.md#players-data) complete
- [ ] Backup restore tested
- [ ] Accessibility checked with a keyboard and a screen reader
- [ ] Used by one real team for several games

## Biggest risks

| Risk | How the plan deals with it |
|---|---|
| Stats lost to poor signal | Offline queue is built with the first tracking screen and tested at a rink |
| Entry is too slow during play | Try early screens with a real volunteer; allow goals to be finished later |
| Schedule website has no calendar link | Check the team's website before Phase 2; manual entry always works |
| Private or hidden data is exposed | Access tests in every phase; hidden stats removed on the server |
| Goals are counted twice as shots | Goals add the shot automatically, with a clear message to the shot tracker |
