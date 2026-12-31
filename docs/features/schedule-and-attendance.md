# Schedule, attendance and notifications

## Events

**Types:** Game, Practice, Team Event, Team Gym Session, Other.

**Fields:** type, title, date, start time, end time, location, notes. Games also have an opponent and Home or Away.

The calendar has a **Month view** and a **List view**, with a filter by type. Phones open in List view. Times are stored in UTC and shown in the team's time zone.

Cancelling an event keeps it visible and marked as cancelled. An event with stats can be cancelled but not deleted.

## Linked schedule

Owner or Admin pastes the calendar (iCal) link from the team's website. The app checks it every hour, and on request.

1. Before the first import, a preview shows the events found and how each will be classified.
2. Type, opponent and Home/Away are worked out from the title: "vs Hawks" is a home game, "@ Hawks" is away. Anything unclear is marked **Needs review**.
3. Later checks update changed events rather than adding copies.
4. Fields edited by hand are not overwritten.
5. An event that disappears from the source is marked cancelled, never deleted.
6. If a check fails, existing events stay, and settings show the error and the last successful update.

Websites without a calendar link are not supported at first. Their events can be entered by hand.

### Opponents

Each game links to a saved opponent, since game prep depends on recognizing the same team again. New names suggest close matches, and Owner or Admin can merge duplicates such as "Hawks" and "Hawks U13".

## Attendance

- Each player answers **Yes, No or Maybe**, with an optional short note. Until then they show as "No answer".
- Parents answer for linked children, players for themselves, Owner and Admin for anyone.
- Parents and players can change an answer until the event starts.
- Everyone sees the answers and totals. Notes are visible only to Owner, Admin, Coach and that player's own family.
- After the event starts, Owner and Admin can mark each player as attended or absent. This overrides the answer in [Attendance %](roster-and-stats.md#attendance-).

## Notifications

Each user has three switches, all **on** by default:

| Switch | Covers |
|---|---|
| Practice | Practices |
| Game | Games, including "game started" and "final score" |
| Events | Team events, gym sessions and other |

Notifications are sent when an event is added, changed or cancelled, and 24 hours before it starts if there's no answer yet. Changes from one schedule update are combined into a single message.

They go by email, and by push where the user has allowed it. On iPhone and iPad, push works only after the app is added to the home screen, so the app explains how.

## Acceptance checks

- Importing the same link twice creates no duplicates.
- A location edited by hand is still there after the next update.
- A parent can't answer for a child they aren't linked to.
- Importing 40 events sends one notification per person, not 40.
