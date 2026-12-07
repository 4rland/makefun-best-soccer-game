# Kickline Arena

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/4rland/makefun-best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/4rland/makefun-best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A five-a-side football match that plays offline in a desktop browser from its own files. No network,
no build step, no library: the turf, the stands, the kits and the ball are drawn by the game's own
code with a seeded brush, and the match is simulated on a fixed 1/60 s step so the same seed always
plays the same game.

**The match.** SIGNAL FC (gold) against HARBOUR XI (blue), five a side with a keeper, two halves of
forty-five match minutes at a minute a second. You drive the gold side's nearest player; the rest of
both teams hold a formation that slides with the ball. The clock runs, half time comes, and the
referee's whistle ends it: full time with a result screen and a rematch.

**How it plays.**

- `WASD` or the arrow keys move the player you control.
- `SPACE` held charges a shot; a tap passes. Longer hold, harder and higher.
- `SHIFT` sprints, and burns the stamina bar under the goal.
- `P` pauses, `M` toggles sound preference, `SPACE` on the full-time screen starts a rematch.

**The rules it enforces.** The ball can be dribbled in, shot from range, lofted, and it bounces off
the turf, the posts and the hoardings. A goal counts only inside the mouth under the bar. The two
sides take turns kicking off after a goal, and a side that concedes restarts.

- `game/` — the game: `index.html` and its ES modules, plain static files.
- `game/src/world.js` — the match: players, ball, possession, kicking, goals, clock, half time, and
  the AI that holds shape and shoots for the far corner.
- `game/src/render.js` — the frame: stands and crowd, mown pitch with its markings, both goals, the
  kits, the ball with its shadow, the scoreboard, the stamina and charge bars.
- `game/src/input.js` — keyboard state, read once a frame.
- `game/src/shots.js` — the staged scenes the screenshots are taken from.
- `game/src/config.js` — the pitch, the teams' kits, the ball's physics, the palette.
- `screenshots/` — four renders of the game's own code, staged at `?shot=start|play|action|end`.

Play it locally with `node serve.ts`, then open http://localhost:8080.
