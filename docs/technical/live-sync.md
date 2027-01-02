# Live sync and offline use

Rinks often have poor signal, and up to three people may record the same game. Trackers must be able to keep going regardless.

## Recording a stat

1. The user taps. The app creates an event with its own id and the current time.
2. It's saved to the device's queue and the screen updates immediately.
3. The queue sends it to the server.
4. The server checks sign-in, assignment, game stage and contents, then saves it. An id it already has returns success without a second copy.
5. The server broadcasts the updated game to everyone following.
6. The app marks the entry as sent.

Failed sends are retried with growing delays, and straight away when the connection returns.

**Status shown to trackers:** "All saved", "3 waiting to send" or "1 couldn't be saved". A rejected entry stays visible with the reason and is never silently dropped.

## Preparing for no signal

Opening a tracking page stores the page, lineup, roster and current events on the device. The page then says "Ready for offline". Tracking works offline only after that step, so trackers should open it before leaving good signal.

Sign-in must also survive a game without signal: an expired session keeps the queue and asks the user to sign in again when online. The queue belongs to a user, so a different person signing in can't send it.

Browsers can clear stored data, so the app asks for persistent storage and warns before sign-out if entries are unsent.

## Undo

Undo marks this user's latest entry on that page as voided. If the entry hasn't been sent, both go through the queue in order. Undo is also safe to send twice.

## Conflicts

| Situation | Result |
|---|---|
| Two people enter different stats | No conflict; both are saved |
| Two people enter the same goal | Both are saved, and a "Possible duplicate" warning appears for matching goals within 60 seconds |
| Two people edit the same goal | The second is told it changed and shown the latest version |
| Two people end the same period | The second is ignored: each end names its period |
| A stat arrives after the game ended | Accepted if it was recorded before the end; otherwise refused |
| A stat arrives after the game is locked | Held for Owner or Admin to accept or reject |
| A device clock is wrong | The app measures the difference from server time while online and adjusts |

Changing trackers mid-game doesn't discard work: the server accepts entries made while that person was assigned.

## Two live feeds

| Feed | Contents | Audience |
|---|---|---|
| Staff | Individual events with full details | Owner, Admin, Coach, assigned trackers |
| Follower | Score, period, shot totals, goals with scorer and assists, momentum, and a live roster holding only the stats that person may see | All members |

Followers never receive who was on the ice, and receive plus/minus or faceoff results by player only when those stats are switched on for them, because plus/minus and faceoff % could be worked out from them.

Both feeds are private and check membership. If a device misses messages, it reloads the full current state on reconnecting. The server ends each connection after four and a half minutes, before the host's five-minute limit, and the device reconnects by itself. If the live connection fails, it checks every 15 seconds instead.

## Tests that must pass

- Send the same event five times: one record.
- Send a set of events in random order: the same totals every time.
- Close the browser with entries waiting, then reopen: they're still there and get sent.
- Undo while offline, then reconnect: the stat isn't counted.
- Goalie changed offline, with shots before and after: each shot goes to the correct goalie.
