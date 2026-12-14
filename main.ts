// Aurora Banner — hand-in program (Node 22, standard library only).
//
// The game is this repository's game/ folder: plain static files a desktop
// browser plays offline (index.html, style.css, ES modules under src/,
// every figure and sound drawn or synthesized in code, no network). This
// program copies game/ and screenshots/ beside it into /output and writes
// /output/dossier.json with the vendored make.fun library — the dossier is
// what the judge reads, screenshots first, source outline after.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: at most 4 screenshots of 256 KiB,
// game/ within 993 entries and 48 MiB, paths within 1000 bytes, and the
// dossier's source text capped at 160 KiB. Only text_max_bytes shapes the
// bytes buildDossier writes; the rest refuse an entry the scorer would
// refuse anyway, so a local run fails loudly instead of at grading.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader keeps a run's output from the entrant, so this local
  // message is where a refusal gets read before submitting.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('main.ts: check screenshots/ (3-4 images, each at most 256 KiB) ' +
    'and game/ (index.html at its root, plain files only).');
  process.exitCode = 1;
}

// ---- handover summary ----
// A plain readout of what actually landed in the output directory, so a
// local run shows the entry's shape at a glance: game files and bytes,
// each screenshot with its size against the cap, and the dossier size.
// Nothing here can change the entry; buildDossier already refused
// anything over its caps above.

import { lstatSync, readdirSync } from 'node:fs';

function prettyBytes(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} bytes`;
}

function handoverSummary(outDir: string): void {
  const dossierPath = join(outDir, 'dossier.json');
  if (!existsSync(dossierPath)) {
    console.log('main.ts: handover summary skipped: no dossier.json was written');
    return;
  }
  const lines: string[] = [];

  let gameFiles = 0;
  let gameBytes = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        gameFiles += 1;
        gameBytes += lstatSync(path).size;
      }
    }
  };
  const gameDir = join(outDir, 'game');
  if (existsSync(gameDir)) {
    walk(gameDir);
    lines.push(`  game/: ${gameFiles} files, ${prettyBytes(gameBytes)} in all`);
    if (!existsSync(join(gameDir, 'index.html'))) {
      lines.push('  over cap: game/index.html is missing');
    }
  } else {
    lines.push('  over cap: game/ is missing from the output');
  }

  const shotsDir = join(outDir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort()
    : [];
  for (const name of shots) {
    const size = lstatSync(join(shotsDir, name)).size;
    const over = size > (caps.screenshots?.max_bytes ?? 262144);
    lines.push(`  screenshots/${name}: ${prettyBytes(size)}${over ? ' (over the 256 KiB cap)' : ''}`);
  }
  if (shots.length < 3 || shots.length > 4) {
    lines.push(`  over cap: ${shots.length} screenshots (want 3 or 4)`);
  }

  const dossierBytes = lstatSync(dossierPath).size;
  lines.push(`  dossier.json: ${prettyBytes(dossierBytes)}`);
  console.log(['main.ts: Aurora Banner handed in:', ...lines].join('\n'));
}

handoverSummary(out);
