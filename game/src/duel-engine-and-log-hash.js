// Duel engine: 30 sealed-bid delivery orders, played twice with seats swapped.
// Rules (exact): order size 1-5, price ceiling 8-28, each bot starts each
// playing with 24 capacity, cost is 3 points per capacity unit, a valid bid is
// an integer with cost < bid <= ceiling and enough capacity left, the lowest
// valid bid wins, equal bids go to Seat A (fixed seat priority, shown in the
// UI), the winner spends the capacity and earns bid - cost, an order with no
// valid bid goes to nobody, higher total over both playings wins, equal is a
// draw. Same seed + same bots => byte-identical duel log (see duelLogHash).

import { hashStringToUint32 } from './bot-interface-and-reference-bots.js';

export const ORDERS_PER_PLAYING = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A'; // fixed: Seat A wins equal bids

export function seededRandomFromSeed(seed) {
  let state = hashStringToUint32(`botarena-seed:${seed}`) || 1;
  return function nextRandom() {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function generateOrderSequence(seed) {
  const rand = seededRandomFromSeed(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_PLAYING; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rand() * 5),        // 1..5 capacity units
      ceiling: 8 + Math.floor(rand() * 21),    // 8..28 points
    });
  }
  return orders;
}

export function explainBidValidity(bid, size, ceiling, capacityLeft) {
  const cost = COST_PER_UNIT * size;
  if (bid === null || bid === undefined) return { valid: false, why: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, why: 'bid is not an integer' };
  if (capacityLeft < size) return { valid: false, why: `only ${capacityLeft} capacity left, needs ${size}` };
  if (bid <= cost) return { valid: false, why: `bid ${bid} is not above cost ${cost}` };
  if (bid > ceiling) return { valid: false, why: `bid ${bid} is above ceiling ${ceiling}` };
  return { valid: true, why: 'valid bid' };
}

function playOnePlaying(seed, orders, seatABot, seatBBot, playing) {
  const seats = [
    { seat: 'A', bot: seatABot, capacityLeft: START_CAPACITY, score: 0 },
    { seat: 'B', bot: seatBBot, capacityLeft: START_CAPACITY, score: 0 },
  ];
  const rows = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const bids = seats.map((s) => {
      const visibleState = {
        seed, playing, orderIndex: order.index,
        ordersLeft: ORDERS_PER_PLAYING - order.index,
        size: order.size, ceiling: order.ceiling, cost,
        capacityLeft: s.capacityLeft, seat: s.seat,
      };
      const raw = s.bot.bid(visibleState);
      const check = explainBidValidity(raw, order.size, order.ceiling, s.capacityLeft);
      return { seat: s.seat, botId: s.bot.id, bid: raw ?? null, valid: check.valid, why: check.why };
    });
    const valid = bids.filter((b) => b.valid);
    let winner = null;
    let reason;
    if (valid.length === 0) {
      reason = 'No valid bid — order goes to nobody.';
    } else if (valid.length === 1) {
      winner = valid[0];
      const other = bids.find((b) => b.seat !== winner.seat);
      reason = `${winner.botId} wins: only valid bid (${other.botId} ${other.why}).`;
    } else if (bids[0].bid === bids[1].bid) {
      winner = bids[0]; // Seat A priority on equal bids, fixed and shown
      reason = `Equal bids ${bids[0].bid} — Seat A priority decides for ${winner.botId}.`;
    } else {
      winner = bids[0].bid < bids[1].bid ? bids[0] : bids[1];
      const loser = bids.find((b) => b.seat !== winner.seat);
      reason = `${winner.botId} wins: lowest valid bid ${winner.bid} beats ${loser.bid}.`;
    }
    let profit = 0;
    if (winner) {
      profit = winner.bid - cost;
      const seatState = seats.find((s) => s.seat === winner.seat);
      seatState.capacityLeft -= order.size;
      seatState.score += profit;
    }
    rows.push({
      playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost,
      bids, winnerSeat: winner ? winner.seat : null,
      winnerBotId: winner ? winner.botId : null, profit, reason,
      capacityAfter: { A: seats[0].capacityLeft, B: seats[1].capacityLeft },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
    });
  }
  return { playing, seatA: seatABot.id, seatB: seatBBot.id, rows,
           scoreA: seats[0].score, scoreB: seats[1].score };
}

// A duel: the same 30-order sequence twice, seats swapped the second time.
export function runDuel(seed, botX, botY) {
  const orders = generateOrderSequence(seed);
  const first = playOnePlaying(seed, orders, botX, botY, 1);
  const second = playOnePlaying(seed, orders, botY, botX, 2);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    botX: botX.id, botY: botY.id, seatPriority: SEAT_PRIORITY,
    orders, playings: [first, second], totalX, totalY,
    result: totalX === totalY ? 'draw' : totalX > totalY ? botX.id : botY.id,
  };
  log.hash = duelLogHash(log);
  return log;
}

export function canonicalDuelLogText(log) {
  const { hash, ...rest } = log;
  return JSON.stringify(rest);
}

export function duelLogHash(log) {
  const text = canonicalDuelLogText(log);
  let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 2246822519) ^ (h2 >>> 13);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') +
         (h2 >>> 0).toString(16).padStart(8, '0');
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (!log || log.format !== 'botarena-duel-log/v1' || !Array.isArray(log.playings)) {
    throw new Error('Not a botarena-duel-log/v1 JSON log.');
  }
  const recomputed = duelLogHash(log);
  return { log, hashMatches: recomputed === log.hash, recomputed };
}

// Round-robin: every pair, seeded duels, each duel already plays both seat
// orders. League points 3 per win, 1 per draw; average score per duel.
export function runRoundRobinLeaderboard(bots, seeds) {
  const table = new Map(bots.map((b) => [b.id,
    { botId: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
      points: 0, scoreTotal: 0 }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(seed, bots[i], bots[j]);
        const a = table.get(bots[i].id), b = table.get(bots[j].id);
        a.played++; b.played++;
        a.scoreTotal += log.totalX; b.scoreTotal += log.totalY;
        if (log.totalX === log.totalY) {
          a.draws++; b.draws++; a.points += 1; b.points += 1;
        } else if (log.totalX > log.totalY) {
          a.wins++; b.losses++; a.points += 3;
        } else {
          b.wins++; a.losses++; b.points += 3;
        }
      }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreTotal / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore || x.name.localeCompare(y.name));
}

// Version comparison: X and Y against the same opponents on the same seeds,
// plus the orders (first seed, first opponent by default) where it changed.
export function compareBotVersions(botX, botY, opponents, seeds) {
  const perOpponent = opponents.map((opp) => {
    let xTotal = 0, yTotal = 0, xWins = 0, yWins = 0, draws = 0;
    for (const seed of seeds) {
      const lx = runDuel(seed, botX, opp);
      const ly = runDuel(seed, botY, opp);
      xTotal += lx.totalX; yTotal += ly.totalX;
      if (lx.totalX > lx.totalY) xWins++; else if (lx.totalX < lx.totalY) draws++;
      if (ly.totalX > ly.totalY) yWins++;
    }
    return { opponent: opp, xTotal, yTotal, diff: yTotal - xTotal, xWins, yWins, draws };
  });
  const changedOrders = [];
  const opp = opponents[0], seed = seeds[0];
  const lx = runDuel(seed, botX, opp), ly = runDuel(seed, botY, opp);
  for (let p = 0; p < 2; p++) {
    for (let i = 0; i < ORDERS_PER_PLAYING; i++) {
      const rx = lx.playings[p].rows[i], ry = ly.playings[p].rows[i];
      const xWon = rx.winnerBotId === botX.id, yWon = ry.winnerBotId === botY.id;
      const xBid = rx.bids.find((b) => b.botId === botX.id).bid;
      const yBid = ry.bids.find((b) => b.botId === botY.id).bid;
      if (xWon !== yWon || xBid !== yBid || rx.winnerBotId !== ry.winnerBotId) {
        changedOrders.push({ playing: p + 1, orderIndex: i, size: rx.size,
          ceiling: rx.ceiling, xBid, yBid,
          xResult: xWon ? `won +${rx.profit}` : 'lost/passed',
          yResult: yWon ? `won +${ry.profit}` : 'lost/passed' });
      }
    }
  }
  return { perOpponent, changedOrders, changedSeed: seed, changedOpponent: opp };
}
