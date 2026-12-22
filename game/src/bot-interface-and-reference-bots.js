// Bot interface: a bot is a function bid(visibleState) -> integer bid | null (pass).
// visibleState = { seed, playing, orderIndex, ordersLeft, size, ceiling, cost,
//                  capacityLeft, seat }  -- only what the rules let a bot see:
// the order size, the price ceiling, and its own remaining capacity (plus the
// public clock: which order this is and how many remain). A bid is valid only
// when cost < bid <= ceiling and capacityLeft >= size; anything else is a pass
// in effect and the engine records why. Bots must be deterministic: same state,
// same bid. Zufall-fix derives its "random" bid from a hash of the state, so a
// replay always reproduces it exactly.

export function hashStringToUint32(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return h >>> 0;
}

function clampBid(state, bid) {
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling <= state.cost) return null; // no bid can beat cost
  return Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

// Sprint: bids one point over cost to win volume and burn capacity fast.
export function sprintBot(state) {
  // Still volume-first, but a 5-unit order at a thin ceiling would strand it.
  if (state.size >= 4 && (state.ceiling - state.cost) / state.size < 2 && state.ordersLeft > 8) return null;
  return clampBid(state, state.cost + Math.max(1, Math.ceil((state.ceiling - state.cost) * 0.18)));
}

// Marge: bids for margin, three quarters of the way to the ceiling.
export function margeBot(state) {
  if ((state.ceiling - state.cost) / state.size < 1.4 && state.ordersLeft > 8) return null;
  return clampBid(state, state.cost + Math.ceil((state.ceiling - state.cost) * 0.85));
}

// Taktik v1: margin grows when capacity is scarce relative to orders left;
// passes on thin orders while it still has plenty of orders to choose from.
export function taktikV1Bot(state) {
  const headroom = state.ceiling - state.cost;
  if (headroom <= 0 || state.capacityLeft < state.size) return null;
  const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft);
  if (headroom / state.size < 1.7 && scarcity < 1.6 && state.ordersLeft > 6) return null;
  const share = scarcity < 0.8 ? 0.58 : scarcity < 1.4 ? 0.46 : 0.34;
  return clampBid(state, state.cost + Math.max(1, Math.ceil(headroom * share)));
}

// Taktik v2: v1 plus endgame urgency (spend leftover capacity late) and a
// density floor that relaxes as the order book runs out.
export function taktikV2Bot(state) {
  const headroom = state.ceiling - state.cost;
  if (headroom <= 0 || state.capacityLeft < state.size) return null;
  const scarcity = state.capacityLeft / Math.max(1, state.ordersLeft);
  const late = state.ordersLeft <= 6;
  if (!late && headroom / state.size < 2.5 && scarcity < 1.8) return null;
  if (late && state.capacityLeft >= state.size && headroom >= 2) {
    return clampBid(state, state.cost + Math.max(1, Math.ceil(headroom * 0.4)));
  }
  const share = scarcity < 0.7 ? 0.72 : scarcity < 1.2 ? 0.64 : 0.52;
  return clampBid(state, state.cost + Math.max(1, Math.ceil(headroom * share)));
}

// Zufall-fix: seeded pseudo-random bid, a pure function of the visible state.
export function zufallFixBot(state) {
  const headroom = state.ceiling - state.cost;
  if (headroom <= 0 || state.capacityLeft < state.size) return null;
  const roll = hashStringToUint32(
    `${state.seed}|${state.playing}|${state.orderIndex}|${state.seat}|zufall`) % 100;
  if (roll < 12) return null; // sometimes sits an order out
  return clampBid(state, state.cost + 1 + Math.floor((roll / 100) * headroom));
}

// Guardian: balanced house bot, mid margin, never over-commits big orders.
export function guardianBot(state) {
  const headroom = state.ceiling - state.cost;
  if (headroom <= 0 || state.capacityLeft < state.size) return null;
  if (headroom / state.size < 1.8 && state.ordersLeft > 8) return null;
  return clampBid(state, state.cost + Math.max(1, Math.ceil(headroom * 0.6)));
}

export const REFERENCE_BOTS = [
  { id: 'sprint', name: 'Sprint', tagline: 'Bids low, wins volume', bid: sprintBot },
  { id: 'marge', name: 'Marge', tagline: 'Bids for margin near ceiling', bid: margeBot },
  { id: 'taktik-v1', name: 'Taktik v1', tagline: 'Adapts to capacity & orders left', bid: taktikV1Bot },
  { id: 'taktik-v2', name: 'Taktik v2', tagline: 'v1 + endgame urgency', bid: taktikV2Bot },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random', bid: zufallFixBot },
  { id: 'guardian', name: 'Guardian', tagline: 'Balanced, guards big orders', bid: guardianBot },
];

export function findBotById(id) {
  return REFERENCE_BOTS.find((b) => b.id === id) || REFERENCE_BOTS[0];
}
