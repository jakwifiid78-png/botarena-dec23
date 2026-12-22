// BotArena app: Arena live duel, Replay, Leaderboard, Version comparison and
// Developer page (bot interface + duel-log export/import), all driven by the
// real duel engine. Screenshot mode: ?shot=arena|replay|leaderboard|compare
// &seed=33&step=14&a=taktik-v2&b=marge renders that exact state.
import { REFERENCE_BOTS, findBotById } from './bot-interface-and-reference-bots.js';
import {
  runDuel, runRoundRobinLeaderboard, compareBotVersions,
  exportDuelLogJson, importDuelLogJson, START_CAPACITY,
} from './duel-engine-and-log-hash.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botX: params.get('a') || 'taktik-v2',
  botY: params.get('b') || 'marge',
  seed: params.get('seed') || '33',
  step: Number(params.get('step') || 14),
  timer: null,
  importedLog: null,
  importNote: '',
  compareX: 'taktik-v1',
  compareY: 'taktik-v2',
  leagueBase: 1,
};
if (!['arena', 'replay', 'leaderboard', 'compare', 'developer'].includes(state.screen)) {
  state.screen = 'arena';
}

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const botName = (id) => (REFERENCE_BOTS.find((b) => b.id === id) || {}).name || id;
const botTag = (id) => (REFERENCE_BOTS.find((b) => b.id === id) || {}).tagline || 'imported log bot';

function currentLog() {
  if (state.importedLog) return state.importedLog;
  return runDuel(state.seed, findBotById(state.botX), findBotById(state.botY));
}

// Flatten both playings into 60 steps with cumulative totals for botX / botY.
function flattenSteps(log) {
  const steps = [];
  let totalX = 0, totalY = 0;
  for (const playing of log.playings) {
    for (const row of playing.rows) {
      const xSeat = playing.seatA === log.botX ? 'A' : 'B';
      const ySeat = xSeat === 'A' ? 'B' : 'A';
      if (row.winnerBotId === log.botX) totalX += row.profit;
      if (row.winnerBotId === log.botY) totalY += row.profit;
      steps.push({ ...row, xSeat, ySeat, totalX, totalY,
        capX: row.capacityAfter[xSeat], capY: row.capacityAfter[ySeat] });
    }
  }
  return steps;
}

function setBanner(log) {
  document.getElementById('banner-seed').textContent = log.seed;
  document.getElementById('banner-hash').textContent = '#' + log.hash;
}

function botOptions(selected) {
  return REFERENCE_BOTS.map((b) =>
    `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}

function duelControls() {
  return `<div class="controls">
    <label>Bot X (Seat A first)<select id="sel-x">${botOptions(state.botX)}</select></label>
    <label>Bot Y (Seat B first)<select id="sel-y">${botOptions(state.botY)}</select></label>
    <label>Seed<input id="inp-seed" type="text" value="${esc(state.seed)}" size="8"></label>
    <button class="btn primary" id="btn-new">▶ New duel</button>
    <button class="btn" id="btn-random-seed">🎲 Random seed</button>
    <span class="progress">Seat A wins equal bids · capacity ${START_CAPACITY} each playing</span>
  </div>`;
}

function botCard(seatClass, seatLabel, botId, score, capLeft, bidInfo, isWinner) {
  const bidText = !bidInfo ? '—'
    : bidInfo.bid === null ? 'PASS'
    : `${bidInfo.bid}${bidInfo.valid ? '' : ' ✗'}`;
  const bidNote = !bidInfo ? 'waiting for first order'
    : bidInfo.valid ? (isWinner ? '🏆 wins this order' : 'valid bid, beaten')
    : esc(bidInfo.why);
  return `<section class="bot-card ${seatClass}${isWinner ? ' winner' : ''}">
    <div class="seat-tag">${seatLabel}</div>
    <div class="bot-name">${esc(botName(botId))}</div>
    <div class="bot-tag">${esc(botTag(botId))}</div>
    <div class="big-score">${score}<small> pts total</small></div>
    <div class="bid-line">sealed bid <span class="bid">${bidText}</span> · ${bidNote}</div>
    <div class="capbar"><div class="capfill" style="width:${(capLeft / START_CAPACITY) * 100}%"></div></div>
    <div class="cap-text">capacity left ${capLeft} / ${START_CAPACITY}</div>
  </section>`;
}

function vsGrid(log, steps) {
  const step = Math.max(0, Math.min(60, state.step));
  const row = step > 0 ? steps[step - 1] : null;
  const scoreX = row ? row.totalX : 0, scoreY = row ? row.totalY : 0;
  const capX = row ? row.capX : START_CAPACITY, capY = row ? row.capY : START_CAPACITY;
  const bidX = row ? row.bids.find((b) => b.botId === log.botX) : null;
  const bidY = row ? row.bids.find((b) => b.botId === log.botY) : null;
  const seatOf = (botId) => !row ? (botId === log.botX ? 'A' : 'B')
    : (row.bids.find((b) => b.botId === botId) || {}).seat;
  const orderCard = row ? `<section class="order-card">
      <div class="ord-no">PLAYING ${row.playing} OF 2 · ORDER ${row.orderIndex + 1} / 30</div>
      <div class="ord-main">📦 size ${row.size} · ceiling ${row.ceiling}</div>
      <div class="ord-sub">cost ${row.cost} (= 3 × ${row.size}) · valid bid ${row.cost + 1}–${row.ceiling}</div>
      <div class="ord-why">${esc(row.reason)}${row.winnerBotId ? ` Profit +${row.profit}.` : ''}</div>
    </section>`
    : `<section class="order-card"><div class="ord-no">READY</div>
       <div class="ord-main">30 orders, twice</div>
       <div class="ord-sub">Press play or step forward. Seats swap for playing 2.</div></section>`;
  return `<div class="vs-grid">
    ${botCard('seat-a', `SEAT ${seatOf(log.botX)}${row && row.playing === 2 ? ' (swapped)' : ''}`,
      log.botX, scoreX, capX, bidX, !!row && row.winnerBotId === log.botX)}
    ${orderCard}
    ${botCard('seat-b', `SEAT ${seatOf(log.botY)}${row && row.playing === 2 ? ' (swapped)' : ''}`,
      log.botY, scoreY, capY, bidY, !!row && row.winnerBotId === log.botY)}
  </div>`;
}

function dotsRow(log, steps) {
  const dots = steps.map((s, i) => {
    const cls = s.winnerBotId === log.botX ? 'a' : s.winnerBotId === log.botY ? 'b' : 'none';
    const label = s.winnerBotId === log.botX ? 'X' : s.winnerBotId === log.botY ? 'Y' : '·';
    return `<span class="dot ${cls}${i === state.step - 1 ? ' now' : ''}"
      title="Playing ${s.playing} order ${s.orderIndex + 1}">${label}</span>`;
  }).join('');
  return `<div class="dots">${dots}</div>
    <div class="progress">Step ${state.step} / 60 · X = ${esc(botName(log.botX))} won ·
    Y = ${esc(botName(log.botY))} won · · = nobody (no valid bid) ·
    final ${log.totalX}–${log.totalY} ${log.result === 'draw' ? '(draw)' : `(${esc(botName(log.result))} wins duel)`}</div>`;
}

function transport() {
  return `<div class="transport">
    <button class="btn" id="btn-restart">⏮ Restart</button>
    <button class="btn" id="btn-back">◀ Step back</button>
    <button class="btn primary" id="btn-play">${state.timer ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="btn-fwd">Step forward ▶</button>
    <button class="btn" id="btn-end">⏭ End</button>
    <label>Speed <select id="sel-speed">
      <option value="900">slow</option><option value="450" selected>normal</option>
      <option value="150">fast</option></select></label>
  </div>`;
}

function renderArena() {
  const log = currentLog(); setBanner(log);
  const steps = flattenSteps(log);
  app.innerHTML = duelControls() + vsGrid(log, steps) + transport() + dotsRow(log, steps);
  wireDuel(log);
}

function renderReplay() {
  const log = currentLog(); setBanner(log);
  const steps = flattenSteps(log);
  const row = state.step > 0 ? steps[Math.min(60, state.step) - 1] : null;
  const why = row
    ? `Why: ${esc(row.reason)} Bids — ${row.bids.map((b) =>
        `${esc(botName(b.botId))} (Seat ${b.seat}): ${b.bid === null ? 'pass' : b.bid} (${esc(b.why)})`).join(' · ')}`
    : 'Step forward to replay every order of this finished duel.';
  app.innerHTML = duelControls() + vsGrid(log, steps) +
    `<div class="replay-why">${why}</div>` + transport() + dotsRow(log, steps) +
    `<p class="progress">Replay from seed <b>${esc(log.seed)}</b> · log hash <b>#${esc(log.hash)}</b> ·
     same seed + same bots always rebuilds this exact log. Import a JSON log on the Developer page to replay it here.</p>`;
  wireDuel(log);
}

function renderLeaderboard() {
  const log = currentLog(); setBanner(log);
  const seeds = Array.from({ length: 12 }, (_, i) => String(state.leagueBase + i));
  const rows = runRoundRobinLeaderboard(REFERENCE_BOTS, seeds);
  const medals = ['🥇', '🥈', '🥉'];
  app.innerHTML = `<section class="panel">
    <h2>🏆 Leaderboard — round-robin, every pair, both seat orders</h2>
    <p>${REFERENCE_BOTS.length} built-in bots · seeds ${seeds[0]}–${seeds[seeds.length - 1]} ·
    each duel plays its 30 orders twice with seats swapped · 3 pts per win, 1 per draw.</p>
    <div class="controls"><label>First seed<input id="inp-league" type="number" value="${state.leagueBase}"></label>
    <button class="btn primary" id="btn-league">↻ Re-run league</button></div>
    <table><thead><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>
    <th>League pts</th><th>Avg score / duel</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="${i === 0 ? 'first' : ''}">
      <td><span class="medal">${medals[i] || ''}</span> ${i + 1}</td>
      <td><b>${esc(r.name)}</b></td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td>
      <td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join('')}
    </tbody></table></section>`;
  document.getElementById('btn-league').onclick = () => {
    state.leagueBase = Number(document.getElementById('inp-league').value || 1);
    render();
  };
}

function renderCompare() {
  const log = currentLog(); setBanner(log);
  const opponents = ['sprint', 'marge', 'zufall-fix'].map(findBotById)
    .filter((o) => o.id !== state.compareX && o.id !== state.compareY);
  const seeds = Array.from({ length: 8 }, (_, i) => String(i + 1));
  const cmp = compareBotVersions(findBotById(state.compareX), findBotById(state.compareY), opponents, seeds);
  const totalDiff = cmp.perOpponent.reduce((s, r) => s + r.diff, 0);
  app.innerHTML = `<section class="panel compact">
    <h2>⇄ Version comparison — same opponents, same seeds</h2>
    <div class="controls">
      <label>Version X<select id="sel-cx">${botOptions(state.compareX)}</select></label>
      <label>Version Y<select id="sel-cy">${botOptions(state.compareY)}</select></label>
      <button class="btn primary" id="btn-compare">↻ Compare</button>
      <span class="progress">seeds 1–8 vs ${opponents.map((o) => esc(o.name)).join(', ')} ·
      Y − X total <span class="${totalDiff >= 0 ? 'pos' : 'neg'}">${totalDiff >= 0 ? '+' : ''}${totalDiff}</span></span>
    </div>
    <table><thead><tr><th>Opponent</th><th>${esc(botName(state.compareX))} total</th>
    <th>${esc(botName(state.compareY))} total</th><th>Difference (Y−X)</th><th>Duels won X / Y</th></tr></thead>
    <tbody>${cmp.perOpponent.map((r) => `<tr><td><b>${esc(r.opponent.name)}</b></td>
      <td>${r.xTotal}</td><td>${r.yTotal}</td>
      <td class="${r.diff >= 0 ? 'pos' : 'neg'}">${r.diff >= 0 ? '+' : ''}${r.diff}</td>
      <td>${r.xWins} / ${r.yWins}</td></tr>`).join('')}</tbody></table>
    <h2 style="font-size:22px;margin-top:16px">Orders where the result changed
      (seed ${esc(cmp.changedSeed)} vs ${esc(cmp.changedOpponent.name)}, ${cmp.changedOrders.length} changed)</h2>
    <table><thead><tr><th>Playing</th><th>Order</th><th>Size</th><th>Ceiling</th>
    <th>X bid → result</th><th>Y bid → result</th></tr></thead><tbody>
    ${cmp.changedOrders.slice(0, 6).map((c) => `<tr><td>${c.playing}</td><td>${c.orderIndex + 1}</td>
      <td>${c.size}</td><td>${c.ceiling}</td>
      <td>${c.xBid ?? 'pass'} → ${esc(c.xResult)}</td>
      <td>${c.yBid ?? 'pass'} → ${esc(c.yResult)}</td></tr>`).join('') ||
      '<tr><td colspan="6">No changed orders in this duel.</td></tr>'}
    </tbody></table>
    <p>Developer: a bot is <code>bid(visibleState) → integer | null</code> — full interface,
    JSON log export/import and how to add a bot are on the <b>Developer</b> tab.</p>
  </section>`;
  document.getElementById('btn-compare').onclick = () => {
    state.compareX = document.getElementById('sel-cx').value;
    state.compareY = document.getElementById('sel-cy').value;
    render();
  };
}

function renderDeveloper() {
  const log = currentLog(); setBanner(log);
  app.innerHTML = `<section class="panel">
    <h2>&lt;/&gt; Developer page — bot interface &amp; duel log</h2>
    <div class="two-col"><div>
      <p><b>The bot interface.</b> A bot is a JavaScript function (or module exporting one)
      that receives only the visible state and returns an integer bid or <code>null</code> to pass.
      It must be deterministic: same state, same bid.</p>
      <pre class="code">// visibleState = {
//   seed, playing (1|2), orderIndex (0..29),
//   ordersLeft, size (1..5), ceiling (8..28),
//   cost (= 3*size), capacityLeft, seat ('A'|'B')
// }
// return: integer bid with cost &lt; bid &lt;= ceiling,
//         or null to pass. Lowest valid bid wins;
//         Seat A wins equal bids.
export function myBot(state) {
  if (state.capacityLeft &lt; state.size) return null;
  if (state.ceiling &lt;= state.cost) return null;
  return state.cost + 2; // small margin
}</pre>
      <p><b>Add a bot:</b> write it in <code>src/bot-interface-and-reference-bots.js</code>,
      add one entry to <code>REFERENCE_BOTS</code> (id, name, tagline, bid) — it then appears
      in Arena, Replay, Leaderboard and Version compare automatically. No build step,
      no network: serve <code>game/</code> with any static server.</p>
    </div><div>
      <p><b>Export duel log (JSON)</b> — seed ${esc(log.seed)}, hash #${esc(log.hash)},
      ${esc(botName(log.botX))} vs ${esc(botName(log.botY))}, final ${log.totalX}–${log.totalY}.</p>
      <textarea class="logbox" id="export-box" readonly>${esc(exportDuelLogJson(log))}</textarea>
      <div class="transport" style="justify-content:flex-start">
        <button class="btn primary" id="btn-download">⬇ Download log JSON</button>
        <button class="btn" id="btn-copy">Copy</button></div>
      <p><b>Import duel log (JSON)</b> — paste a log; its hash is recomputed and checked,
      then Replay steps through it order by order.</p>
      <textarea class="logbox" id="import-box" placeholder="Paste botarena-duel-log/v1 JSON here"></textarea>
      <div class="transport" style="justify-content:flex-start">
        <button class="btn primary" id="btn-import">⬆ Import &amp; open replay</button>
        <span class="progress" id="import-note">${esc(state.importNote)}</span></div>
    </div></div></section>`;
  document.getElementById('btn-download').onclick = () => {
    const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-seed-${log.seed}-${log.hash}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  document.getElementById('btn-copy').onclick = () =>
    navigator.clipboard && navigator.clipboard.writeText(exportDuelLogJson(log));
  document.getElementById('btn-import').onclick = () => {
    try {
      const { log: imported, hashMatches, recomputed } =
        importDuelLogJson(document.getElementById('import-box').value);
      state.importedLog = imported; state.step = 60;
      state.importNote = hashMatches
        ? `Hash verified ✓ #${imported.hash}` : `Hash mismatch: recomputed #${recomputed}`;
      state.screen = 'replay'; render();
    } catch (err) {
      document.getElementById('import-note').textContent = 'Import failed: ' + err.message;
    }
  };
}

function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

function wireDuel() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('btn-new', () => {
    stopTimer(); state.importedLog = null;
    state.botX = document.getElementById('sel-x').value;
    state.botY = document.getElementById('sel-y').value;
    state.seed = document.getElementById('inp-seed').value || '42';
    state.step = 0; render();
  });
  on('btn-random-seed', () => {
    document.getElementById('inp-seed').value = String(Math.floor(Math.random() * 100000));
  });
  on('btn-restart', () => { stopTimer(); state.step = 0; render(); });
  on('btn-back', () => { stopTimer(); state.step = Math.max(0, state.step - 1); render(); });
  on('btn-fwd', () => { stopTimer(); state.step = Math.min(60, state.step + 1); render(); });
  on('btn-end', () => { stopTimer(); state.step = 60; render(); });
  on('btn-play', () => {
    if (state.timer) { stopTimer(); render(); return; }
    if (state.step >= 60) state.step = 0;
    const speed = Number((document.getElementById('sel-speed') || {}).value || 450);
    state.timer = setInterval(() => {
      state.step += 1;
      if (state.step >= 60) stopTimer();
      render();
    }, speed);
    render();
  });
}

function render() {
  document.querySelectorAll('.tab').forEach((t) =>
    t.classList.toggle('active', t.dataset.screen === state.screen));
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     compare: renderCompare, developer: renderDeveloper })[state.screen]();
}

document.querySelectorAll('.tab').forEach((t) => {
  t.onclick = () => { stopTimer(); state.screen = t.dataset.screen; render(); };
});
render();
