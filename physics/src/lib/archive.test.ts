import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { EXAM_TESTS } from './database';
import {
  ALL_ARCHIVE_TASKS,
  ARCHIVE_BY_TEST,
  ARCHIVE_WITH_DUAL_IMAGES,
  ARCHIVE_WITH_IMAGES,
  isNumericMatch,
  normalizeNumericAnswer,
} from './archiveLoader';

test('full 2007–2026 archive contains all 45 tests and 1,447 tasks', () => {
  assert.equal(ALL_ARCHIVE_TASKS.length, 1447);
  assert.equal(EXAM_TESTS.length, 45);
  for (const exam of EXAM_TESTS) {
    const tasks = ARCHIVE_BY_TEST.get(exam.id);
    assert.ok(tasks && tasks.length > 0, `Missing archive tasks for test ${exam.id}`);
  }
});

test('archive preserves image and dual-image coverage counts', () => {
  assert.ok(
    ARCHIVE_WITH_IMAGES.length >= 360,
    `Expected >=360 tasks with question images, got ${ARCHIVE_WITH_IMAGES.length}`,
  );
  assert.ok(
    ARCHIVE_WITH_DUAL_IMAGES.length >= 140,
    `Expected >=140 tasks with dual images, got ${ARCHIVE_WITH_DUAL_IMAGES.length}`,
  );
});

test('every image referenced in archive exists locally under public/ with non-zero bytes', () => {
  const publicDir = path.join(process.cwd(), 'public');
  const checked = new Set<string>();
  const missing: string[] = [];

  const checkPath = (rel: string | null | undefined, taskId: string) => {
    if (!rel) return;
    const normalized = rel.replace(/^\/+/, '');
    if (checked.has(normalized)) return;
    checked.add(normalized);
    const full = path.join(publicDir, normalized);
    if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
      missing.push(`${taskId}: ${normalized}`);
    }
  };

  for (const task of ALL_ARCHIVE_TASKS) {
    for (const img of task.imgs ?? []) checkPath(img, task.id);
    for (const img of task.imgExps ?? []) checkPath(img, task.id);
    for (const img of task.optImgs ?? []) checkPath(img, task.id);
    for (const row of task.matchRows ?? []) checkPath(row.img, task.id);
    for (const col of task.matchCols ?? []) checkPath(col.img, task.id);
  }

  assert.ok(checked.size >= 1300, `Expected >=1300 unique image refs, got ${checked.size}`);
  assert.deepEqual(missing, [], `Missing or empty image files: ${missing.slice(0, 10).join(', ')}`);
});

import { distillOfficialExplanation } from './distillExplanation';
import { PHYSICS_TEMPLATES } from './database';

test('numeric answer normalization and matching handles Ukrainian comma decimals', () => {
  assert.equal(normalizeNumericAnswer('4,8'), 4.8);
  assert.equal(normalizeNumericAnswer('  12 500 '), 12500);
  assert.equal(normalizeNumericAnswer(''), null);
  assert.equal(isNumericMatch('4,8', '4.8'), true);
  assert.equal(isNumericMatch('4.800', '4,8'), true);
  assert.equal(isNumericMatch('20', '20'), true);
  assert.equal(isNumericMatch('19', '20'), false);
});

test('distillOfficialExplanation keeps curated 3-part exp and distills raw official text', () => {
  const tpl = PHYSICS_TEMPLATES.find((t) => t.id === 'MOL-13') ?? null;
  const official = ALL_ARCHIVE_TASKS.find((t) => t.id === '2026_1_q19')!;
  const distilled = distillOfficialExplanation(official, tpl, null);
  assert.equal(distilled.source, 'distilled');
  assert.ok(distilled.given.length > 0);
  assert.ok(distilled.trickBody.length > 0);
  assert.ok(distilled.calculation.includes('4,8'));
  assert.ok(!distilled.given.startsWith('ТЕМА:'));

  const curated = distillOfficialExplanation(official, tpl, {
    id: 'cur1',
    tplId: 'MOL-13',
    q: 'Q',
    opts: ['A', 'B', 'C', 'D'],
    ans: 0,
    exp: 'Дано: $l = 0,15$ м. -> Трюк: $F = l(\\sigma_1 - \\sigma_2)$. -> Розрахунок: $F = 4,8$ мН.',
  });
  assert.equal(curated.source, 'curated');
  assert.ok(curated.given.includes('0,15'));
  assert.ok(curated.trickBody.includes('\\sigma_1'));
  assert.ok(curated.calculation.includes('4,8'));
});
