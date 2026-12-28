import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseFlexibleNumber,
  numbersEqual,
  gradeTask,
  getTaskMaxScore,
  rawToNmt200,
  selectSmartQueue,
  splitBridgeLines,
  buildDistilledExplanation,
  computeTemplateStats,
} from './trainer';
import {
  createMemoryStorageAdapter,
  loadNmtState,
  loadVariantProgress,
  saveNmtState,
  saveVariantProgress,
  buildStorageKey,
  findFirstUnsolvedTaskIndex,
} from './storage';
import { resolveNmtAssetUrl, createHubSyncAdapter } from './hubExport';
import { CompactTask } from '../data/archiveTypes';

const sampleChoice: CompactTask = {
  id: '2026_s1#1',
  testId: '2026_session1',
  testLabel: 'НМТ-2026 (1 сесія)',
  year: 2026,
  qNum: 1,
  sec: 'Числа і вирази',
  topic: 'Дійсні числа',
  tpl: 'Пропорція',
  dec: 'акція в магазині',
  trick: 'без прихованого трюку',
  algo: 'Скласти пропорцію',
  kind: 'choice',
  q: 'Питання',
  opts: ['1', '2', '3', '4', '5'],
  ans: 'В',
  full: true,
};

const sampleMatch: CompactTask = {
  ...sampleChoice,
  id: '2026_s1#16',
  qNum: 16,
  kind: 'match',
  matchRows: ['r1', 'r2', 'r3'],
  matchCols: ['c1', 'c2', 'c3', 'c4', 'c5'],
  matchAns: ['Г', 'А', 'Д'],
};

const sampleNumeric: CompactTask = {
  ...sampleChoice,
  id: '2026_s1#20',
  qNum: 20,
  kind: 'numeric',
  numAns: '4,8',
};

const sampleMulti: CompactTask = {
  ...sampleChoice,
  id: '2026_s1#21',
  qNum: 21,
  kind: 'multi_numeric',
  multiAns: ['2', '-3,5'],
};

const sampleOpen: CompactTask = {
  ...sampleChoice,
  id: '2007_m#37',
  testId: '2007_main',
  year: 2007,
  qNum: 37,
  kind: 'open',
  openAns: '6',
  openMaxScore: 6,
};

test('parseFlexibleNumber & numbersEqual handle comma, dot, spaces, unicode minus, fractions', () => {
  assert.equal(parseFlexibleNumber('4,8'), 4.8);
  assert.equal(parseFlexibleNumber('4.8'), 4.8);
  assert.equal(parseFlexibleNumber(' −2,5 '), -2.5);
  assert.equal(parseFlexibleNumber('3/4'), 0.75);
  assert.equal(parseFlexibleNumber('abc'), null);
  assert.equal(parseFlexibleNumber('1/0'), null);
  assert.equal(numbersEqual('4,8', '4.8'), true);
  assert.equal(numbersEqual('−2.5', '-2,5'), true);
  assert.equal(numbersEqual('4,9', '4.8'), false);
});

test('gradeTask scores choice, match, numeric, and multi_numeric correctly', () => {
  assert.deepEqual(gradeTask(sampleChoice, 'В').score, 1);
  assert.equal(gradeTask(sampleChoice, 'В').correct, true);
  assert.equal(gradeTask(sampleChoice, 'А').correct, false);

  const matchPartial = gradeTask(sampleMatch, ['Г', 'Б', 'Д']);
  assert.equal(matchPartial.correct, false);
  assert.equal(matchPartial.score, 2);
  assert.equal(matchPartial.maxScore, 3);

  const matchFull = gradeTask(sampleMatch, ['Г', 'А', 'Д']);
  assert.equal(matchFull.correct, true);
  assert.equal(matchFull.score, 3);

  const numOk = gradeTask(sampleNumeric, '4.8');
  assert.equal(numOk.correct, true);
  assert.equal(numOk.score, 2);

  const multiOk = gradeTask(sampleMulti, ['2', '−3,5']);
  assert.equal(multiOk.correct, true);
  assert.equal(multiOk.score, 2);

  const multiHalf = gradeTask(sampleMulti, ['2', '99']);
  assert.equal(multiHalf.correct, false);
  assert.equal(multiHalf.score, 1);

  assert.equal(getTaskMaxScore(sampleOpen), 6);
  const openFull = gradeTask(sampleOpen, { selfScore: 6 });
  assert.equal(openFull.correct, true);
  assert.equal(openFull.score, 6);
  assert.equal(openFull.maxScore, 6);

  const openPartial = gradeTask(sampleOpen, 3);
  assert.equal(openPartial.correct, false);
  assert.equal(openPartial.score, 3);

  const openClamped = gradeTask(sampleOpen, 99);
  assert.equal(openClamped.score, 6);
  assert.equal(openClamped.correct, true);

  const openBool = gradeTask(sampleOpen, false);
  assert.equal(openBool.score, 0);
  assert.equal(openBool.correct, false);
});

test('rawToNmt200 maps 0..32 scale accurately', () => {
  assert.equal(rawToNmt200(0, 32), 0);
  assert.equal(rawToNmt200(5, 32), 100);
  assert.equal(rawToNmt200(32, 32), 200);
  assert.ok((rawToNmt200(22, 32) ?? 0) > (rawToNmt200(15, 32) ?? 0));
});

test('selectSmartQueue prioritizes <75% accuracy templates over unstudied and mastered', () => {
  const tWeak: CompactTask = { ...sampleChoice, id: 't1', tpl: 'WeakTpl' };
  const tNew: CompactTask = { ...sampleChoice, id: 't2', tpl: 'NewTpl' };
  const tStrong: CompactTask = { ...sampleChoice, id: 't3', tpl: 'StrongTpl' };

  const attempts = {
    old1: { taskId: 'old1', tpl: 'WeakTpl', sec: tWeak.sec, correct: false, score: 0, maxScore: 1, userAns: 'А', at: 1 },
    old2: { taskId: 'old2', tpl: 'StrongTpl', sec: tStrong.sec, correct: true, score: 1, maxScore: 1, userAns: 'В', at: 2 },
  };
  const stats = computeTemplateStats(attempts);
  assert.equal(stats.WeakTpl.accuracy, 0);
  assert.equal(stats.StrongTpl.accuracy, 100);

  const queue = selectSmartQueue([tStrong, tNew, tWeak], attempts, { limit: 3 });
  assert.equal(queue[0].tpl, 'WeakTpl');
  assert.equal(queue[1].tpl, 'NewTpl');
  assert.equal(queue[2].tpl, 'StrongTpl');
});

test('splitBridgeLines never splits inside math/brackets/abs and extracts Ukrainian case badges', () => {
  const input =
    'Випадок D > 0: $x \\in (1; 2)$; При x ≥ 0: $|x - 3| = x - 3$ та $f(a; b) = 5$; Крок 3: відповідь 4';
  const lines = splitBridgeLines(input);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].badge, 'Випадок D > 0');
  assert.equal(lines[0].text, '$x \\in (1; 2)$');
  assert.equal(lines[1].badge, 'При x ≥ 0');
  assert.equal(lines[1].text, '$|x - 3| = x - 3$ та $f(a; b) = 5$');
  assert.equal(lines[2].badge, 'Крок 3');
  assert.equal(lines[2].text, 'відповідь 4');
});

test('buildDistilledExplanation fills defaults cleanly', () => {
  const dist = buildDistilledExplanation({
    ...sampleNumeric,
    origExp: 'Повний текст',
  });
  assert.ok(dist.method.length > 0);
  assert.ok(dist.step1.length > 0);
  assert.ok(dist.bridgeLines.length > 0);
  assert.ok(dist.step3.includes('4,8'));
  assert.equal(dist.origExp, 'Повний текст');
});

test('storage adapter respects custom prefix and migrates legacy v1 tracker key', async () => {
  const adapter = createMemoryStorageAdapter({
    nmt_math_lab_progress_v1: JSON.stringify(['2026_session1', '2022_demo']),
  });
  const migrated = await loadNmtState(adapter, 'hub_math_');
  assert.deepEqual(migrated.completedTestIds, ['2026_session1', '2022_demo']);
  assert.ok(adapter.getItem(buildStorageKey('hub_math_', 'state_v2')));

  await saveNmtState(adapter, { ...migrated, completedTestIds: ['2026_demo'] }, 'hub_math_');
  const reloaded = await loadNmtState(adapter, 'hub_math_');
  assert.deepEqual(reloaded.completedTestIds, ['2026_demo']);
});

test('hubExport helpers resolve URLs and adapt hub async storage without localStorage', async () => {
  assert.equal(resolveNmtAssetUrl('/diagrams/cards/2007_main/q1_cond.png'), '/diagrams/cards/2007_main/q1_cond.png');
  assert.equal(
    resolveNmtAssetUrl('/diagrams/cards/2007_main/q1_cond.png', 'https://cdn.example.com/nmt/'),
    'https://cdn.example.com/nmt/diagrams/cards/2007_main/q1_cond.png'
  );
  assert.equal(
    resolveNmtAssetUrl('https://other.cdn/img.png', 'https://cdn.example.com/nmt'),
    'https://other.cdn/img.png'
  );

  const store = new Map<string, string>();
  const hubAdapter = createHubSyncAdapter({
    load: async (k) => store.get(k) ?? null,
    save: async (k, v) => {
      store.set(k, v);
    },
    remove: async (k) => {
      store.delete(k);
    },
  });
  const state = await loadNmtState(hubAdapter, 'nmt_hub_');
  await saveNmtState(hubAdapter, { ...state, completedTestIds: ['2007_main'] }, 'nmt_hub_');
  const reloaded = await loadNmtState(hubAdapter, 'nmt_hub_');
  assert.deepEqual(reloaded.completedTestIds, ['2007_main']);
});

test('variant intermediate progress saves per-task answers, finds first unsolved task, and resets cleanly', async () => {
  const adapter = createMemoryStorageAdapter();
  const tasks = [sampleChoice, sampleMatch, sampleNumeric];

  await saveVariantProgress(
    adapter,
    {
      '2026_session1': {
        '2026_s1#1': { kind: 'choice', userAns: 'В', correct: true, score: 1, maxScore: 1, at: 100 },
      },
    },
    'math_'
  );

  const loaded = await loadVariantProgress(adapter, 'math_');
  assert.equal(findFirstUnsolvedTaskIndex(tasks, loaded['2026_session1']), 1);

  await saveVariantProgress(adapter, {}, 'math_');
  const cleared = await loadVariantProgress(adapter, 'math_');
  assert.deepEqual(cleared, {});
  assert.equal(findFirstUnsolvedTaskIndex(tasks, cleared['2026_session1']), 0);
});

test('sharded archive JSON integrity (20 files, 1627/1627 full text+LaTeX, zero screenshot cards, valid official diagrams)', () => {
  const archiveDir = path.resolve(process.cwd(), 'src/data/archive');
  const publicArchiveDir = path.resolve(process.cwd(), 'public/data/archive');
  const files = fs.readdirSync(archiveDir).filter((f) => /^y\d{4}\.json$/.test(f)).sort();
  assert.equal(files.length, 20, 'Expected 20 year shards (y2007..y2026)');

  let total = 0;
  let fullCount = 0;
  let dualCount = 0;
  const ids = new Set<string>();
  const testIds = new Set<string>();
  const hasOddDollar = (s?: string) =>
    typeof s === 'string' && ((s.replace(/\\\$/g, '').match(/\$/g) || []).length % 2 === 1);

  for (const file of files) {
    const raw = fs.readFileSync(path.join(archiveDir, file), 'utf8');
    assert.ok(fs.existsSync(path.join(publicArchiveDir, file)), `Missing public mirror shard ${file}`);
    const list = JSON.parse(raw) as CompactTask[];
    assert.ok(Array.isArray(list) && list.length > 0, `Empty shard ${file}`);
    for (const t of list) {
      assert.ok(!ids.has(t.id), `Duplicate id ${t.id}`);
      ids.add(t.id);
      testIds.add(t.testId);
      total++;
      if (t.full) fullCount++;
      if (t.hasDual) dualCount++;

      assert.equal(t.condImg, undefined, `Unexpected condImg screenshot on ${t.id}`);
      assert.equal(t.expImg, undefined, `Unexpected expImg screenshot on ${t.id}`);
      assert.ok(!hasOddDollar(t.q), `Unbalanced $ in q for ${t.id}`);
      if (t.opts) {
        for (const o of t.opts) assert.ok(!hasOddDollar(o), `Unbalanced $ in opt for ${t.id}`);
      }

      const allPaths = [
        ...(t.imgs ?? []),
        ...(t.imgExps ?? []),
        ...(t.optImgs ?? []),
        ...(t.matchRowImgs ?? []),
        ...(t.matchColImgs ?? []),
      ];
      for (const p of allPaths) {
        const diskPath = path.resolve(process.cwd(), 'public', p.replace(/^\//, ''));
        assert.ok(fs.existsSync(diskPath), `Missing image asset ${p} for ${t.id}`);
        assert.ok(!p.endsWith('.svg'), `Unexpected reconstructed SVG ${p} for ${t.id}`);
        assert.ok(!p.includes('/diagrams/cards/'), `Forbidden full-card path ${p} for ${t.id}`);
      }
      if (t.id === '2026_demo#21') {
        assert.ok(t.imgExps && t.imgExps.length === 2, '2026_demo#21 must include 2 explanation diagrams');
      }
      if (t.id === '2008_main#19') {
        assert.ok(t.imgExps && t.imgExps.length >= 1 && t.hasDual, '2008_main#19 must include explanation diagram');
      }
    }
  }

  assert.equal(testIds.size, 53);
  assert.equal(total, 1627);
  assert.equal(fullCount, 1627);
  assert.ok(dualCount >= 180, `Expected >=180 dual-diagram tasks, got ${dualCount}`);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio')), false, 'PDF dir should be deleted');
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/diagrams/cards')), false, 'PDF cards dir should be deleted');

  const manifestPath = path.resolve(process.cwd(), 'public/data/nmt_manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'Missing public/data/nmt_manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.totalTests, 53);
  assert.equal(manifest.fullTasks, 1627);
  assert.equal(manifest.pdfCardTasks, 0);
  assert.equal(manifest.recommendedFirstTestId, '2007_main');
});
