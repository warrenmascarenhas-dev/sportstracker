# Data model

PostgreSQL. Every table has a `uuid` id and `created_at`. Every team-owned table also has `team_id`, directly or copied from its parent, so access rules stay simple.

## Overview

```
client ─< team ─< season ─< roster_entry >─ player
             ├─< membership ─< membership_player >─ player
             ├─< opponent
             └─< event ─< attendance >─ player
                   └── game ─< lineup_unit ─< lineup_slot >─ player
                         ├─< tracker_assignment
                         ├─< game_event ─< game_event_player >─ player
                         ├─< game_note
                         └─< player_game_stats >─ player
```

## People and teams

| Table | Main fields |
|---|---|
| `client` | name |
| `client_owner` | client, user |
| `team` | client, name, sport, time_zone, own_stats_only, archived_at |
| `team_logo` | team, version, type, data |
| `season` | team, name, starts_on, ends_on |
| `profile` | user, display_name, notification switches |
| `user_password`, `session`, `signup_code`, `password_link`, `auth_attempt` | See [sign-up](../features/sign-up.md#database) |
| `membership` | team, user, roles (list), status: pending / active / removed |
| `membership_player` | membership, player, relationship: self / parent |
| `invite` | team, kind: email / code, email, roles, token_hash, expires_at, used_at, revoked_at, emailed_at |
| `invite_player` | invite, player, relationship: self or parent |
| `stat_visibility` | team, stat_key, visible |

## Roster

| Table | Main fields |
|---|---|
| `player` | team, first_name, last_name, preferred_name, shoots, photo_path |
| `roster_entry` | season, player, jersey_number, position, active_from, active_to |

Jersey numbers are unique among active entries in a season.

## Schedule

| Table | Main fields |
|---|---|
| `calendar_source` | team, url, last_checked_at, last_success_at, last_error |
| `event` | team, season, type, title, starts_at, ends_at, location, notes, status, source, external_uid, edited_fields, needs_review |
| `opponent` | team, name, aliases |
| `attendance` | event, player, answer: yes / no / maybe, note, answered_by, actual: attended / absent, corrected_by |

- `source` with `external_uid` is unique, which prevents duplicate imports. Repeating events also include the occurrence date.
- `edited_fields` lists fields changed by hand, which imports then leave alone.
- One `attendance` record per event and player.

## Games

| Table | Main fields |
|---|---|
| `game` | event, opponent, home_away, stage, started_at, ended_at, locked_at, locked_by, decided_by: regulation / overtime / shootout, shootout_winner |
| `tracker_assignment` | game, stat: goals / shots / faceoffs, user |
| `lineup_unit` | game, kind: forward_line / d_pair / other / goalies, number, valid_from, valid_to |
| `lineup_slot` | unit, player, position |
| `game_event` | see below |
| `game_event_player` | game_event, player, role: scorer / assist_1 / assist_2 / on_ice / faceoff / penalized |
| `game_note` | game, author, body, edited_at |
| `player_game_stats` | game, player, all calculated stats |
| `imported_stats` | season, player, stats, imported_by, imported_at. Season totals from a file, added to tracked totals |
| `change_log` | team, game, user, action, reason, before, after |

### `game_event`

| Field | Notes |
|---|---|
| `id` | Created on the device, so sending twice can't create a duplicate |
| `type` | goal, shot, faceoff, penalty, goalie_change, period_start, period_end |
| `side` | us / them, where it applies |
| `occurred_at` | When it was tapped, adjusted for a wrong device clock |
| `received_at` | When the server got it |
| `recorded_by` | User |
| `strength` | full / powerplay / shorthanded; goals only |
| `details` | Type-specific, checked by Zod: faceoff location and outcome, penalty minutes, new goalie |
| `period_override` | Set only by a correction |
| `needs_details` | A goal saved with details missing |
| `voided_at`, `voided_by` | Set by undo; the record is kept |

**Worked out, not stored:**
- **Period:** from the latest `period_start` before the event, unless overridden
- **Goalie:** from the latest `goalie_change` before the event; the starting goalie is recorded as the first one
- **Shots:** shot events plus goal events

Because of this, entries that arrive late still land in the correct period and with the correct goalie.

## Calculated stats

`player_game_stats` is a saved copy of the stats engine's output. It's written when a game is locked, and rewritten after each correction in the same transaction. Season totals add up these records. Percentages are calculated from the totals, never by averaging games.

Attendance % is calculated from `attendance` and `event`, not from games.

## Deletion

- Deleting a team removes all of its rows in one transaction and adds a `team_deletion` row (team, client, name, who, when).
- Players with stats become inactive instead of being deleted.
- A privacy deletion request removes the player's name, photo, notes and links, leaving an anonymous record so team totals stay correct.
