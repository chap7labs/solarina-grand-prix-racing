/**
 * Solarina Grand Prix — Deterministic Bounty Packager (Node 22+ stdlib only).
 * Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output) and emits
 * canonical dossier.json using vendor/makefun-game.ts.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryDirectory(sourceName: string, required: boolean): void {
  const srcPath = join(repoRoot, sourceName);
  const destPath = join(outDir, sourceName);
  if (!existsSync(srcPath)) {
    if (required) {
      throw new Error(`Required directory missing: ${srcPath}`);
    }
    mkdirSync(destPath, { recursive: true });
    return;
  }
  cpSync(srcPath, destPath, { recursive: true });
}

function countScreenshotFiles(dir: string): number {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).filter((name) => !name.startsWith('.') && /\.(png|jpe?g)$/i.test(name)).length;
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  copyEntryDirectory('game', true);
  copyEntryDirectory('screenshots', false);

  const shotCount = countScreenshotFiles(join(outDir, 'screenshots'));
  if (shotCount < 3 || shotCount > 4) {
    console.warn(`Warning: expected 3-4 screenshots, found ${shotCount}`);
  }

  try {
    const dossierBytes = buildDossier(outDir, caps);
    writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      const limitTag = err.limit ? ` [${err.limit}]` : '';
      console.error(`Solarina Grand Prix dossier error${limitTag}: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
