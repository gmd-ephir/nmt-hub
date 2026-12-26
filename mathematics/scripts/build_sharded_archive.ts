import fs from 'node:fs';
import path from 'node:path';
import { TASKS_DATA } from '../src/data/allTasks';
import { CompactTask, MatchColKey, TaskKind } from '../src/data/archiveTypes';
import { getGreedyPlan, parseTestYear } from '../src/analytics';
import { getTaskMaxScore } from '../src/lib/trainer';
import { RICH_TASK_OVERRIDES } from './rich_tasks_data';
import { RICH_TASK_OVERRIDES_2024_2025 } from './rich_tasks_2024_2025';

const ALL_RICH_OVERRIDES = {
  ...RICH_TASK_OVERRIDES,
  ...RICH_TASK_OVERRIDES_2024_2025,
};

interface ExtractedTask {
  qNum: number;
  kind: TaskKind;
  matchRows: number | null;
  openMax: number | null;
  topic: string | null;
  parsedAns: string | string[] | null;
  ansRaw: string;
  needsVisual: boolean;
  condImg: string;
  expImg: string;
  qPreview?: string;
}

interface ExtractedTest {
  testId: string;
  expected: number;
  found: number;
  visCount: number;
  tasks: ExtractedTask[];
}

interface VerifiedAnswers {
  numeric: Record<string, string>;
  multi_numeric: Record<string, string[]>;
  open: Record<string, string>;
}

interface TranscribedTask {
  q: string;
  opts?: string[];
  matchRows?: string[];
  matchCols?: string[];
  method?: string;
  step1?: string;
  step2?: string;
  step3?: string;
  origExp?: string;
  hasCondDiagram?: boolean;
  hasExpDiagram?: boolean;
  optsAreImages?: boolean;
  matchRowsAreImages?: boolean;
  matchColsAreImages?: boolean;
}

interface MappedDiagram {
  qNum: number;
  phase: 'cond' | 'exp';
  file: string;
  page: number;
  objNum: number;
  w: number;
  h: number;
  xPt: number;
  wPt: number;
  hPt: number;
  yTopPt: number;
  yBotPt: number;
}

interface MappedTest {
  testId: string;
  byQuestion: Record<string, { cond: MappedDiagram[]; exp: MappedDiagram[] }>;
}

const OUT_DIR = path.resolve('src/data/archive');
const PUBLIC_DATA_DIR = path.resolve('public/data');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });

const extractedTests: Record<string, ExtractedTest> = JSON.parse(
  fs.readFileSync(path.resolve('scripts/all_zno_extracted.json'), 'utf8')
);
const verifiedAnswers: VerifiedAnswers = JSON.parse(
  fs.readFileSync(path.resolve('scripts/verified_zno_answers.json'), 'utf8')
);
const transcribedCache: Record<string, TranscribedTask> = JSON.parse(
  fs.readFileSync(path.resolve('scripts/transcribed_zno_cache.json'), 'utf8')
);
const officialDiagrams: Record<string, MappedTest> = JSON.parse(
  fs.readFileSync(path.resolve('scripts/official_diagrams_mapped.json'), 'utf8')
);

/**
 * Remove Chrome PDF page-break duplicate XObjects (same objNum appearing at the very
 * bottom of page N and repeated at the very top of page N+1), while keeping
 * intentionally reused option images (e.g. 2010_session2#20 options В and Г).
 */
function smartDedup(arr: MappedDiagram[]): MappedDiagram[] {
  const out: MappedDiagram[] = [];
  for (const x of arr) {
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.objNum === x.objNum &&
      x.page === prev.page + 1 &&
      prev.yTopPt > 650 &&
      x.yTopPt < 50
    ) {
      continue;
    }
    out.push(x);
  }
  return out;
}

/**
 * Split the two matching tasks where BOTH left column (1–4) and right column (А–Д)
 * contain embedded diagram images.
 */
function splitDualMatchImages(
  id: string,
  cond: MappedDiagram[]
): { rowImgs: string[]; colImgs: string[] } | null {
  if (id === '2013_session1#21' && cond.length === 9) {
    const rowSet = new Set([269, 270, 271, 272]);
    return {
      rowImgs: cond.filter((x) => rowSet.has(x.objNum)).map((x) => x.file),
      colImgs: cond.filter((x) => !rowSet.has(x.objNum)).map((x) => x.file),
    };
  }
  if (id === '2017_add#24' && cond.length === 9) {
    return {
      rowImgs: cond.filter((x) => x.xPt < 200).map((x) => x.file),
      colImgs: cond.filter((x) => x.xPt >= 200).map((x) => x.file),
    };
  }
  return null;
}

function stripOptionPrefix(s: string): string {
  return s
    .trim()
    .replace(/^[АБВГДA-E]\s*[).]\s+(?=\S)/, '')
    .trim();
}

function stripRowPrefix(s: string): string {
  return s
    .trim()
    .replace(/^[1-4]\s*[).]\s+(?=\S)/, '')
    .trim();
}

const PURE_LATEX_RE =
  /\\(?:frac|dfrac|tfrac|sqrt|begin|log|ln|lg|sin|cos|tg|ctg|operatorname|pi|infty|angle|vec|overrightarrow|mathbb|cup|cap|le|ge|neq|approx|circ|cdot|times|pm|triangle|Delta|parallel|perp|in|notin|emptyset)\b/;
const BARE_INTERVAL_RE = /^[\[(]\s*[-+\\a-zA-Z0-9,{}.\s/]+;\s*[-+\\a-zA-Z0-9,{}.\s/]+[\])](?:\s*\\cup\s*[\[(][^()\[\]]+[\])])?$/;
const CYRILLIC_WORD_RE = /[А-Яа-яІіЇїЄєҐґ]{2,}/;

/** Wrap pure LaTeX expressions or bare numeric intervals in inline `$...$`. */
function ensureInlineMathIfPureLatex(raw: string): string {
  const s = raw.trim();
  if (!s || s.includes('$')) return s;
  if (CYRILLIC_WORD_RE.test(s)) return s;
  if (PURE_LATEX_RE.test(s) || BARE_INTERVAL_RE.test(s)) {
    return `$${s}$`;
  }
  return s;
}

/** Wrap stray bare `\begin{cases}...\end{cases}` blocks inside prose when not already in `$...$`. */
function wrapBareLatexEnvs(raw: string): string {
  if (!raw || !raw.includes('\\begin{')) return raw;
  // Split by existing $...$ segments so we only touch text outside math mode
  const parts = raw.split(/(\$\$[\s\S]*?\$\$|\$[^$]*\$)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part; // already in math mode
      return part.replace(/\\begin\{(cases|aligned|pmatrix|bmatrix)\}[\s\S]*?\\end\{\1\}/g, (m) => `$${m}$`);
    })
    .join('');
}

function polishMathField(raw: string | undefined): string | undefined {
  if (!raw) return raw;
  return wrapBareLatexEnvs(raw.replace(/\\n/g, '\n').trim());
}

function hasOddDollar(s: string | undefined): boolean {
  if (!s) return false;
  return ((s.replace(/\\\$/g, '').match(/\$/g) || []).length % 2) === 1;
}

function buildCompactTasks(): void {
  const byYear = new Map<number, CompactTask[]>();
  const allTasks: CompactTask[] = [];
  let fullCount = 0;
  let dualCount = 0;
  let latexConvertedCount = 0;
  let unbalancedDollarCount = 0;
  const missingDiagrams: string[] = [];
  const invalidTasks: string[] = [];
  const svgRefs: string[] = [];
  const unbalancedSamples: string[] = [];

  const extractedMap = new Map<string, ExtractedTask>();
  for (const [testId, testObj] of Object.entries(extractedTests)) {
    for (const q of testObj.tasks) {
      extractedMap.set(`${testId}#${q.qNum}`, q);
    }
  }

  for (const t of TASKS_DATA) {
    const year = parseTestYear(t.testId);
    const id = `${t.testId}#${t.qNum}`;
    const override = ALL_RICH_OVERRIDES[id];
    const extracted = extractedMap.get(id);
    const transcribed = transcribedCache[id];

    let base: CompactTask;

    if (override) {
      base = {
        id,
        testId: t.testId,
        testLabel: t.testLabel,
        year,
        qNum: t.qNum,
        sec: t.section,
        topic: t.topic,
        tpl: t.template_id,
        dec: t.decoration,
        trick: t.math_trick,
        algo: t.stepAlgorithm,
        kind: override.kind,
        q: override.q,
        full: true,
      };
      if (override.opts) base.opts = override.opts;
      if (override.optImgs) base.optImgs = override.optImgs;
      if (override.ans) base.ans = override.ans;
      if (override.matchRows) base.matchRows = override.matchRows;
      if (override.matchCols) base.matchCols = override.matchCols;
      if (override.matchAns) base.matchAns = override.matchAns;
      if (override.numAns) base.numAns = override.numAns;
      if (override.multiAns) base.multiAns = override.multiAns;
      const rawMap = officialDiagrams[t.testId]?.byQuestion?.[String(t.qNum)] ?? { cond: [], exp: [] };
      const condDiagrams = smartDedup(rawMap.cond ?? []);
      const expDiagrams = smartDedup(rawMap.exp ?? []);

      if (override.imgs) base.imgs = [...override.imgs];
      // Add mapped condition diagrams if task has no graphic options/rows/cols (and preserve 2024_session1#4 cylinder as explanation-only)
      if (
        !override.optImgs?.length &&
        !override.matchRowImgs?.length &&
        !override.matchColImgs?.length &&
        id !== '2024_session1#4' &&
        condDiagrams.length > 0
      ) {
        const mergedCond = [...(base.imgs ?? [])];
        for (const d of condDiagrams) {
          if (!mergedCond.includes(d.file)) mergedCond.push(d.file);
        }
        if (mergedCond.length > 0) base.imgs = mergedCond;
      }

      if (override.imgExps) base.imgExps = [...override.imgExps];
      if (expDiagrams.length > 0) {
        const mergedExp = [...(base.imgExps ?? [])];
        for (const d of expDiagrams) {
          if (!mergedExp.includes(d.file)) mergedExp.push(d.file);
        }
        if (mergedExp.length > 0) base.imgExps = mergedExp;
      }

      if (override.exp) base.exp = override.exp;
      if (override.origExp) base.origExp = override.origExp;
      if (override.method) base.method = override.method;
      if (override.step1) base.step1 = override.step1;
      if (override.step2) base.step2 = override.step2;
      if (override.step3) base.step3 = override.step3;
      if (base.imgs?.length && base.imgExps?.length) {
        base.hasDual = true;
        dualCount++;
      }
      if (override.reconstructedImg) base.reconstructedImg = override.reconstructedImg;
      fullCount++;
    } else if (extracted && transcribed) {
      const openOverride = verifiedAnswers.open[id];
      const numericOverride = verifiedAnswers.numeric[id];
      const multiOverride = verifiedAnswers.multi_numeric[id];

      const effectiveKind: TaskKind = openOverride
        ? 'open'
        : multiOverride
          ? 'multi_numeric'
          : numericOverride
            ? 'numeric'
            : extracted.kind;

      // Exact official diagram images mapped from the PDF (never full-page text screenshots!)
      const rawMap = officialDiagrams[t.testId]?.byQuestion?.[String(t.qNum)] ?? { cond: [], exp: [] };
      const condDiagrams = smartDedup(rawMap.cond ?? []);
      const expDiagrams = smartDedup(rawMap.exp ?? []);

      base = {
        id,
        testId: t.testId,
        testLabel: t.testLabel,
        year,
        qNum: t.qNum,
        sec: t.section,
        topic: t.topic,
        tpl: t.template_id,
        dec: t.decoration,
        trick: t.math_trick,
        algo: t.stepAlgorithm,
        kind: effectiveKind,
        q: polishMathField(transcribed.q) ?? transcribed.q,
        full: true,
        method:
          polishMathField(transcribed.method) ||
          (t.math_trick && t.math_trick !== 'без прихованого трюку' ? t.math_trick : t.template_id),
        step1: polishMathField(transcribed.step1) || `Офіційна тема: ${t.topic}.`,
        step2: polishMathField(transcribed.step2) || t.stepAlgorithm,
      };

      if (transcribed.origExp) {
        base.origExp = polishMathField(transcribed.origExp);
      }

      // Attach verified official answers & transcribed options/rows/cols
      if (effectiveKind === 'choice') {
        const ans = typeof extracted.parsedAns === 'string' ? extracted.parsedAns.trim() : '';
        if (!['А', 'Б', 'В', 'Г', 'Д'].includes(ans)) {
          invalidTasks.push(`${id}: invalid choice ans "${ans}"`);
        } else {
          base.ans = ans as MatchColKey;
        }

        const rawOpts = (transcribed.opts ?? []).map((o) =>
          ensureInlineMathIfPureLatex(stripOptionPrefix(o))
        );
        const optCount = rawOpts.length === 4 || rawOpts.length === 5 ? rawOpts.length : 5;
        const letters = ['А', 'Б', 'В', 'Г', 'Д'].slice(0, optCount);

        if (transcribed.optsAreImages && condDiagrams.length === optCount) {
          base.optImgs = condDiagrams.map((d) => d.file);
          base.opts = letters;
        } else if (transcribed.optsAreImages && condDiagrams.length === optCount + 1) {
          base.imgs = [condDiagrams[0].file];
          base.optImgs = condDiagrams.slice(1).map((d) => d.file);
          base.opts = letters;
        } else {
          base.opts = rawOpts.length >= 4 ? rawOpts : letters;
          if (condDiagrams.length > 0) {
            base.imgs = condDiagrams.map((d) => d.file);
          }
        }

        base.step3 = polishMathField(transcribed.step3) || `Правильна відповідь: **${ans}**.`;
      } else if (effectiveKind === 'match') {
        const arr = Array.isArray(extracted.parsedAns) ? extracted.parsedAns : [];
        if (arr.length === 0 || !arr.every((v) => ['А', 'Б', 'В', 'Г', 'Д'].includes(v))) {
          invalidTasks.push(`${id}: invalid match ans ${JSON.stringify(arr)}`);
        } else {
          base.matchAns = arr as MatchColKey[];
        }

        const rawRows = (transcribed.matchRows ?? []).map((r) =>
          ensureInlineMathIfPureLatex(stripRowPrefix(r))
        );
        const rawCols = (transcribed.matchCols ?? []).map((c) =>
          ensureInlineMathIfPureLatex(stripOptionPrefix(c))
        );
        const expectedRows = arr.length || rawRows.length || 3;
        base.matchRows =
          rawRows.length === expectedRows
            ? rawRows
            : Array.from({ length: expectedRows }, (_, i) => rawRows[i] ?? `${i + 1}`);
        base.matchCols =
          rawCols.length === 5
            ? rawCols
            : ['А', 'Б', 'В', 'Г', 'Д'].map((l, i) => rawCols[i] ?? l);

        const dualSplit =
          transcribed.matchRowsAreImages && transcribed.matchColsAreImages
            ? splitDualMatchImages(id, condDiagrams)
            : null;

        if (dualSplit) {
          base.matchRowImgs = dualSplit.rowImgs;
          base.matchColImgs = dualSplit.colImgs;
        } else if (transcribed.matchRowsAreImages && condDiagrams.length === expectedRows) {
          base.matchRowImgs = condDiagrams.map((d) => d.file);
        } else if (transcribed.matchColsAreImages && condDiagrams.length === 5) {
          base.matchColImgs = condDiagrams.map((d) => d.file);
        } else if (transcribed.matchColsAreImages && condDiagrams.length === 6) {
          base.imgs = [condDiagrams[0].file];
          base.matchColImgs = condDiagrams.slice(1).map((d) => d.file);
        } else if (condDiagrams.length > 0) {
          base.imgs = condDiagrams.map((d) => d.file);
        }

        base.step3 =
          polishMathField(transcribed.step3) ||
          `Правильні пари: ${arr.map((v, i) => `${i + 1}–${v}`).join(', ')}.`;
      } else if (effectiveKind === 'numeric') {
        const numAns =
          numericOverride ??
          (typeof extracted.parsedAns === 'string' ? extracted.parsedAns.trim() : '');
        if (!numAns) {
          invalidTasks.push(`${id}: missing numeric ans`);
        } else {
          base.numAns = numAns;
        }
        if (condDiagrams.length > 0) base.imgs = condDiagrams.map((d) => d.file);
        base.step3 = polishMathField(transcribed.step3) || `Фінальна відповідь: **${numAns}**.`;
      } else if (effectiveKind === 'multi_numeric') {
        const multiAns =
          multiOverride ??
          (Array.isArray(extracted.parsedAns) ? extracted.parsedAns.map((x) => String(x)) : []);
        if (multiAns.length < 2) {
          invalidTasks.push(`${id}: invalid multi_numeric ans ${JSON.stringify(multiAns)}`);
        } else {
          base.multiAns = multiAns;
        }
        if (condDiagrams.length > 0) base.imgs = condDiagrams.map((d) => d.file);
        base.step3 =
          polishMathField(transcribed.step3) ||
          `Фінальні відповіді: ${multiAns.map((v, i) => `${i + 1}) ${v}`).join('; ')}.`;
      } else if (effectiveKind === 'open') {
        base.openAns = openOverride ?? 'Див. офіційне розв’язання нижче.';
        base.openMaxScore = extracted.openMax ?? 4;
        if (condDiagrams.length > 0) base.imgs = condDiagrams.map((d) => d.file);
        base.step3 = polishMathField(transcribed.step3) || `Еталонна відповідь: ${base.openAns}`;
      }

      if (expDiagrams.length > 0) {
        base.imgExps = expDiagrams.map((d) => d.file);
      }
      if (base.imgs?.length && base.imgExps?.length) {
        base.hasDual = true;
        dualCount++;
      }

      latexConvertedCount++;
      fullCount++;
    } else {
      invalidTasks.push(
        `${id}: missing ${!extracted ? 'extracted' : 'transcribed'} data!`
      );
      continue;
    }

    // Check balanced LaTeX delimiters
    for (const field of [
      base.q,
      base.method,
      base.step1,
      base.step2,
      base.step3,
      base.origExp,
      ...(base.opts ?? []),
      ...(base.matchRows ?? []),
      ...(base.matchCols ?? []),
    ]) {
      if (hasOddDollar(field)) {
        unbalancedDollarCount++;
        if (unbalancedSamples.length < 15) unbalancedSamples.push(`${id}: ${String(field).slice(0, 80)}`);
      }
    }

    const allImgs = [
      ...(base.imgs ?? []),
      ...(base.imgExps ?? []),
      ...(base.optImgs ?? []),
      ...(base.matchRowImgs ?? []),
      ...(base.matchColImgs ?? []),
    ];
    for (const imgPath of allImgs) {
      if (imgPath.toLowerCase().endsWith('.svg')) {
        svgRefs.push(`${id}: ${imgPath}`);
      }
      const diskPath = path.resolve('public', imgPath.replace(/^\//, ''));
      if (!fs.existsSync(diskPath)) {
        missingDiagrams.push(`${id}: ${imgPath}`);
      }
    }

    allTasks.push(base);
    const list = byYear.get(year) ?? [];
    list.push(base);
    byYear.set(year, list);
  }

  if (invalidTasks.length > 0) {
    console.error('Invalid tasks:', invalidTasks.slice(0, 30));
    process.exit(1);
  }
  if (svgRefs.length > 0) {
    console.error('Forbidden SVG refs found:', svgRefs.slice(0, 30));
    process.exit(1);
  }
  if (missingDiagrams.length > 0) {
    console.error('Missing diagram assets:', missingDiagrams.slice(0, 30));
    process.exit(1);
  }
  if (unbalancedDollarCount > 0) {
    console.warn(`WARN: ${unbalancedDollarCount} fields with odd $ count:`, unbalancedSamples);
  }

  const years = Array.from(byYear.keys()).sort((a, b) => a - b);
  let totalWritten = 0;

  for (const year of years) {
    const tasks = byYear.get(year)!;
    tasks.sort((a, b) => a.testId.localeCompare(b.testId) || a.qNum - b.qNum);
    const lines = tasks.map((item) => '  ' + JSON.stringify(item));
    const jsonContent = '[\n' + lines.join(',\n') + '\n]\n';
    fs.writeFileSync(path.join(OUT_DIR, `y${year}.json`), jsonContent, 'utf8');
    // Mirror ready-to-fetch JSON shards into public/data/archive/ for external hub consumption
    const pubArchiveDir = path.join(PUBLIC_DATA_DIR, 'archive');
    fs.mkdirSync(pubArchiveDir, { recursive: true });
    fs.writeFileSync(path.join(pubArchiveDir, `y${year}.json`), jsonContent, 'utf8');
    totalWritten += tasks.length;
  }

  // Remove any stale shard files outside current years
  const validFiles = new Set(years.map((y) => `y${y}.json`));
  for (const dir of [OUT_DIR, path.join(PUBLIC_DATA_DIR, 'archive')]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (/^y\d{4}\.json$/.test(f) && !validFiles.has(f)) {
        fs.unlinkSync(path.join(dir, f));
      }
    }
  }

  // Build greedy plan order so manifest embeds recommended order for external hubs
  const greedyPlan = getGreedyPlan(TASKS_DATA, []);
  const greedyRankByTest = new Map<string, number>();
  greedyPlan.steps.forEach((s, idx) => greedyRankByTest.set(s.testId, idx + 1));

  const byTest = new Map<string, CompactTask[]>();
  for (const t of allTasks) {
    const arr = byTest.get(t.testId) ?? [];
    arr.push(t);
    byTest.set(t.testId, arr);
  }

  const testsManifest = Array.from(byTest.entries())
    .map(([testId, tasks]) => {
      const sorted = [...tasks].sort((a, b) => a.qNum - b.qNum);
      const counts = { choice: 0, match: 0, numeric: 0, multi_numeric: 0, open: 0 };
      const assetSet = new Set<string>();
      let maxScore = 0;
      for (const task of sorted) {
        counts[task.kind]++;
        maxScore += getTaskMaxScore(task);
        task.imgs?.forEach((p) => assetSet.add(p));
        task.imgExps?.forEach((p) => assetSet.add(p));
        task.optImgs?.forEach((p) => assetSet.add(p));
        task.matchRowImgs?.forEach((p) => assetSet.add(p));
        task.matchColImgs?.forEach((p) => assetSet.add(p));
      }
      const year = sorted[0].year;
      return {
        testId,
        testLabel: sorted[0].testLabel,
        year,
        mode: 'rich_verbatim' as const,
        totalTasks: sorted.length,
        maxScore,
        fullCount: sorted.filter((x) => x.full).length,
        counts,
        greedyOrder: greedyRankByTest.get(testId) ?? null,
        shardUrl: `/data/archive/y${year}.json`,
        assetCount: assetSet.size,
      };
    })
    .sort((a, b) => b.year - a.year || a.testId.localeCompare(b.testId));

  const manifest = {
    version: '3.0.0',
    generatedAt: new Date().toISOString(),
    totalTests: testsManifest.length,
    totalTasks: totalWritten,
    fullTasks: fullCount,
    richVerbatimTasks: fullCount,
    latexConvertedTasks: latexConvertedCount,
    pdfCardTasks: 0,
    years,
    recommendedFirstTestId:
      greedyPlan.recommendedNext?.testId ??
      testsManifest[testsManifest.length - 1]?.testId ??
      '2007_main',
    greedySequence: greedyPlan.steps.map((s) => ({
      step: s.stepIndex,
      testId: s.testId,
      testLabel: s.testLabel,
      newTemplatesCount: s.newCount,
      cumulativePercent: s.cumulativePct,
    })),
    assetRoots: ['/diagrams/official/'],
    shardUrlPattern: '/data/archive/y{year}.json',
    tests: testsManifest,
  };

  fs.writeFileSync(
    path.join(PUBLIC_DATA_DIR, 'nmt_manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );

  console.log(
    `Sharded ${totalWritten} tasks across ${years.length} JSON files (y${years[0]}..y${years[years.length - 1]}). ` +
      `Full interactive LaTeX: ${fullCount}/${totalWritten} (hand-crafted: ${fullCount - latexConvertedCount}, PDF-to-LaTeX: ${latexConvertedCount}, PDF screenshot cards: 0). ` +
      `Dual-diagram tasks: ${dualCount}. Tests in manifest: ${testsManifest.length}. ` +
      `Unbalanced $ fields: ${unbalancedDollarCount}. ` +
      `Greedy first test: ${manifest.recommendedFirstTestId}.`
  );
}

buildCompactTasks();
