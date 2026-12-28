import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bug,
  Crown,
  Database,
  Eye,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { storageService } from '../services/storageService';
import {
  applyProfileSimulation,
  DEV_BUGS_KEY,
  getTelegramUserId,
  type DevBugReport,
  type ProfilePreset,
  type UserRole,
} from '../dev/devMode';

interface DevModePanelProps {
  open: boolean;
  highlightAnswers: boolean;
  role: UserRole;
  onToggleHighlight: () => void;
  onChangeRole: (role: UserRole) => void;
  onReloadModules: () => void;
  onClose: () => void;
}

export function DevModePanel({
  open,
  highlightAnswers,
  role,
  onToggleHighlight,
  onChangeRole,
  onReloadModules,
  onClose,
}: DevModePanelProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [rawJson, setRawJson] = useState<string>('');
  const [bugs, setBugs] = useState<DevBugReport[]>([]);
  const [busy, setBusy] = useState(false);

  const loadMeta = async () => {
    const rawBugs = await storageService.getItem(DEV_BUGS_KEY);
    if (rawBugs) {
      try {
        const parsed = JSON.parse(rawBugs);
        if (Array.isArray(parsed)) setBugs(parsed);
      } catch {
        setBugs([]);
      }
    } else {
      setBugs([]);
    }
  };

  const refreshRawState = async () => {
    setBusy(true);
    try {
      const snapshot = await storageService.getRawDebugState();
      setRawJson(JSON.stringify(snapshot, null, 2));
      await loadMeta();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Помилка читання стану');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (open) void refreshRawState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await fn();
      setStatusMsg(label);
      await refreshRawState();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Помилка операції');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Панель розробника"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Dev Mode · user_id: {getTelegramUserId() ?? '—'} · storage: {storageService.getStorageMode()}
            </div>
            <h2 className="text-base font-bold text-slate-900">Панель розробника НМТ Хабу</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Закрити панель розробника"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {statusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            {statusMsg}
          </div>
        )}

        {/* 1. Test Card Inspection & Role */}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onToggleHighlight}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
              highlightAnswers
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Eye className="h-4 w-4" />
            {highlightAnswers ? 'Підсвічування відповідей: УВІМК' : 'Підсвічування відповідей: ВИМК'}
          </button>

          <button
            type="button"
            onClick={() => onChangeRole(role === 'pro' ? 'standard' : 'pro')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
              role === 'pro'
                ? 'border-amber-500 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Crown className="h-4 w-4" />
            Роль: {role === 'pro' ? 'PRO (активна)' : 'Звичайний юзер'}
          </button>
        </div>

        {/* 2. Profile Simulation */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <UserCheck className="h-4 w-4 text-blue-700" />
            <span>Симуляція профілю учня</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['zero', '0 балів (новачок)'],
                ['average_145', '145 б. (середній)'],
                ['excellent_190', '190+ б. (відмінник)'],
              ] as Array<[ProfilePreset, string]>
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(`Застосовано профіль: ${label}`, async () => {
                    await applyProfileSimulation(preset);
                    onReloadModules();
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-400 cursor-pointer disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Storage Reset & Migration */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Database className="h-4 w-4 text-blue-700" />
            <span>Сховище: скидання та міграція localStorage ↔ SQLite</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction('Прогрес скинуто', async () => {
                  await storageService.resetProgressKeys();
                  onReloadModules();
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Скинути мій прогрес
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction('Мігровано з localStorage у SQLite', async () => {
                  const n = await storageService.migrateLocalToSqlite();
                  setStatusMsg(`Скопійовано ключів у SQLite: ${n}`);
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              localStorage → SQLite
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction('Мігровано із SQLite у localStorage', async () => {
                  const n = await storageService.migrateSqliteToLocal();
                  setStatusMsg(`Збережено ключів у localStorage: ${n}`);
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              SQLite → localStorage
            </button>
          </div>
        </div>

        {/* 4. Bug Reports */}
        {bugs.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <Bug className="h-4 w-4" />
              <span>Позначені баги у задачах ({bugs.length})</span>
            </div>
            <ul className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-slate-800">
              {bugs.map((b) => (
                <li key={b.id} className="rounded bg-white px-2 py-1 border border-amber-100">
                  <strong>[{b.subject}] {b.taskId}</strong>: {b.note}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 5. Raw JSON from server.ts */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Сирий JSON-стан (server.ts / storage)</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void refreshRawState()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Оновити
            </button>
          </div>
          <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3 text-[11px] text-emerald-300 font-mono">
            {rawJson || '—'}
          </pre>
        </div>
      </div>
    </div>
  );
}
