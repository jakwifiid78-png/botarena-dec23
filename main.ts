// BotArena entry program (Node 22, standard library only).
// Copies game/ (the static BotArena app: index.html + ES modules, no build
// step, no network request) and screenshots/ (4 real captures: live duel,
// replay, leaderboard, version comparison) to /output, then writes
// /output/dossier.json with make.fun's vendored game library, unchanged.
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the app: node serve.ts   then open http://localhost:8080
// Screenshots: 1-arena.png (cover, live duel), 2-replay.png (seed + log hash
// readable), 3-leaderboard.png, 4-compare.png — see shots.json for the exact
// URLs each capture was taken from.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps: dossier source text, screenshot count/size, game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`BotArena: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`BotArena: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
