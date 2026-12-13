// Ashen Ward Tactics — the make.fun entrypoint (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (from the kit): only text_max_bytes shapes the
// dossier's bytes; the others refuse an entry the scorer would refuse — more
// than 4 screenshots or one over 256 KiB, more than 993 files in game/ or
// 48 MiB of game files in all, or a path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written to', out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// ---- dossier refusals ------------------------------------------------------
// When buildDossier refuses, it stops at the first problem. This reporter
// re-checks the output tree itself and prints every problem it can find, so
// a local run shows the whole list at once instead of one line at a time.

function refusalReport(dir: string, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const entries = walkTree(gameDir);
  if (entries === null) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    if (entries.count > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${n(entries.count)} files and directories (max ${n(caps.game_max_files)})`);
    }
    if (entries.bytes > caps.game_max_bytes) {
      found.push(`dossier cap: game/ files come to ${n(entries.bytes)} bytes (max ${n(caps.game_max_bytes)})`);
    }
    for (const p of entries.longPaths.slice(0, 5)) {
      found.push(`dossier cap: game/${p} is over ${n(caps.game_path_max_bytes)} bytes of path`);
    }
    const index = entries.files.find((f) => f.path === 'index.html');
    if (!index) found.push('dossier: game/index.html is missing');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
    }
    for (const link of entries.links.slice(0, 5)) {
      found.push(`dossier: game/${link} is a symbolic link or special file`);
    }
  }

  const shots = listShots(shotsDir);
  if (shots === null) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > DOSSIER_MAX_IMAGES) {
      found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(DOSSIER_MAX_IMAGES)})`);
    }
    for (const s of shots) {
      if (s.bytes > DOSSIER_MAX_BYTES) {
        found.push(`dossier cap: screenshots/${s.name} is ${n(s.bytes)} bytes (max ${n(DOSSIER_MAX_BYTES)})`);
      }
      if (!s.isImage) found.push(`dossier: screenshots/${s.name} is neither a PNG nor a JPEG`);
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

type TreeWalk = {
  count: number;
  bytes: number;
  files: { path: string; bytes: number }[];
  longPaths: string[];
  links: string[];
};

function walkTree(root: string): TreeWalk | null {
  try {
    if (!lstatSync(root).isDirectory()) return null;
  } catch {
    return null;
  }
  const out: TreeWalk = { count: 0, bytes: 0, files: [], longPaths: [], links: [] };
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) out.longPaths.push(path);
      out.count += 1;
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        out.files.push({ path, bytes: st.size });
        out.bytes += st.size;
      } else out.links.push(path);
    }
  }
  return out;
}

type ShotInfo = { name: string; bytes: number; isImage: boolean };

function listShots(dir: string): ShotInfo[] | null {
  try {
    if (!lstatSync(dir).isDirectory()) return null;
  } catch {
    return null;
  }
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const out: ShotInfo[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || e.name.startsWith('.')) continue;
    const path = join(dir, e.name);
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    out.push({
      name: e.name,
      bytes: lstatSync(path).size,
      isImage: head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff),
    });
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}
