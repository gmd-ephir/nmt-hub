import { storageService } from '../services/storageService';

export type UserRole = 'standard' | 'pro';
export type ProfilePreset = 'zero' | 'average_145' | 'excellent_190';

export interface DevBugReport {
  id: string;
  subject: 'math' | 'physics';
  taskId: string;
  label?: string;
  note: string;
  createdAt: number;
}

export interface NmtDevModeConfig {
  enabled: boolean;
  highlightAnswers: boolean;
  role: UserRole;
  onReportBug: (subject: 'math' | 'physics', taskId: string, label?: string) => void;
}

export const DEV_ROLE_KEY = 'dev_role_v1';
export const DEV_BUGS_KEY = 'dev_bug_reports_v1';

export function getTelegramUserId(): string | null {
  if (typeof window === 'undefined') return null;
  const id = (window as { Telegram?: { WebApp?: { initDataUnsafe?: { user?: { id?: number } } } } })
    .Telegram?.WebApp?.initDataUnsafe?.user?.id;
  return typeof id === 'number' && Number.isInteger(id) && id > 0 ? String(id) : null;
}

export function getTelegramInitData(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = (window as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData;
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

export function isDevUserAuthorized(): boolean {
  const allowedId = String(import.meta.env.VITE_DEV_TELEGRAM_USER_ID ?? '').trim();
  const currentId = getTelegramUserId();
  return Boolean(allowedId && currentId && currentId === allowedId);
}

export async function submitDevBugReport(
  report: Omit<DevBugReport, 'id' | 'createdAt'>
): Promise<DevBugReport> {
  const created: DevBugReport = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ...report,
    createdAt: Date.now(),
  };

  const raw = await storageService.getItem(DEV_BUGS_KEY);
  let existing: DevBugReport[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
  }
  await storageService.setItem(DEV_BUGS_KEY, JSON.stringify([created, ...existing].slice(0, 100)));

  const initData = getTelegramInitData();
  if (initData) {
    await fetch('/api/dev/bug-report', {
      method: 'POST',
      headers: {
        Authorization: `tma ${initData}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subject: report.subject,
        taskId: report.taskId,
        note: report.note,
      }),
    }).catch(() => undefined);
  }
  return created;
}

export async function applyProfileSimulation(preset: ProfilePreset): Promise<void> {
  await storageService.resetProgressKeys();
  if (preset === 'zero') {
    await storageService.flush();
    return;
  }

  const now = Date.now();
  const isoNow = new Date(now).toISOString();
  const isExcellent = preset === 'excellent_190';

  const mathCompleted = isExcellent
    ? ['2007_main', '2008_main', '2018_main', '2021_demo', '2022_demo', '2026_demo', '2026_session1']
    : ['2022_demo', '2026_demo'];

  const mathAttempts: Record<string, unknown> = {};
  const attemptCount = isExcellent ? 20 : 10;
  for (let i = 1; i <= attemptCount; i++) {
    const ok = isExcellent ? i !== 19 : i <= 6;
    mathAttempts[`2026_session1#${i}`] = {
      taskId: `2026_session1#${i}`,
      tpl: i <= 15 ? 'Лінійні та квадратні задачі' : 'Задача з параметром',
      sec: 'Рівняння і нерівності',
      correct: ok,
      score: ok ? 1 : 0,
      maxScore: 1,
      userAns: 'А',
      at: now - i * 60_000,
    };
  }

  const mathPayload = {
    completedTestIds: mathCompleted,
    attempts: mathAttempts,
    sessionHistory: [
      {
        id: String(now),
        mode: 'variant',
        testId: '2026_session1',
        label: 'НМТ-2026 (1 сесія)',
        score: isExcellent ? 30 : 14,
        maxScore: 32,
        nmtScore200: isExcellent ? 194 : 145,
        totalTasks: 22,
        at: now,
      },
    ],
  };

  const physProgress = {
    version: 1,
    completedTestIds: isExcellent ? ['2026_1'] : [],
    learnedTemplateIds: isExcellent ? ['MECH-01', 'MECH-02', 'MECH-03', 'EL-09', 'MOL-13'] : ['MECH-01'],
    updatedAt: isoNow,
  };

  const physTrainer = {
    score: isExcellent ? 320 : 90,
    streak: isExcellent ? 9 : 2,
    bestStreak: isExcellent ? 12 : 4,
    totalAnswered: isExcellent ? 20 : 12,
    totalCorrect: isExcellent ? 19 : 7,
    solvedTaskIds: isExcellent ? ['m01', 'el09'] : ['m01'],
    templateStats: {
      'MECH-01': { attempts: 4, correct: isExcellent ? 4 : 3, lastAnsweredAt: isoNow },
      'MECH-02': { attempts: 4, correct: isExcellent ? 4 : 2, lastAnsweredAt: isoNow },
      'EL-09': { attempts: 4, correct: isExcellent ? 4 : 1, lastAnsweredAt: isoNow },
    },
    variantAnswers: {},
    updatedAt: isoNow,
  };

  await storageService.setItem('math_state_v2', JSON.stringify(mathPayload));
  await storageService.setItem('physics_templates_progress_v1', JSON.stringify(physProgress));
  await storageService.setItem('physics_trainer_progress_v1', JSON.stringify(physTrainer));
  await storageService.flush();
}
