import { parseExplanationParts } from './trainer';
import type {
  ArchiveTask,
  PhysicsTemplate,
  TrainerTask,
} from '../types/physics';

export interface StructuredOfficialExplanation {
  source: 'curated' | 'distilled';
  given: string;
  trickSummary: string | null;
  trickBody: string;
  calculation: string;
  rawCleaned: string | null;
}

const OPTION_LETTERS_UK = ['А', 'Б', 'В', 'Г', 'Д'] as const;
const OPTION_KEYS_LAT = ['a', 'b', 'c', 'd', 'e'] as const;

function cleanLatexArtifacts(input: string): string {
  return input
    .replace(/\\\[\s*\d+\s*pt\s*\]/gi, ' ')
    .replace(/\\\\\s*\[\s*\d+\s*pt\s*\]/gi, ' ')
    .replace(/;\s*\[\s*\d+\s*pt\s*\]/gi, '; ')
    .replace(/\[\s*\d+\s*pt\s*\]/gi, ' ')
    .replace(/,\s*;/g, '; ')
    .replace(/\\begin\{(?:gather|align)\*?\}/g, '')
    .replace(/\\end\{(?:gather|align)\*?\}/g, '')
    .replace(/\$\$/g, '$')
    .replace(/\\,\$/g, '$')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitSentencesSafe(text: string): string[] {
  // Strip header boilerplate first
  let body = text
    .replace(/^ТЕМА:[^\n]*(\n|$)/i, '')
    .replace(/^Завдання скеровано[^\n.]*\.(\s|\n)*/i, '')
    .replace(/^\s*Правильна відповідь:[^\n]*$/gim, '')
    .trim();

  // Split by line breaks or sentence ends outside $...$
  const out: string[] = [];
  let buf = '';
  let inMath = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '$' && body[i - 1] !== '\\') {
      inMath = !inMath;
      buf += ch;
      continue;
    }
    if (!inMath && ch === '\n') {
      const s = buf.trim();
      if (s) out.push(s);
      buf = '';
      continue;
    }
    if (
      !inMath &&
      (ch === '.' || ch === '!' || ch === '?') &&
      (i + 1 === body.length || /\s/.test(body[i + 1])) &&
      !/^\d+$/.test(buf.slice(-2).trim())
    ) {
      buf += ch;
      const s = buf.trim();
      if (s) out.push(s);
      buf = '';
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  return out;
}

function formatAnswerFallback(task: ArchiveTask): string {
  if (task.kind === 'choice' && typeof task.ans === 'number') {
    const letter = OPTION_LETTERS_UK[task.ans] ?? String(task.ans + 1);
    const text = task.opts?.[task.ans]?.trim() ?? '';
    return text ? `Правильна відповідь: ${letter} (${text}).` : `Правильна відповідь: ${letter}.`;
  }
  if (task.kind === 'match' && task.matchAns) {
    const pairs = Object.entries(task.matchAns).map(([rk, ck]) => {
      const idx = OPTION_KEYS_LAT.indexOf(ck as (typeof OPTION_KEYS_LAT)[number]);
      return `${rk}–${idx >= 0 ? OPTION_LETTERS_UK[idx] : ck}`;
    });
    return `Правильна відповідь: ${pairs.join('; ')}.`;
  }
  if (task.kind === 'numeric' && task.numAns) {
    return `Правильна відповідь: ${task.numAns.replace('.', ',')}.`;
  }
  if (task.kind === 'multi_numeric' && task.multiAns?.length) {
    return `Правильна відповідь: ${task.multiAns.map((v, i) => `${i + 1}) ${v.replace('.', ',')}`).join('; ')}.`;
  }
  return '';
}

function extractAnswerLine(raw: string): string | null {
  const m = raw.match(/(?:Правильна\s+відповідь|Відповідь)\s*[:–—-]\s*([^\n]+)/i);
  if (!m) return null;
  return `Відповідь: ${m[1].trim().replace(/\.+$/, '')}.`;
}

export function distillOfficialExplanation(
  task: ArchiveTask,
  template: PhysicsTemplate | null,
  curatedTask: TrainerTask | null = null,
): StructuredOfficialExplanation {
  const rawCleaned = task.exp ? cleanLatexArtifacts(task.exp) : null;

  // 1) If we already have a curated 3-part Trainer explanation for this exact (testId, qNum), use it verbatim!
  if (curatedTask?.exp) {
    const parsed = parseExplanationParts(curatedTask.exp);
    if (parsed.isStructured) {
      return {
        source: 'curated',
        given: parsed.given,
        trickSummary: template?.mathTrick?.summary ?? null,
        trickBody: parsed.trick,
        calculation: parsed.calculation,
        rawCleaned,
      };
    }
  }

  // 2) Otherwise distill from template + key lines of the official explanation (no fluff wall of text!)
  const sentences = rawCleaned ? splitSentencesSafe(rawCleaned) : [];
  const nonTrivial = sentences.filter(
    (s) =>
      s.length >= 10 &&
      !/^ТЕМА:/i.test(s) &&
      !/^Завдання скеровано/i.test(s) &&
      !/^Пригадаймо/i.test(s) &&
      !/^Інші варіанти/i.test(s),
  );

  // Pick a concise "given / template essence" line
  const givenFromExp = nonTrivial.find(
    (s) => s.length <= 240 && !/=/.test(s) && !/^Обчисл/i.test(s) && !/^Відповідь/i.test(s),
  );
  const given = template
    ? `${template.title}${template.steps[0] ? `. ${template.steps[0]}` : '.'}`
    : givenFromExp || 'Визначаємо ключову фізичну величину та базові закони з умови.';

  // Pick the algebraic bridge / trick (prefer our template's mathTrick!)
  const formulaSentence = nonTrivial.find(
    (s) => (s.includes('=') || s.includes('\\frac') || s.includes('\\dfrac')) && s.length <= 260,
  );
  const trickSummary = template?.mathTrick?.summary ?? null;
  const trickBody = template?.mathTrick?.derivation
    ? template.mathTrick.derivation
    : formulaSentence
      ? formulaSentence
      : template?.steps[1]
        ? template.steps[1]
        : template?.refFormulas?.length
          ? template.refFormulas.slice(0, 2).join('; ')
          : 'Застосовуємо базову формулу розділу з довідкових матеріалів НМТ.';

  // Pick the concise final calculation / answer line
  const calcSentences = nonTrivial.filter((s) =>
    /обчисл|підстав|отже|звідси|виразімо|одержимо|відповідно|=|рівняє/i.test(s),
  );
  const bestCalc =
    calcSentences.length > 0
      ? calcSentences[calcSentences.length - 1]
      : nonTrivial.length > 0
        ? nonTrivial[nonTrivial.length - 1]
        : '';

  const answerLine =
    (rawCleaned ? extractAnswerLine(rawCleaned) : null) ||
    formatAnswerFallback(task);

  const calculationParts: string[] = [];
  if (bestCalc && bestCalc !== trickBody && !bestCalc.startsWith('Правильна відповідь')) {
    const trimmed = bestCalc.length > 260 ? `${bestCalc.slice(0, 257)}…` : bestCalc;
    calculationParts.push(trimmed);
  }
  if (answerLine && !calculationParts.some((p) => p.includes(answerLine.replace(/^Відповідь:\s*/, '').replace(/\.$/, '')))) {
    calculationParts.push(answerLine);
  }

  return {
    source: 'distilled',
    given,
    trickSummary,
    trickBody,
    calculation:
      calculationParts.join('\n') || answerLine || 'Звіртеся з розбором на схемі вище.',
    rawCleaned,
  };
}
