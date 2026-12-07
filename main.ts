// Kickline Arena — the program the grader runs (Node 22, standard library only).
//
// The entry is two directories beside this file: game/ (plain static files a desktop browser opens
// offline: index.html and its ES modules, no library, no network) and screenshots/ (the frames the
// README shows, the first by name the cover). This program copies both into the output directory and
// writes dossier.json there, the summary the judge reads, using the vendored make.fun library.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, closeSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// Where this file sits, which is where game/ and screenshots/ sit too.
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps (the kit's reference/gate.json). text_max_bytes shapes the dossier's bytes; the
// rest are here so a local run refuses an entry the scorer would refuse: more than four screenshots
// or one over 256 KiB, more than 993 files or 48 MiB under game/, a path under game/ over 1000 bytes.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const human = (n: number): string => n.toLocaleString('en-US');

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** The plain files in one directory, hidden ones left out: what the dossier reads. */
function listing(path: string): string[] {
  try {
    return readdirSync(path, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

/** First eight bytes of a file: enough to tell a PNG header from a JPEG's SOI marker. */
function head8(path: string): Buffer {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  return head;
}

/**
 * Walk game/ the way buildDossier walks it: every file and directory is an entry and counts toward
 * the cap, the files' bytes are summed toward theirs, and index.html must sit at the tree's root.
 * Returns one line per rule this entry breaks, empty when it breaks none.
 */
function surveyGame(dir: string): string[] {
  const reasons: string[] = [];
  const tree = join(dir, 'game');
  if (!isDir(tree)) {
    return ['dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)'];
  }
  const maxPath = CAPS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  const files: { path: string; bytes: number }[] = [];
  let entries = 0;
  let bytes = 0;
  let hasIndex = false;
  let indexBytes = 0;
  const pending = [''];
  while (pending.length > 0) {
    const rel = pending.pop()!;
    const at = rel === '' ? tree : join(tree, rel);
    let items;
    try {
      items = readdirSync(at, { withFileTypes: true });
    } catch {
      reasons.push(`dossier: game/${rel === '' ? '' : `${rel}/`} cannot be read`);
      continue;
    }
    for (const item of items) {
      const path = rel === '' ? item.name : `${rel}/${item.name}`;
      const pathBytes = Buffer.byteLength(path);
      if (pathBytes > maxPath) reasons.push(`dossier cap: game/${path} is a path of ${human(pathBytes)} bytes (max ${human(maxPath)})`);
      entries += 1;
      const stat = lstatSync(join(tree, path));
      if (stat.isDirectory()) {
        pending.push(path);
      } else if (stat.isFile()) {
        bytes += stat.size;
        files.push({ path, bytes: stat.size });
        if (path === 'index.html') {
          hasIndex = true;
          indexBytes = stat.size;
        }
      } else {
        reasons.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  }
  const maxEntries = CAPS.game_max_files;
  if (maxEntries !== undefined && entries > maxEntries) {
    reasons.push(`dossier cap: game/ has ${human(entries)} files and directories (max ${human(maxEntries)})`);
  }
  const maxBytes = CAPS.game_max_bytes;
  if (maxBytes !== undefined && bytes > maxBytes) {
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `game/${f.path} (${human(f.bytes)} bytes)`);
    reasons.push(`dossier cap: game/'s files come to ${human(bytes)} bytes (max ${human(maxBytes)}); the largest: ${largest.join(', ')}`);
  }
  if (!hasIndex) {
    reasons.push("dossier: game/index.html is missing (the page a browser opens, at game/'s root)");
  } else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    reasons.push(`dossier cap: game/index.html is ${human(indexBytes)} bytes (max ${human(INDEX_HTML_MAX_BYTES)})`);
  }
  return reasons;
}

/** The screenshots the dossier takes: plain files, name order, the first the cover. */
function surveyShots(dir: string): string[] {
  const reasons: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (!isDir(shotsDir)) {
    return ['dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)'];
  }
  const names = listing(shotsDir).sort();
  const maxShots = Math.min(CAPS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(CAPS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (names.length === 0) reasons.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (names.length > maxShots) reasons.push(`dossier cap: screenshots/ has ${human(names.length)} files (max ${human(maxShots)}): ${names.join(', ')}`);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!SHOT_NAME.test(name)) reasons.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) reasons.push(`dossier cap: screenshots/${name} is ${human(bytes)} bytes (max ${human(maxShotBytes)})`);
    const head = head8(path);
    const jpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!head.equals(PNG_MAGIC) && !jpeg) {
      reasons.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
  return reasons;
}

/** Every refusal buildDossier would make, one line each: it stops at the first, a local run shows all. */
function refusals(dir: string): string[] {
  return [...surveyGame(dir), ...surveyShots(dir)];
}

/** Copy the entry beside this file into OUT, then write the dossier OUT describes. Throws DossierError. */
function handIn(): void {
  mkdirSync(OUT, { recursive: true });
  cpSync(join(ROOT, 'game'), join(OUT, 'game'), { recursive: true });
  mkdirSync(join(OUT, 'screenshots'), { recursive: true });
  if (existsSync(join(ROOT, 'screenshots'))) {
    cpSync(join(ROOT, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });
  }
  writeFileSync(join(OUT, 'dossier.json'), buildDossier(OUT, CAPS));
}

try {
  handIn();
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader keeps its own run's output from us, so this report is only ever read locally.
  let found: string[] = [];
  try {
    found = refusals(OUT);
  } catch {
    // A file that vanished mid-walk: buildDossier's own words below still say what it refused.
  }
  if (found.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error([
      `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
      ...found.map((line) => `  ${line}`),
      `(buildDossier stopped at the first it met: ${err.message})`,
    ].join('\n'));
  }
  process.exitCode = 1;
}
