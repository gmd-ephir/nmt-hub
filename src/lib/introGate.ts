export type SubjectTab = 'math' | 'physics';
export type HubTab = 'intro' | SubjectTab;

export const ACTIVE_TAB_KEY = 'active_subject_v1';
export const MATH_STATE_KEY = 'math_state_v2';
export const MATH_VARIANT_PROGRESS_KEY = 'math_variant_progress_v1';
export const PHYSICS_TEMPLATES_PROGRESS_KEY = 'physics_templates_progress_v1';
export const PHYSICS_TRAINER_PROGRESS_KEY = 'physics_trainer_progress_v1';
export const PHYSICS_OFFICIAL_ANSWERS_KEY = 'physics_official_answers_v1';

export interface MathActivitySnapshot {
  completedTestIds: readonly string[];
  attempts: Record<string, unknown>;
  sessionHistory?: readonly unknown[];
}

export interface PhysicsActivitySnapshot {
  summary: {
    completedTestsCount: number;
    learnedTemplatesCount: number;
    trainerAnsweredCount: number;
  };
  trainer: {
    variantAnswers: Record<string, unknown>;
  };
}

function safeParseObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function hasNonEmptyObject(val: unknown): boolean {
  return Boolean(
    val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      Object.keys(val as Record<string, unknown>).length > 0
  );
}

function hasNonEmptyArray(val: unknown): boolean {
  return Array.isArray(val) && val.length > 0;
}

export function hasVariantProgressEntries(raw: string | null): boolean {
  const parsed = safeParseObject(raw);
  if (!parsed) return false;
  return Object.values(parsed).some((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const rec = entry as Record<string, unknown>;
    if ('answers' in rec) {
      return hasNonEmptyObject(rec.answers);
    }
    return Object.keys(rec).length > 0;
  });
}

export function hasMathActivityFromRaw(stateRaw: string | null, variantRaw?: string | null): boolean {
  const parsed = safeParseObject(stateRaw);
  if (parsed) {
    if (
      hasNonEmptyArray(parsed.completedTestIds) ||
      hasNonEmptyObject(parsed.attempts) ||
      hasNonEmptyArray(parsed.sessionHistory)
    ) {
      return true;
    }
  }
  return hasVariantProgressEntries(variantRaw ?? null);
}

export function hasPhysicsActivityFromRaw(
  progressRaw: string | null,
  trainerRaw: string | null,
  officialRaw?: string | null
): boolean {
  const progress = safeParseObject(progressRaw);
  if (
    progress &&
    (hasNonEmptyArray(progress.completedTestIds) || hasNonEmptyArray(progress.learnedTemplateIds))
  ) {
    return true;
  }
  const trainer = safeParseObject(trainerRaw);
  if (trainer) {
    const answered = typeof trainer.totalAnswered === 'number' ? trainer.totalAnswered : 0;
    if (
      answered > 0 ||
      hasNonEmptyArray(trainer.solvedTaskIds) ||
      hasNonEmptyObject(trainer.variantAnswers)
    ) {
      return true;
    }
  }
  return hasVariantProgressEntries(officialRaw ?? null);
}

export function hasMathActivity(
  state: MathActivitySnapshot | null,
  variantRaw?: string | null
): boolean {
  if (state) {
    if (
      state.completedTestIds.length > 0 ||
      Object.keys(state.attempts).length > 0 ||
      (state.sessionHistory?.length ?? 0) > 0
    ) {
      return true;
    }
  }
  return hasVariantProgressEntries(variantRaw ?? null);
}

export function hasPhysicsActivity(
  snapshot: PhysicsActivitySnapshot | null,
  officialRaw?: string | null
): boolean {
  if (snapshot) {
    if (
      snapshot.summary.trainerAnsweredCount > 0 ||
      snapshot.summary.completedTestsCount > 0 ||
      snapshot.summary.learnedTemplatesCount > 0 ||
      Object.keys(snapshot.trainer.variantAnswers).length > 0
    ) {
      return true;
    }
  }
  return hasVariantProgressEntries(officialRaw ?? null);
}

export function parseHubTabHash(hash: string): HubTab | null {
  const clean = hash.replace(/^#/, '').trim().toLowerCase();
  if (clean === 'math' || clean === 'physics' || clean === 'intro') return clean;
  if (clean === 'start') return 'intro';
  return null;
}

export function resolvePreferredSubject(
  savedSubject: string | null,
  hasMath: boolean,
  hasPhysics: boolean
): SubjectTab {
  if (savedSubject === 'physics' || savedSubject === 'math') return savedSubject;
  if (hasPhysics && !hasMath) return 'physics';
  return 'math';
}
