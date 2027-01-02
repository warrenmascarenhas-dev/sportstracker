# Permissions

Roles are given per team. The Owner role applies to every team the client owns.

**Y** = allowed, **–** = not allowed, **Own** = only for themselves or their linked child.

| Action | Owner | Admin | Coach | Contributor | Parent | Player |
|---|---|---|---|---|---|---|
| **Teams** | | | | | | |
| Create, archive or delete a team | Y | – | – | – | – | – |
| Edit team settings, logo and seasons | Y | Y | – | – | – | – |
| Invite people, approve them, change roles | Y | Y | – | – | – | – |
| Make someone an Owner | Y | – | – | – | – | – |
| Choose which stats members see | Y | Y | – | – | – | – |
| **Roster** | | | | | | |
| View roster | Y | Y | Y | Y | Y | Y |
| See every stat, whatever the visibility settings | Y | Y | Y | – | – | – |
| Add, edit, import or remove players | Y | Y | – | – | – | – |
| Import or remove season stats | Y | Y | – | – | – | – |
| Edit a player profile (photo, preferred name) | Y | Y | – | – | Own | Own |
| **Schedule and attendance** | | | | | | |
| View calendar and attendance | Y | Y | Y | Y | Y | Y |
| Create, edit or import events | Y | Y | – | – | – | – |
| Answer Yes, No or Maybe | Y | Y | – | – | Own | Own |
| Correct who actually attended | Y | Y | – | – | – | – |
| **Games** | | | | | | |
| Follow live game, view previous games | Y | Y | Y | Y | Y | Y |
| Set lineup and start tracking | Y | Y | Y | – | – | – |
| Cancel a start made by accident | Y | Y | – | – | – | – |
| Assign trackers | Y | Y | – | – | – | – |
| Record goals, shots, faceoffs | Y | Y | – | If assigned | – | – |
| View advanced dashboard and line stats | Y | Y | Y | – | – | – |
| Write and read game notes | Y | Y | Y | – | – | – |
| Submit and close a game, correct stats after it ended | Y | Y | – | – | – | – |
| View game prep and highlights | Y | Y | Y | Y | Y | Y |

## Rules

- An Admin can grant any role except Owner, including Admin.
- A team's client must always have at least one Owner.
- Contributor access to tracking is per game and per stat type. Being assigned to shots does not allow entering goals.
- A Coach who also needs to record stats must also be given the Contributor role and be assigned.
- Hidden stats must not reach the browser. Hiding a column on screen is not enough; see [security and privacy](../technical/security-and-privacy.md).

## Stat visibility

Owner and Admin can switch these on or off for Contributors, Parents and Players:

| Stat | Default |
|---|---|
| Position, Jersey Number, LH/RH | On |
| Goals, Assists, Total Points | On |
| Plus, Minus, Plus/Minus | Off |
| Faceoff % | Off |
| Attendance % | Off |

**Whose stats parents and players see** (Owner and Admin, same place): the whole team (default) or only their own players. With **own players only**, teammates stay on the roster with their name, number, position and shoots, but their stats are left blank on the roster, single-game roster, live roster, player profile and game prep highlights, and team totals in player tables are left out. Team score, shots and the goal feed don't change. It doesn't affect anyone who also has another role.

Two related rules:

- The live game feed always shows who scored and assisted, because the notes make this visible to all.
- A player highlight is hidden if it relies on a stat that is switched off.
