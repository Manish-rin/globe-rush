#!/usr/bin/env node
/**
 * Builds a clean GameMonetize-ready dist.zip with index.html directly at the ZIP root!
 * Usage: node scripts/package-zip.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT_ZIP = path.join(ROOT, 'globe-rush-gamemonetize.zip');

fs.rmSync(DIST, { recursive: true, force: true });
fs.rmSync(OUT_ZIP, { force: true });
fs.mkdirSync(DIST, { recursive: true });

// Copy only runtime assets needed by the browser (excludes data-src & scripts!)
const copyItems = [
  ['index.html', 'index.html'],
  ['styles', 'styles'],
  ['src', 'src'],
  ['public/data', 'data'],
];

for (const [srcRel, dstRel] of copyItems) {
  const srcPath = path.join(ROOT, srcRel);
  const dstPath = path.join(DIST, dstRel);
  fs.cpSync(srcPath, dstPath, { recursive: true });
}

// Re-point fetch('./data/world-official.json') cleanly to dist/data/world-official.json
execFileSync('zip', ['-r', '-9', OUT_ZIP, '.'], { cwd: DIST, stdio: 'inherit' });

const stat = fs.statSync(OUT_ZIP);
console.log(`\n✅ Created ${OUT_ZIP} (${(stat.size / 1024).toFixed(1)} KB)`);
console.log('ℹ️  index.html is at the root of the ZIP and ready for GameMonetize upload.');
