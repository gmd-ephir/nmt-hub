import { MathSection, TaskRecord } from './types';

export type TaskKind = 'choice' | 'match' | 'numeric' | 'multi_numeric' | 'open';

export type MatchColKey = 'А' | 'Б' | 'В' | 'Г' | 'Д';

export interface CompactTask {
  /** Unique task identifier, e.g. "2026_session1#1" */
  id: string;
  testId: string;
  testLabel: string;
  year: number;
  qNum: number;
  /** Curriculum section */
  sec: MathSection;
  topic: string;
  /** Canonical template identifier */
  tpl: string;
  /** Story wrapper / visual context */
  dec: string;
  /** Hidden trick / bridge not directly on the reference sheet */
  trick: string;
  /** Short algorithmic summary (used for template catalog & archive fallback) */
  algo: string;
  /** Interactive answer format */
  kind: TaskKind;
  /** Question prompt with KaTeX ($...$ / $$...$$) */
  q: string;
  /** Choice options (А–Д) */
  opts?: string[];
  /** Graphic options (URLs for choice А–Д) */
  optImgs?: string[];
  /** Correct letter for kind === 'choice' */
  ans?: MatchColKey;
  /** Rows for matching tasks (1–3 or 1–4) */
  matchRows?: string[];
  /** Graphic rows (URLs for matching 1–4 when rows are diagrams/graphs) */
  matchRowImgs?: string[];
  /** Columns for matching tasks (А–Д) */
  matchCols?: string[];
  /** Graphic columns (URLs for matching А–Д when columns are diagrams/graphs) */
  matchColImgs?: string[];
  /** Expected column letter per row index (e.g. ["Г","Б","В"]) */
  matchAns?: MatchColKey[];
  /** Accepted numeric answer(s) for kind === 'numeric' (comma/dot supported at check) */
  numAns?: string;
  /** Accepted numeric answers for kind === 'multi_numeric' */
  multiAns?: string[];
  /** Reference final answer text for kind === 'open' */
  openAns?: string;
  /** Max examiner points for kind === 'open' (e.g., 4 or 6) */
  openMaxScore?: number;
  /** Clean condition diagram URLs */
  imgs?: string[];
  /** Annotated solution diagram URLs (with auxiliary constructions) */
  imgExps?: string[];
  /** Full official question card image extracted from PDF (preserves all formulas & diagrams) */
  condImg?: string;
  /** Full official solution card image extracted from PDF */
  expImg?: string;
  /** Structured / distilled explanation (sections separated cleanly) */
  exp?: string;
  /** Full original official explanation text (collapsed under spoiler) */
  origExp?: string;
  /** Distilled method intuition headline */
  method?: string;
  /** Step 1: Given / Template essence */
  step1?: string;
  /** Step 2: Algebraic / Geometric bridge (lines separated by `;` or `\n`) */
  step2?: string;
  /** Step 3: Final calculation & answer selection */
  step3?: string;
  /** True when the task has both clean & annotated diagrams */
  hasDual?: boolean;
  /** True when full prompt + official answer were digitized verbatim from PDF */
  full?: boolean;
  /** True when diagram is reconstructed vector SVG rather than original PDF scan */
  reconstructedImg?: boolean;
}

export interface CompactTaskToRecord {
  (task: CompactTask): TaskRecord;
}

export const compactToTaskRecord: CompactTaskToRecord = (t) => ({
  testId: t.testId,
  testLabel: t.testLabel,
  qNum: t.qNum,
  decoration: t.dec,
  template_id: t.tpl,
  math_trick: t.trick,
  section: t.sec,
  topic: t.topic,
  stepAlgorithm: t.algo,
});

export interface TaskAttempt {
  taskId: string;
  tpl: string;
  sec: MathSection;
  correct: boolean;
  score: number;
  maxScore: number;
  userAns: unknown;
  at: number;
}

export interface TemplateStats {
  attempts: number;
  correct: number;
  accuracy: number;
  lastAt: number;
}

export interface NmtPersistedState {
  completedTestIds: string[];
  attempts: Record<string, TaskAttempt>;
  sessionHistory: Array<{
    id: string;
    mode: string;
    testId?: string;
    label: string;
    score: number;
    maxScore: number;
    nmtScore200?: number;
    totalTasks: number;
    at: number;
  }>;
  lastActive?: {
    tab?: string;
    mode?: string;
    testId?: string;
    taskId?: string;
  };
}

export interface NmtStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

export const MATCH_COLS: MatchColKey[] = ['А', 'Б', 'В', 'Г', 'Д'];
