# BotArena — a replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) [![Rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/jakwifiid78-png/botarena-dec23/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) [![Reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/jakwifiid78-png/botarena-dec23/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid on delivery orders in sealed-bid duels you can watch
order by order, replay from its seed, and compare version against version on
identical tasks.

## Open the app

No build step, no network requests, no external fonts or scripts:

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or any static server, e.g. python3 -m http.server -d game 8080
```

Then open the page in desktop Chrome. (ES modules need http(s), so opening
`game/index.html` by double-click will not load them.)

## The duel rules (exact)

- A duel is **30 delivery orders**, played **twice with the seats swapped**.
- Each order needs **1–5 capacity units** and pays at most **8–28 points**
  (the price ceiling).
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above the bot's cost (3 points per capacity
  unit)**, **not above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids **Seat A** has fixed priority
  (shown in the app). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **its own bid minus its cost**.
- The higher total over both playings wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot X, bot Y and a seed; play, pause, step
   forward and back through all 60 orders with both bids, the winner,
   capacity left and running score visible.
2. **Replay** — open any finished duel from its seed (or an imported log) and
   step through every order; each step says why the order was won or lost.
   The seed and the duel-log hash are shown large at the top.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders inside every duel), wins/draws/losses, league points (3 per win,
   1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same three
   opponents on the same seeds; see the total difference and the list of
   orders where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a
   full duel log (import recomputes and verifies the log hash).

Built-in deterministic bots: **Sprint** (bids low to win volume), **Marge**
(bids for margin), **Taktik v1 / v2** (adapt to remaining capacity and orders
left; v2 adds a density floor and endgame urgency), **Zufall-fix** (seeded
pseudo-random) and **Guardian** (balanced).

## Determinism

The same seed and the same two bots always produce exactly the same duel log.
The app shows the seed and a short hash of the log (`#` + 16 hex chars) on the
Arena and Replay screens; export → import verifies the hash byte for byte.

## The bot interface

A bot is a JavaScript function (or a module exporting one) that receives the
visible state and returns an integer bid or `null` to pass:

```js
// visibleState = { seed, playing, orderIndex, ordersLeft,
//                  size, ceiling, cost, capacityLeft, seat }
export function myBot(state) {
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling <= state.cost) return null;
  return state.cost + 2;
}
```

**Add a bot:** write it in `game/src/bot-interface-and-reference-bots.js` and
add one entry (`id`, `name`, `tagline`, `bid`) to `REFERENCE_BOTS` — it then
appears in Arena, Replay, Leaderboard and Version compare automatically.
Bots must be deterministic: same state, same bid.

## Layout

- `game/index.html` — the app shell; `game/src/arena-app.js` — the five screens
- `game/src/duel-engine-and-log-hash.js` — orders, duel, hash, league, compare,
  log export/import
- `game/src/bot-interface-and-reference-bots.js` — bot interface + reference bots
- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` (vendored `vendor/makefun-game.ts`, unchanged)
- `shots.json` — the exact URLs the four screenshots were captured from
- `serve.ts` — tiny static server for local play

MIT licensed; see `LICENSE`. No real money, tokens, wallets, payments,
sign-in, tracking or analytics anywhere in the app.
