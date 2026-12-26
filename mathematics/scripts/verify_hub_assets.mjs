#!/usr/bin/env node
/**
 * Standalone integrity checker for «НМТ Хаб» integration.
 * Verifies:
 *  - public/data/nmt_manifest.json exists and lists all 53 tests (2007–2026)
 *  - all 20 year shards (y2007.json..y2026.json) exist in both src/data/archive and public/data/archive
 *  - every single task (1,627 total) has full: true, real text+LaTeX (zero condImg/expImg screenshots), and a valid answer
 *  - zero unbalanced $ delimiters in q/opts/matchRows/matchCols/explanation fields
 *  - zero .svg image references and every PNG/JPG/WebP path exists on disk under public/
 */
import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('public/data/nmt_manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('FAIL: Missing public/data/nmt_manifest.json');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const validCols = new Set(['А', 'Б', 'В', 'Г', 'Д']);
const hasOddDollar = (s) =>
  typeof s === 'string' && ((s.replace(/\\\$/g, '').match(/\$/g) || []).length % 2 === 1);

let totalTasks = 0;
let fullTasks = 0;
let checkedAssets = 0;
let cardRefs = 0;
const errors = [];
const seenTests = new Set();

const referencedPublicPaths = new Set();

for (const year of manifest.years) {
  const srcShard = path.resolve(`src/data/archive/y${year}.json`);
  const pubShard = path.resolve(`public/data/archive/y${year}.json`);
  if (!fs.existsSync(srcShard)) {
    errors.push(`Missing src shard: ${srcShard}`);
    continue;
  }
  if (!fs.existsSync(pubShard)) {
    errors.push(`Missing public shard: ${pubShard}`);
    continue;
  }
  const tasks = JSON.parse(fs.readFileSync(pubShard, 'utf8'));
  for (const t of tasks) {
    totalTasks++;
    seenTests.add(t.testId);
    if (t.full) fullTasks++;
    else errors.push(`${t.id}: full !== true`);

    if (t.condImg || t.expImg) {
      cardRefs++;
      errors.push(`${t.id}: unexpected full-page screenshot ref (condImg/expImg)`);
    }
    if (t.id === '2026_demo#21' && (!Array.isArray(t.imgExps) || t.imgExps.length < 2)) {
      errors.push('2026_demo#21 must include its 2 explanation diagrams in imgExps');
    }
    if (t.id === '2008_main#19' && (!Array.isArray(t.imgExps) || t.imgExps.length === 0 || !t.hasDual)) {
      errors.push('2008_main#19 must include its explanation diagram and hasDual=true');
    }

    if (t.kind === 'choice' && !validCols.has(t.ans)) {
      errors.push(`${t.id}: invalid choice ans "${t.ans}"`);
    } else if (
      t.kind === 'match' &&
      (!Array.isArray(t.matchAns) || t.matchAns.length < 3 || !t.matchAns.every((v) => validCols.has(v)))
    ) {
      errors.push(`${t.id}: invalid match ans ${JSON.stringify(t.matchAns)}`);
    } else if (t.kind === 'numeric' && (!t.numAns || !String(t.numAns).trim())) {
      errors.push(`${t.id}: missing numAns`);
    } else if (t.kind === 'multi_numeric' && (!Array.isArray(t.multiAns) || t.multiAns.length < 2)) {
      errors.push(`${t.id}: invalid multiAns`);
    } else if (t.kind === 'open' && !t.openAns) {
      errors.push(`${t.id}: open task missing openAns`);
    }

    for (const field of [
      t.q,
      t.method,
      t.step1,
      t.step2,
      t.step3,
      t.origExp,
      ...(t.opts ?? []),
      ...(t.matchRows ?? []),
      ...(t.matchCols ?? []),
    ]) {
      if (hasOddDollar(field)) {
        errors.push(`${t.id}: unbalanced $ in "${String(field).slice(0, 60)}"`);
      }
    }

    const imgPaths = [
      ...(t.imgs ?? []),
      ...(t.imgExps ?? []),
      ...(t.optImgs ?? []),
      ...(t.matchRowImgs ?? []),
      ...(t.matchColImgs ?? []),
    ];
    for (const p of imgPaths) {
      checkedAssets++;
      referencedPublicPaths.add(p.replace(/^\//, ''));
      if (p.toLowerCase().endsWith('.svg')) {
        errors.push(`${t.id}: forbidden SVG reference ${p}`);
      }
      if (p.includes('/diagrams/cards/')) {
        cardRefs++;
        errors.push(`${t.id}: forbidden full-card path ${p}`);
      }
      const disk = path.resolve('public', p.replace(/^\//, ''));
      if (!fs.existsSync(disk)) {
        errors.push(`${t.id}: missing asset ${p}`);
      }
    }
  }
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

for (const diskFile of walkFiles(path.resolve('public'))) {
  const rel = path.relative(path.resolve('public'), diskFile).replace(/\\/g, '/');
  const low = rel.toLowerCase();
  if (low.endsWith('.pdf')) errors.push(`Unexpected PDF file left in public/: ${rel}`);
  if (low.endsWith('.svg')) errors.push(`Unexpected SVG file left in public/: ${rel}`);
  if (rel.startsWith('diagrams/official/') && !referencedPublicPaths.has(rel)) {
    errors.push(`Orphaned unreferenced official diagram on disk: ${rel}`);
  }
}
if (fs.existsSync(path.resolve('public/diagrams/cards'))) {
  errors.push('Obsolete public/diagrams/cards directory still exists');
}

if (manifest.totalTests !== 53 || seenTests.size !== 53) {
  errors.push(`Expected 53 tests, got manifest=${manifest.totalTests}, shards=${seenTests.size}`);
}
if (totalTasks !== manifest.totalTasks || fullTasks !== totalTasks) {
  errors.push(`Task count mismatch: manifest=${manifest.totalTasks}, actual=${totalTasks}, full=${fullTasks}`);
}
if (manifest.pdfCardTasks !== 0 || cardRefs !== 0) {
  errors.push(`Expected 0 PDF screenshot cards, got manifest=${manifest.pdfCardTasks}, refs=${cardRefs}`);
}
if (!manifest.recommendedFirstTestId || !seenTests.has(manifest.recommendedFirstTestId)) {
  errors.push(`Invalid recommendedFirstTestId: ${manifest.recommendedFirstTestId}`);
}
if (manifest.greedySequence.some((s) => s.step == null || s.newTemplatesCount == null || s.cumulativePercent == null)) {
  errors.push('Manifest greedySequence contains null/undefined fields');
}

if (errors.length > 0) {
  console.error(`FAIL: ${errors.length} error(s):`);
  errors.slice(0, 30).forEach((e) => console.error('  -', e));
  process.exit(1);
}

console.log(
  `OK: ${seenTests.size} tests, ${totalTasks}/${totalTasks} full text+LaTeX tasks, ` +
    `0 PDF/SVG artifacts, ${checkedAssets} verified diagram references (${referencedPublicPaths.size} unique files), ` +
    `greedy first test: ${manifest.recommendedFirstTestId}.`
);
