import { useCallback, useEffect, useRef, useState } from 'react';
import { Atom, Calculator, GraduationCap } from 'lucide-react';
import {
  NmtMathTrainer,
  type NmtPersistedState,
  type NmtTabId,
} from '../mathematics/src';
import {
  NmtPhysicsModule,
  type NmtPhysicsSnapshot,
  type NmtPhysicsTab,
} from '../physics/src';
import { storageService } from './services/storageService';
import { DevModePanel } from './components/DevModePanel';
import {
  DEV_ROLE_KEY,
  isDevUserAuthorized,
  submitDevBugReport,
  type UserRole,
} from './dev/devMode';

type SubjectTab = 'math' | 'physics';
const ACTIVE_TAB_KEY = 'active_subject_v1';
const APP_VERSION = 'v1.0.0';

const MATH_TABS: { id: NmtTabId; label: string }[] = [
  { id: 'trainer', label: 'Тренажер' },
  { id: 'templates', label: 'Схеми задач' },
  { id: 'tracker', label: 'Мій план' },
  { id: 'audit', label: 'Прогалини' },
  { id: 'trends', label: 'Динаміка' },
  { id: 'forecast', label: 'Прогноз балу' },
];

const PHYSICS_TABS: { id: NmtPhysicsTab; label: string }[] = [
  { id: 'trainer', label: 'Тренажер' },
  { id: 'templates', label: 'Схеми задач' },
  { id: 'tracker', label: 'Мій план' },
  { id: 'program', label: 'Прогалини' },
  { id: 'trends', label: 'Динаміка' },
  { id: 'overview', label: 'Прогноз балу' },
];

function getInitialSubject(): SubjectTab {
  if (typeof window === 'undefined') return 'math';
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'physics' || hash === 'math') return hash;
  return 'math';
}

export default function App() {
  const [subject, setSubject] = useState<SubjectTab>(getInitialSubject);
  const [mathTab, setMathTab] = useState<NmtTabId>('trainer');
  const [physicsTab, setPhysicsTab] = useState<NmtPhysicsTab>('trainer');
  const [mathStats, setMathStats] = useState({ completed: 0, attempts: 0 });
  const [physStats, setPhysStats] = useState({ completed: 0, total: 45, accuracy: 0 });
  const [devUnlocked, setDevUnlocked] = useState(false);
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [devHighlight, setDevHighlight] = useState(false);
  const [devRole, setDevRole] = useState<UserRole>('standard');
  const [moduleResetKey, setModuleResetKey] = useState(0);
  const [bugPrompt, setBugPrompt] = useState<{ subject: SubjectTab; taskId: string; label?: string } | null>(null);
  const [bugNote, setBugNote] = useState('');
  const clickTimesRef = useRef<number[]>([]);

  const selectSubject = useCallback((next: SubjectTab) => {
    setSubject(next);
    if (typeof window === 'undefined') return;
    void storageService.setItem(ACTIVE_TAB_KEY, next);
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, '', `#${next}`);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.replace('#', '').toLowerCase();
    if (hash === 'physics' || hash === 'math') return;
    let cancelled = false;
    Promise.resolve(storageService.getItem(ACTIVE_TAB_KEY))
      .then((saved) => {
        if (!cancelled && (saved === 'physics' || saved === 'math')) setSubject(saved);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isDevUserAuthorized()) return;
    Promise.resolve(storageService.getItem(DEV_ROLE_KEY))
      .then((saved) => {
        if (saved === 'pro' || saved === 'standard') setDevRole(saved);
      })
      .catch(() => undefined);
  }, []);

  const handleSecretTriggerClick = () => {
    if (!isDevUserAuthorized()) return;
    const now = Date.now();
    const recent = clickTimesRef.current.filter((t) => now - t <= 2000);
    recent.push(now);
    clickTimesRef.current = recent;
    if (recent.length >= 5) {
      clickTimesRef.current = [];
      setDevUnlocked(true);
      setDevPanelOpen(true);
    }
  };

  const handleDevBugTrigger = useCallback((subj: SubjectTab, taskId: string, label?: string) => {
    setBugPrompt({ subject: subj, taskId, label });
    setBugNote('');
  }, []);

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace('#', '').toLowerCase();
      if (h === 'math' || h === 'physics') setSubject(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const onMathChange = useCallback((s: NmtPersistedState) => {
    setMathStats({ completed: s.completedTestIds.length, attempts: Object.keys(s.attempts).length });
  }, []);

  const onPhysicsChange = useCallback((s: NmtPhysicsSnapshot) => {
    setPhysStats({
      completed: s.summary.completedTestsCount,
      total: s.summary.totalTestsCount,
      accuracy: s.summary.trainerAccuracyPct,
    });
  }, []);

  const subjectBtn = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-[13px] font-semibold transition cursor-pointer whitespace-nowrap ${
      active ? 'bg-[#1D4ED8] text-white shadow-xs' : 'text-slate-600 hover:bg-white hover:text-slate-900'
    }`;

  const subjectBadge = (active: boolean) =>
    `hidden sm:inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
      active ? 'bg-blue-500/70 text-white' : 'bg-slate-200/80 text-slate-600'
    }`;

  const subTabBtn = (active: boolean) =>
    `min-h-[40px] lg:min-h-[42px] px-2.5 lg:px-3.5 text-[12.5px] sm:text-[13.5px] font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 text-center cursor-pointer ${
      active ? 'border-[#1D4ED8] text-[#1D4ED8]' : 'border-transparent text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#0F172A]">
      <header className="sticky top-0 z-40 border-b border-[#E2E6EC] bg-white">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 h-14 lg:h-15">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleSecretTriggerClick}
              aria-label="НМТ Хаб"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white cursor-pointer"
            >
              <GraduationCap className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0 flex items-baseline gap-2">
              <h1 className="font-display text-[15px] sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                НМТ Хаб
              </h1>
              <button
                type="button"
                onClick={handleSecretTriggerClick}
                className="text-[11px] font-medium text-slate-400 select-none cursor-default"
                tabIndex={-1}
              >
                {APP_VERSION}
              </button>
              {devRole === 'pro' && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  PRO
                </span>
              )}
              <span className="hidden md:inline text-xs font-medium text-slate-400 whitespace-nowrap">
                · Готуйся без зайвої води
              </span>
            </div>
          </div>

          <nav aria-label="Вибір предмета" className="flex items-center gap-1 rounded-xl border border-[#E2E6EC] bg-[#F6F7F9] p-1">
            <button type="button" onClick={() => selectSubject('math')} aria-pressed={subject === 'math'} className={subjectBtn(subject === 'math')}>
              <Calculator className="h-3.5 w-3.5" />
              <span>Математика</span>
              <span className={subjectBadge(subject === 'math')}>{mathStats.completed}/53</span>
            </button>
            <button type="button" onClick={() => selectSubject('physics')} aria-pressed={subject === 'physics'} className={subjectBtn(subject === 'physics')}>
              <Atom className="h-3.5 w-3.5" />
              <span>Фізика</span>
              <span className={subjectBadge(subject === 'physics')}>
                {physStats.completed}/{physStats.total}
              </span>
            </button>
          </nav>
        </div>

        <div className="border-t border-[#E2E6EC] bg-white">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-2 sm:px-6">
            <nav aria-label="Розділи предмета" className="grid grid-cols-3 w-full lg:flex lg:w-auto lg:items-center gap-0.5">
              {subject === 'math'
                ? MATH_TABS.map((t) => (
                    <button key={t.id} type="button" onClick={() => setMathTab(t.id)} className={subTabBtn(mathTab === t.id)}>
                      {t.label}
                    </button>
                  ))
                : PHYSICS_TABS.map((t) => (
                    <button key={t.id} type="button" onClick={() => setPhysicsTab(t.id)} className={subTabBtn(physicsTab === t.id)}>
                      {t.label}
                    </button>
                  ))}
            </nav>

            <div className="hidden lg:flex items-center gap-2 text-xs font-semibold tabular-nums whitespace-nowrap">
              {subject === 'math' ? (
                <>
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                    Пройдено: {mathStats.completed}/53
                  </span>
                  <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-800">
                    Розв’язано: {mathStats.attempts}
                  </span>
                </>
              ) : (
                <>
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                    Пройдено: {physStats.completed}/{physStats.total}
                  </span>
                  <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-800">
                    Точність: {physStats.accuracy}%
                  </span>
                </>
              )}
              {devUnlocked && (
                <button
                  type="button"
                  onClick={() => setDevPanelOpen(true)}
                  className="rounded-md border border-slate-300 bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  DEV
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section aria-label="Модуль Математики" className={subject === 'math' ? 'block' : 'hidden'}>
          <NmtMathTrainer
            key={`math-${moduleResetKey}`}
            embedded
            activeTab={mathTab}
            onTabChange={setMathTab}
            storageAdapter={storageService}
            storageKeyPrefix="math_"
            assetBaseUrl=""
            onStateChange={onMathChange}
            devMode={
              devUnlocked
                ? {
                    enabled: true,
                    highlightAnswers: devHighlight,
                    onReportBug: (taskId, label) => handleDevBugTrigger('math', taskId, label),
                  }
                : undefined
            }
          />
        </section>

        <section aria-label="Модуль Фізики" className={subject === 'physics' ? 'block' : 'hidden'}>
          <NmtPhysicsModule
            key={`physics-${moduleResetKey}`}
            embedded
            hideStandaloneExport
            activeTab={physicsTab}
            onTabChange={setPhysicsTab}
            storage={storageService}
            storageKeyPrefix="physics_"
            diagramsBasePath="/"
            onStateChange={onPhysicsChange}
            devMode={
              devUnlocked
                ? {
                    enabled: true,
                    highlightAnswers: devHighlight,
                    onReportBug: (taskId, label) => handleDevBugTrigger('physics', taskId, label),
                  }
                : undefined
            }
          />
        </section>
      </main>

      <DevModePanel
        open={devPanelOpen}
        highlightAnswers={devHighlight}
        role={devRole}
        onToggleHighlight={() => setDevHighlight((v) => !v)}
        onChangeRole={(nextRole) => {
          setDevRole(nextRole);
          void storageService.setItem(DEV_ROLE_KEY, nextRole);
        }}
        onReloadModules={() => setModuleResetKey((k) => k + 1)}
        onClose={() => setDevPanelOpen(false)}
      />

      {bugPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setBugPrompt(null)}
        >
          <form
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              await submitDevBugReport({
                subject: bugPrompt.subject,
                taskId: bugPrompt.taskId,
                label: bugPrompt.label,
                note: bugNote.trim() || 'Помилка в умові, рисунку або відповіді',
              });
              setBugPrompt(null);
            }}
          >
            <div className="text-xs font-bold text-slate-900">
              Позначити баг у задачі: {bugPrompt.taskId}
            </div>
            <textarea
              rows={3}
              value={bugNote}
              onChange={(e) => setBugNote(e.target.value)}
              placeholder="Опиши коротко, що не так (відповідь, формула, картинка)..."
              className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBugPrompt(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Скасувати
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Зберегти баг
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
