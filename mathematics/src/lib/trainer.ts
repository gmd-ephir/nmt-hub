import { CompactTask, MatchColKey, TaskAttempt, TemplateStats } from '../data/archiveTypes';
import { MathSection } from '../data/types';

/** Parse Ukrainian/English numeric input safely (supports comma `4,8`, dot `4.8`, unicode minus `−`, spaces) */
export function parseFlexibleNumber(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/,/g, '.');
  if (!normalized || normalized === '-' || normalized === '.' || normalized === '-.') return null;
  // Support simple fraction input like "3/5" or "-1/2"
  if (/^-?\d+(\.\d+)?\/-?\d+(\.\d+)?$/.test(normalized)) {
    const [num, den] = normalized.split('/').map(Number);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return num / den;
  }
  if (!/^-?\d*(\.\d+)?$/.test(normalized)) return null;
  const val = Number(normalized);
  return Number.isFinite(val) ? val : null;
}

export function numbersEqual(userRaw: string, expectedRaw: string, eps = 1e-6): boolean {
  const u = parseFlexibleNumber(userRaw);
  const e = parseFlexibleNumber(expectedRaw);
  if (u === null || e === null) return false;
  return Math.abs(u - e) <= eps;
}

export interface GradeResult {
  correct: boolean;
  score: number;
  maxScore: number;
  detail?: string;
}

export function getTaskMaxScore(task: CompactTask): number {
  if (task.kind === 'match') return task.matchAns?.length ?? task.matchRows?.length ?? 3;
  if (task.kind === 'numeric' || task.kind === 'multi_numeric') return 2;
  if (task.kind === 'open') return task.openMaxScore ?? 4;
  return 1;
}

export function gradeTask(task: CompactTask, userAnswer: unknown): GradeResult {
  const maxScore = getTaskMaxScore(task);

  if (task.kind === 'choice') {
    const picked = typeof userAnswer === 'string' ? userAnswer.trim() : '';
    const ok = !!task.ans && picked === task.ans;
    return {
      correct: ok,
      score: ok ? 1 : 0,
      maxScore: 1,
      detail: ok ? 'Правильна відповідь' : `Правильна відповідь: ${task.ans ?? '—'}`,
    };
  }

  if (task.kind === 'match') {
    const expected = task.matchAns ?? [];
    const arr = Array.isArray(userAnswer) ? (userAnswer as Array<MatchColKey | null>) : [];
    let pts = 0;
    for (let i = 0; i < expected.length; i++) {
      if (arr[i] && arr[i] === expected[i]) pts++;
    }
    return {
      correct: pts === expected.length && expected.length > 0,
      score: pts,
      maxScore: expected.length || 3,
      detail: `Збігів: ${pts} із ${expected.length}`,
    };
  }

  if (task.kind === 'numeric') {
    const raw = typeof userAnswer === 'string' ? userAnswer : '';
    const expected = task.numAns ?? '';
    const ok = numbersEqual(raw, expected);
    return {
      correct: ok,
      score: ok ? 2 : 0,
      maxScore: 2,
      detail: ok ? 'Точна числова відповідь' : `Очікувалось: ${expected}`,
    };
  }

  if (task.kind === 'open') {
    let rawScore = 0;
    if (typeof userAnswer === 'number' && Number.isFinite(userAnswer)) {
      rawScore = userAnswer;
    } else if (typeof userAnswer === 'boolean') {
      rawScore = userAnswer ? maxScore : 0;
    } else if (
      userAnswer &&
      typeof userAnswer === 'object' &&
      'selfScore' in userAnswer &&
      typeof (userAnswer as { selfScore?: unknown }).selfScore === 'number'
    ) {
      rawScore = (userAnswer as { selfScore: number }).selfScore;
    }
    const clamped = Math.max(0, Math.min(maxScore, Math.round(rawScore)));
    const ok = clamped >= Math.ceil(maxScore * 0.75);
    return {
      correct: ok,
      score: clamped,
      maxScore,
      detail: `Самооцінка: ${clamped} із ${maxScore} балів`,
    };
  }

  // multi_numeric
  const expectedList = task.multiAns ?? [];
  const rawList = Array.isArray(userAnswer) ? (userAnswer as string[]) : [];
  let matches = 0;
  for (let i = 0; i < expectedList.length; i++) {
    if (numbersEqual(rawList[i] ?? '', expectedList[i])) matches++;
  }
  const ok = expectedList.length > 0 && matches === expectedList.length;
  return {
    correct: ok,
    score: ok ? 2 : matches > 0 ? 1 : 0,
    maxScore: 2,
    detail: `Правильно: ${matches} із ${expectedList.length}`,
  };
}

/** Official-like NMT 2024–2026 conversion table (raw 0..32 -> 100..200 scale) */
const NMT_SCORE_TABLE_32: Record<number, number> = {
  0: 0, 1: 0, 2: 0, 3: 0, 4: 0,
  5: 100, 6: 108, 7: 115, 8: 123, 9: 131, 10: 134,
  11: 137, 12: 140, 13: 143, 14: 145, 15: 147, 16: 148,
  17: 149, 18: 150, 19: 151, 20: 152, 21: 155, 22: 159,
  23: 163, 24: 167, 25: 170, 26: 173, 27: 176, 28: 180,
  29: 184, 30: 189, 31: 194, 32: 200,
};

export function rawToNmt200(rawScore: number, maxScore: number): number | undefined {
  if (maxScore === 32) {
    const clamped = Math.max(0, Math.min(32, Math.round(rawScore)));
    return NMT_SCORE_TABLE_32[clamped];
  }
  if (maxScore <= 0) return undefined;
  const normalized32 = Math.round((rawScore / maxScore) * 32);
  return NMT_SCORE_TABLE_32[Math.max(0, Math.min(32, normalized32))];
}

/** Compute accuracy statistics per canonical template */
export function computeTemplateStats(
  attempts: Record<string, TaskAttempt>
): Record<string, TemplateStats> {
  const stats: Record<string, TemplateStats> = {};
  for (const att of Object.values(attempts)) {
    const cur = stats[att.tpl] ?? { attempts: 0, correct: 0, accuracy: 0, lastAt: 0 };
    cur.attempts += 1;
    if (att.correct) cur.correct += 1;
    cur.lastAt = Math.max(cur.lastAt, att.at);
    cur.accuracy = Math.round((cur.correct / cur.attempts) * 100);
    stats[att.tpl] = cur;
  }
  return stats;
}

export interface SmartPickerOptions {
  section?: MathSection | 'all';
  templateId?: string | null;
  limit?: number;
  verifiedFirst?: boolean;
}

/**
 * Smart Picker ("Розумний підбір"):
 * Prioritizes:
 * 1) Low-accuracy templates (< 75%)
 * 2) Unstudied templates (0 attempts)
 * 3) Verified full interactive tasks before card-review tasks
 * 4) Recent official tasks (2022–2026) first within same priority bucket
 */
export function selectSmartQueue(
  allTasks: CompactTask[],
  attempts: Record<string, TaskAttempt>,
  options: SmartPickerOptions = {}
): CompactTask[] {
  const tplStats = computeTemplateStats(attempts);
  const sectionFilter = options.section && options.section !== 'all' ? options.section : null;
  const limit = options.limit ?? 12;
  const verifiedFirst = options.verifiedFirst ?? true;

  let pool = allTasks;
  if (sectionFilter) {
    pool = pool.filter((t) => t.sec === sectionFilter);
  }
  if (options.templateId) {
    pool = pool.filter((t) => t.tpl === options.templateId);
  }

  const scored = pool.map((t) => {
    const s = tplStats[t.tpl];
    const att = attempts[t.id];
    let priority = 0;

    if (s && s.accuracy < 75) {
      priority += 1000 + (75 - s.accuracy) * 4; // Weak template (<75%)
    } else if (!s) {
      priority += 700; // Unstudied template
    } else {
      priority += Math.max(0, 200 - s.accuracy); // Mastered template
    }

    if (att && !att.correct) {
      priority += 250; // Previously missed this exact task
    } else if (!att) {
      priority += 120; // Never attempted this exact task
    } else {
      priority -= 180; // Already solved accurately
    }

    if (verifiedFirst && t.full) {
      priority += 320;
    }
    if (t.hasDual) {
      priority += 60;
    }
    priority += (t.year - 2007) * 2;
    return { task: t, priority };
  });

  scored.sort((a, b) => b.priority - a.priority || b.task.year - a.task.year || a.task.qNum - b.task.qNum);

  // Deduplicate templates in first pass so queue covers maximum variety
  const chosen: CompactTask[] = [];
  const usedTpls = new Set<string>();
  const deferred: CompactTask[] = [];

  for (const item of scored) {
    if (chosen.length >= limit) break;
    if (!options.templateId && usedTpls.has(item.task.tpl)) {
      deferred.push(item.task);
      continue;
    }
    usedTpls.add(item.task.tpl);
    chosen.push(item.task);
  }

  for (const d of deferred) {
    if (chosen.length >= limit) break;
    chosen.push(d);
  }

  return chosen;
}

export interface BridgeLine {
  badge?: string;
  text: string;
}

/**
 * Splits a formula/bridge explanation on top-level semicolons (`;`) and newlines,
 * NEVER splitting inside `$...$`, `$$...$$`, `(...)`, `[...]`, `{...}`, or `|...|`.
 * Extracts short Ukrainian case badges before a colon (`Випадок D > 0:`, `При x ≥ 0:`, etc.).
 */
export function splitBridgeLines(input: string): BridgeLine[] {
  if (!input || !input.trim()) return [];
  const segments: string[] = [];
  let buf = '';
  let inInlineMath = false;
  let inDisplayMath = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let absOpen = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const prev = i > 0 ? input[i - 1] : '';
    const next = i + 1 < input.length ? input[i + 1] : '';

    // Handle escaped characters in LaTeX
    if (prev === '\\' && (ch === '$' || ch === '{' || ch === '}' || ch === ';')) {
      buf += ch;
      continue;
    }

    if (ch === '$' && next === '$' && !inInlineMath) {
      inDisplayMath = !inDisplayMath;
      buf += '$$';
      i++;
      continue;
    }
    if (ch === '$' && !inDisplayMath) {
      inInlineMath = !inInlineMath;
      buf += ch;
      continue;
    }

    if (!inInlineMath && !inDisplayMath) {
      if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
      else if (ch === '[') bracketDepth++;
      else if (ch === ']' && bracketDepth > 0) bracketDepth--;
      else if (ch === '{') braceDepth++;
      else if (ch === '}' && braceDepth > 0) braceDepth--;
      else if (ch === '|') absOpen = !absOpen;
    }

    const canSplit =
      !inInlineMath &&
      !inDisplayMath &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0 &&
      !absOpen;

    if (canSplit && (ch === ';' || ch === '\n')) {
      const trimmed = buf.trim();
      if (trimmed) segments.push(trimmed);
      buf = '';
      continue;
    }

    buf += ch;
  }

  const tail = buf.trim();
  if (tail) segments.push(tail);

  return segments.map((seg) => extractCaseBadge(seg));
}

function extractCaseBadge(segment: string): BridgeLine {
  // Find first colon outside math mode & brackets
  let inMath = false;
  let parenDepth = 0;
  let colonIdx = -1;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const prev = i > 0 ? segment[i - 1] : '';
    if (ch === '$' && prev !== '\\') inMath = !inMath;
    if (!inMath) {
      if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
      else if (ch === ':' && parenDepth === 0) {
        // Avoid splitting ratios like 3:4
        const before = segment[i - 1] ?? '';
        const after = segment[i + 1] ?? '';
        if (/\d/.test(before) && /\d/.test(after)) continue;
        colonIdx = i;
        break;
      }
    }
  }

  if (colonIdx > 0 && colonIdx <= 42) {
    const left = segment.slice(0, colonIdx).trim();
    const right = segment.slice(colonIdx + 1).trim();
    // Only extract neat case/step prefixes (not full sentences)
    if (
      right.length > 0 &&
      /^(Випадок|При|Якщо|У\s+(прямокутному|рівнобедреному|рівносторонньому|трикутнику|трапеції|паралелограмі|квадраті|ромбі|колі|піраміді|призмі|циліндрі|конусі)|Для|ОДЗ|Крок\s*\d+|За\s+(теоремою|властивістю|означенням|формулою)|Пункт\s*\d+|I{1,3}|1\)|2\)|3\)|Спосіб\s*\d+|З\s+умови|На\s+\(|Перше|Друге|Третє)/i.test(
        left
      )
    ) {
      return { badge: left, text: right };
    }
  }

  return { text: segment };
}

export interface DistilledExplanationParts {
  method: string;
  step1: string;
  bridgeLines: BridgeLine[];
  step3: string;
  origExp?: string;
}

export function buildDistilledExplanation(task: CompactTask): DistilledExplanationParts {
  const method =
    task.method ||
    (task.trick && task.trick !== 'без прихованого трюку'
      ? task.trick
      : task.tpl);

  const step1 =
    task.step1 ||
    `Тема: ${task.topic}. Формат умови: ${task.dec}.` +
      (task.trick && task.trick !== 'без прихованого трюку' ? ` Ключовий прийом: ${task.trick}.` : '');

  const rawBridge = task.step2 || task.exp || task.algo || '';
  const bridgeLines = splitBridgeLines(rawBridge);

  let step3 = task.step3 || '';
  if (!step3) {
    if (task.kind === 'choice' && task.ans) step3 = `Правильний варіант: **${task.ans}**.`;
    else if (task.kind === 'match' && task.matchAns)
      step3 = `Правильні пари: ${task.matchAns.map((v, i) => `${i + 1}–${v}`).join(', ')}.`;
    else if (task.kind === 'numeric' && task.numAns) step3 = `Фінальна відповідь: **${task.numAns}**.`;
    else if (task.kind === 'multi_numeric' && task.multiAns)
      step3 = `Фінальні відповіді: ${task.multiAns.map((v, i) => `${i + 1}) ${v}`).join('; ')}.`;
    else if (task.kind === 'open' && task.openAns)
      step3 = `Еталонна відповідь: ${task.openAns}`;
    else step3 = `Порівняйте свій розв’язок із кроками вище та зафіксуйте результат для розумного підбору.`;
  }

  return {
    method,
    step1,
    bridgeLines,
    step3,
    origExp: task.origExp,
  };
}
