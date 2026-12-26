import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

interface ExtractedTask {
  qNum: number;
  kind: 'choice' | 'match' | 'numeric' | 'multi_numeric' | 'open';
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
  tasks: ExtractedTask[];
}

export interface TranscribedTask {
  q: string;
  opts?: string[];
  matchRows?: string[];
  matchCols?: string[];
  method: string;
  step1: string;
  step2: string;
  step3: string;
  origExp: string;
  hasCondDiagram: boolean;
  hasExpDiagram: boolean;
  optsAreImages: boolean;
  matchRowsAreImages: boolean;
  matchColsAreImages: boolean;
  model: string;
  ts: number;
}

const EXTRACTED_PATH = path.resolve('scripts/all_zno_extracted.json');
const VERIFIED_PATH = path.resolve('scripts/verified_zno_answers.json');
const CACHE_PATH = path.resolve('scripts/transcribed_zno_cache.json');
const MODEL = process.env.TRANSCRIBE_MODEL || 'gemini-3.5-flash-lite';

const args = process.argv.slice(2);
const onlyTestsArg = args.find((a) => a.startsWith('--only='));
const ONLY_TESTS = onlyTestsArg ? new Set(onlyTestsArg.slice('--only='.length).split(',').filter(Boolean)) : null;
const batchArg = args.find((a) => a.startsWith('--batch='));
const BATCH_SIZE = batchArg ? Math.max(1, parseInt(batchArg.slice('--batch='.length), 10)) : 12;
const rpmArg = args.find((a) => a.startsWith('--rpm='));
const RPM = rpmArg ? Math.max(1, parseInt(rpmArg.slice('--rpm='.length), 10)) : 13;
const maxBatchesArg = args.find((a) => a.startsWith('--max-batches='));
const MAX_BATCHES = maxBatchesArg ? Math.max(1, parseInt(maxBatchesArg.slice('--max-batches='.length), 10)) : Infinity;
const concArg = args.find((a) => a.startsWith('--concurrency='));
const CONCURRENCY = concArg ? Math.max(1, parseInt(concArg.slice('--concurrency='.length), 10)) : 2;
const FORCE = args.includes('--force');

if (!process.env.GEMINI_API_KEY) {
  console.error('Missing GEMINI_API_KEY in environment.');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING, description: 'Exact task id provided in header, e.g. 2007_main#1' },
    q: { type: Type.STRING, description: 'Full Ukrainian problem statement with ALL math in inline LaTeX $...$. Exclude option labels А-Д and matching lists.' },
    opts: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'For choice: all 4 or 5 options shown (А–Г or А–Д) WITHOUT leading letter prefixes. Wrap any math/formula/interval/system in $...$. If options are drawings/graphs, use ["Рисунок А", "Рисунок Б", ...]. Empty for non-choice.' },
    matchRows: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'For match: left items (3 or 4 strings) WITHOUT 1./2./3./4. prefixes. Wrap math in $...$. Empty for non-match.' },
    matchCols: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'For match: right items (5 strings) WITHOUT А)/Б)/В)/Г)/Д) prefixes. Wrap math in $...$. Empty for non-match.' },
    method: { type: Type.STRING, description: 'Short 1-line Ukrainian intuition / method summary (with $...$ for math).' },
    step1: { type: Type.STRING, description: 'Step 1 in Ukrainian: given data / key formula with $...$.' },
    step2: { type: Type.STRING, description: 'Step 2 in Ukrainian: concise intermediate bridge steps separated by "; " with $...$.' },
    step3: { type: Type.STRING, description: 'Step 3 in Ukrainian: final calculation and answer matching official answer, with $...$.' },
    origExp: { type: Type.STRING, description: 'Faithful full Ukrainian transcription of the explanation card with ALL formulas in inline LaTeX $...$. Omit "ТЕМА: ..." header.' },
    hasCondDiagram: { type: Type.BOOLEAN, description: 'True ONLY if condition image has a graph, geometry drawing, chart, diagram, coordinate plane, or number line.' },
    hasExpDiagram: { type: Type.BOOLEAN, description: 'True ONLY if explanation image has a graph, geometry drawing, auxiliary construction, chart, or number line.' },
    optsAreImages: { type: Type.BOOLEAN, description: 'True ONLY if choice options А–Д are drawn figures/graphs/polyhedra (not text/formulas).' },
    matchRowsAreImages: { type: Type.BOOLEAN, description: 'True ONLY if match left items 1–4 are drawn figures/graphs.' },
    matchColsAreImages: { type: Type.BOOLEAN, description: 'True ONLY if match right items А–Д are drawn figures/graphs.' },
  },
  required: [
    'id', 'q', 'opts', 'matchRows', 'matchCols',
    'method', 'step1', 'step2', 'step3', 'origExp',
    'hasCondDiagram', 'hasExpDiagram', 'optsAreImages', 'matchRowsAreImages', 'matchColsAreImages',
  ],
};

const BATCH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    items: { type: Type.ARRAY, items: ITEM_SCHEMA },
  },
  required: ['items'],
};

function cleanStr(s: string): string {
  return s.replace(/\u2212/g, '-').replace(/\s+/g, ' ').trim();
}

function stripChoicePrefix(s: string): string {
  return cleanStr(s).replace(/^[АБВГДAB][\)\.\s]+(?=\$|\S)/u, '').trim();
}

function stripRowPrefix(s: string): string {
  return cleanStr(s).replace(/^[1-4][\)\.\s]+(?=\$|\S)/, '').trim();
}

function ensureInlineMathIfPureLatex(s: string): string {
  const t = s.trim();
  if (!t || t.includes('$')) return t;
  // Detect obvious pure LaTeX or interval/system strings that model omitted $...$ around
  if (
    /^\\(?:begin|frac|sqrt|log|sin|cos|operatorname|left|pi|alpha|beta|gamma|angle|triangle|infty|varnothing|in|pm|cdot)/.test(t) ||
    /^[-+−]?\d[\d.,{}]*\s*;\s*[-+−]?\d/.test(t) ||
    /^[\[\(]\s*[-+−]?(?:\d|\\infty|\\frac|\\sqrt|\\pi)[^а-яіїєґА-ЯІЇЄҐ]*[\]\)]$/.test(t) ||
    /\\[a-zA-Z]+/.test(t) && !/[а-яіїєґА-ЯІЇЄҐ]{3,}/i.test(t)
  ) {
    return `$${t}$`;
  }
  return t;
}

function hasBalancedDollars(s: string): boolean {
  let count = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '$' && s[i - 1] !== '\\') count++;
  }
  return count % 2 === 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// Simple global RPM gate
const minIntervalMs = Math.ceil(60000 / RPM);
let nextSlotAt = 0;
async function waitRateSlot(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, nextSlotAt - now);
  nextSlotAt = Math.max(now, nextSlotAt) + minIntervalMs;
  if (wait > 0) await sleep(wait);
}

function loadCache(): Record<string, TranscribedTask> {
  if (fs.existsSync(CACHE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    } catch {
      return {};
    }
  }
  return {};
}

function saveCache(cache: Record<string, TranscribedTask>): void {
  const tmp = CACHE_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache), 'utf8');
  fs.renameSync(tmp, CACHE_PATH);
}

interface Job {
  id: string;
  testId: string;
  qNum: number;
  kind: ExtractedTask['kind'];
  matchRowsCount: number | null;
  condPath: string;
  expPath: string;
  officialAnsHint: string;
}

async function transcribeBatch(batch: Job[]): Promise<Map<string, TranscribedTask>> {
  const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [
    {
      text: [
        `You are transcribing a batch of ${batch.length} official Ukrainian ZNO/NMT math problems from PNG cards into clean Ukrainian text with KaTeX inline LaTeX.`,
        'Each task is preceded by its header `=== TASK <id> (kind=<kind>, ans=<hint>) ===` followed by COND image and optional EXP image.',
        'Return JSON `{ "items": [...] }` containing one object per task with the EXACT matching `id`.',
        'STRICT RULES:',
        '- Preserve Ukrainian text faithfully. NEVER translate to Russian or English.',
        '- Wrap EVERY math expression, formula, fraction, root, power, log, trig, equation, inequality, system (`\\begin{cases}...\\end{cases}`), interval (`$[-9; +\\infty)$`), coordinate (`$(2; -3)$`), angle, or variable in SINGLE-DOLLAR inline LaTeX `$...$` (NO `$$`, NO `\\(...\\)`).',
        '- Always wrap math inside `opts`, `matchRows`, and `matchCols` with `$...$` too!',
        '- Use Ukrainian math notation: `\\operatorname{tg}`, `\\operatorname{ctg}`, `\\le`, `\\ge`, `\\neq`, `\\in`, `\\cup`, `\\varnothing`, `^{\\circ}`, decimal comma `2{,}5`.',
        '- For `choice`: put stem in `q` and ALL options shown (4 options А–Г or 5 options А–Д) in `opts` (NO `А)`/`Б)`/`В)`/`Г)`/`Д)` prefixes).',
        '- For `match`: put prompt in `q`, exact row count (3 or 4) in `matchRows` (NO `1.`/`2.` prefixes), 5 items in `matchCols` (NO `А)`/`Б)` prefixes).',
        '- For `numeric`, `multi_numeric`, `open`: put full problem (and all sub-questions 1., 2., ...) in `q`, leave `opts`/`matchRows`/`matchCols` empty.',
        '- Strip UI noise ("Позначте відповіді", "Пропустити", "Наступне", "Впишіть відповідь", "Тест ... Запитання ...").',
        '- `hasCondDiagram` / `hasExpDiagram`: true ONLY for actual drawings, graphs, geometry figures, charts, diagrams, coordinate planes, or interval number lines (NOT text or equations).',
        '- If `opts` are 5 drawn graphs/figures/polyhedra, set `optsAreImages: true` and `opts: ["Рисунок А", "Рисунок Б", "Рисунок В", "Рисунок Г", "Рисунок Д"]`.',
        '- If `matchRows` / `matchCols` are drawn graphs/figures, set `matchRowsAreImages` / `matchColsAreImages` true and use concise Ukrainian labels like "Рисунок 1", "Рисунок 2" or "Рисунок А", ...',
        '- `origExp`: faithful full Ukrainian transcription of the EXP image using `$...$` (omit "ТЕМА: ..." line).',
        '- `method`, `step1`, `step2` (separated by `; `), `step3`: concise Ukrainian distilled solution matching the official answer.',
      ].join('\n'),
    },
  ];

  const byId = new Map<string, Job>();
  for (const job of batch) {
    byId.set(job.id, job);
    const kindNote =
      job.kind === 'match'
        ? `match (${job.matchRowsCount ?? 3} rows x 5 cols)`
        : job.kind;
    parts.push({ text: `\n=== TASK ${job.id} (kind=${kindNote}, official_ans=${job.officialAnsHint}) ===\nCOND IMAGE:` });
    parts.push({ inlineData: { mimeType: 'image/png', data: fs.readFileSync(job.condPath).toString('base64') } });
    if (fs.existsSync(job.expPath)) {
      parts.push({ text: 'EXP IMAGE:' });
      parts.push({ inlineData: { mimeType: 'image/png', data: fs.readFileSync(job.expPath).toString('base64') } });
    }
  }

  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    await waitRateSlot();
    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: BATCH_SCHEMA,
          temperature: 0.0,
          maxOutputTokens: 32768,
        },
      });
      const text = res.text ?? '';
      const parsed = JSON.parse(text) as { items?: Array<Record<string, unknown>> };
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      const result = new Map<string, TranscribedTask>();

      for (const item of rawItems) {
        const id = String(item.id || '').trim();
        const job = byId.get(id);
        if (!job) continue;

        const q = cleanStr(String(item.q || ''));
        if (!q || q.length < 4) continue;

        const entry: TranscribedTask = {
          q,
          method: cleanStr(String(item.method || '')),
          step1: cleanStr(String(item.step1 || '')),
          step2: cleanStr(String(item.step2 || '')),
          step3: cleanStr(String(item.step3 || '')),
          origExp: cleanStr(String(item.origExp || '')),
          hasCondDiagram: Boolean(item.hasCondDiagram),
          hasExpDiagram: Boolean(item.hasExpDiagram),
          optsAreImages: Boolean(item.optsAreImages),
          matchRowsAreImages: Boolean(item.matchRowsAreImages),
          matchColsAreImages: Boolean(item.matchColsAreImages),
          model: MODEL,
          ts: Date.now(),
        };

        if (job.kind === 'choice') {
          const opts = Array.isArray(item.opts)
            ? item.opts.map((x) => ensureInlineMathIfPureLatex(stripChoicePrefix(String(x || ''))))
            : [];
          if ((opts.length !== 4 && opts.length !== 5) || opts.some((x) => !x)) continue;
          entry.opts = opts;
        } else if (job.kind === 'match') {
          const rows = Array.isArray(item.matchRows)
            ? item.matchRows.map((x) => ensureInlineMathIfPureLatex(stripRowPrefix(String(x || ''))))
            : [];
          const cols = Array.isArray(item.matchCols)
            ? item.matchCols.map((x) => ensureInlineMathIfPureLatex(stripChoicePrefix(String(x || ''))))
            : [];
          if (rows.length < 3 || cols.length !== 5) continue;
          entry.matchRows = rows;
          entry.matchCols = cols;
        }

        const fields = [entry.q, ...(entry.opts ?? []), ...(entry.matchRows ?? []), ...(entry.matchCols ?? []), entry.origExp];
        if (fields.some((f) => !hasBalancedDollars(f))) {
          continue;
        }

        result.set(id, entry);
      }

      if (result.size === 0) {
        throw new Error(`Batch returned 0 valid items out of ${batch.length}`);
      }
      return result;
    } catch (err) {
      lastErr = err as Error;
      const msg = lastErr.message || String(err);
      const retryDelayMatch = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
      const isDailyQuota = /PerDay|daily/i.test(msg);
      if (isDailyQuota) {
        throw new Error(`DAILY_QUOTA_HIT: ${msg}`);
      }
      const waitMs = retryDelayMatch
        ? Math.ceil(parseFloat(retryDelayMatch[1]) * 1000) + 1500
        : Math.min(30000, 2000 * 2 ** attempt) + Math.random() * 800;
      console.warn(`  [WARN] attempt ${attempt} failed (${batch[0].id}..): ${msg.slice(0, 140)} -> retry in ${Math.round(waitMs / 1000)}s`);
      if (attempt < 5) await sleep(waitMs);
    }
  }
  throw new Error(`Batch failed (${batch[0].id}..${batch[batch.length - 1].id}): ${lastErr?.message}`);
}

async function main() {
  const extractedTests: Record<string, ExtractedTest> = JSON.parse(fs.readFileSync(EXTRACTED_PATH, 'utf8'));
  const verified = JSON.parse(fs.readFileSync(VERIFIED_PATH, 'utf8')) as {
    numeric: Record<string, string>;
    multi_numeric: Record<string, string[]>;
    open: Record<string, string>;
  };

  const cache = loadCache();
  const jobs: Job[] = [];

  for (const testId of Object.keys(extractedTests).sort()) {
    if (ONLY_TESTS && !ONLY_TESTS.has(testId)) continue;
    const tObj = extractedTests[testId];
    for (const q of tObj.tasks.sort((a, b) => a.qNum - b.qNum)) {
      const id = `${testId}#${q.qNum}`;
      if (!FORCE && cache[id]) continue;

      const openAns = verified.open[id];
      const multiAns = verified.multi_numeric[id];
      const numAns = verified.numeric[id];
      const effKind: ExtractedTask['kind'] = openAns
        ? 'open'
        : multiAns
          ? 'multi_numeric'
          : numAns
            ? 'numeric'
            : q.kind;
      const ansHint = openAns
        ? openAns
        : multiAns
          ? multiAns.map((v, i) => `${i + 1}) ${v}`).join('; ')
          : numAns
            ? numAns
            : Array.isArray(q.parsedAns)
              ? q.parsedAns.map((v, i) => `${i + 1}–${v}`).join(', ')
              : String(q.parsedAns ?? q.ansRaw ?? '');

      const condPath = path.resolve('public', q.condImg.replace(/^\//, ''));
      const expPath = path.resolve('public', q.expImg.replace(/^\//, ''));
      if (!fs.existsSync(condPath)) continue;

      jobs.push({
        id,
        testId,
        qNum: q.qNum,
        kind: effKind,
        matchRowsCount: q.matchRows,
        condPath,
        expPath,
        officialAnsHint: ansHint,
      });
    }
  }

  const batches: Job[][] = [];
  for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
    batches.push(jobs.slice(i, i + BATCH_SIZE));
  }
  const runBatches = batches.slice(0, MAX_BATCHES);
  console.log(
    `Model: ${MODEL} | Cached: ${Object.keys(cache).length} | Pending tasks: ${jobs.length} | ` +
      `Batches: ${runBatches.length}/${batches.length} (size=${BATCH_SIZE}, rpm=${RPM}, conc=${CONCURRENCY})`
  );
  if (runBatches.length === 0) return;

  const t0 = Date.now();
  let nextB = 0;
  let totalOk = 0;
  let totalMissing = 0;
  let stopFlag = false;

  async function worker() {
    while (!stopFlag) {
      const bi = nextB++;
      if (bi >= runBatches.length) break;
      const batch = runBatches[bi];
      try {
        const resMap = await transcribeBatch(batch);
        let ok = 0;
        for (const job of batch) {
          const entry = resMap.get(job.id);
          if (entry) {
            cache[job.id] = entry;
            ok++;
          }
        }
        const miss = batch.length - ok;
        totalOk += ok;
        totalMissing += miss;
        saveCache(cache);
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
          `  [B${bi + 1}/${runBatches.length}] ${batch[0].id}..${batch[batch.length - 1].id} ` +
            `ok=${ok}/${batch.length} (cached=${Object.keys(cache).length}, ${elapsed}s)`
        );
      } catch (err) {
        const msg = (err as Error).message;
        console.error(`  [ERR B${bi + 1}] ${msg}`);
        if (msg.includes('DAILY_QUOTA_HIT')) {
          stopFlag = true;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, runBatches.length) }, () => worker()));
  saveCache(cache);

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `Done in ${elapsed}s | Saved: ${totalOk} | Missed: ${totalMissing} | Total cached: ${Object.keys(cache).length}/1475`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
