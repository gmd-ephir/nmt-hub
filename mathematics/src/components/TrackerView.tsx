import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Download,
  Upload,
  TrendingUp,
  Play,
  Sparkles,
} from 'lucide-react';
import { GreedyPlan, TestSummary } from '../analytics';
import { VariantProgressMap } from '../lib/storage';

interface TrackerViewProps {
  tests: TestSummary[];
  completedTestIds: string[];
  digitizedTestIds: Set<string>;
  greedyPlan: GreedyPlan;
  variantProgress?: VariantProgressMap;
  onToggleTest: (testId: string) => void;
  onOpenVariant: (testId: string) => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => boolean;
}

export const TrackerView: React.FC<TrackerViewProps> = ({
  tests,
  completedTestIds,
  digitizedTestIds,
  greedyPlan,
  variantProgress,
  onToggleTest,
  onOpenVariant,
  onExportJson,
  onImportJson,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [filterYear, setFilterYear] = useState<'all' | 'nmt' | 'zno'>('all');

  const completedSet = useMemo(() => new Set(completedTestIds), [completedTestIds]);

  const filteredTests = useMemo(() => {
    if (filterYear === 'nmt') return tests.filter((t) => t.year >= 2022);
    if (filterYear === 'zno') return tests.filter((t) => t.year < 2022);
    return tests;
  }, [tests, filterYear]);

  // SVG saturation curve geometry
  const curve = greedyPlan.curvePoints;
  const maxStep = Math.max(1, curve[curve.length - 1]?.step ?? 1);
  const svgW = 640;
  const svgH = 180;
  const padL = 38;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const polyline = curve
    .map((pt) => {
      const x = padL + (pt.step / maxStep) * plotW;
      const y = padT + (1 - pt.pct / 100) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result ?? ''));
      setImportMsg(ok ? 'Прогрес успішно імпортовано.' : 'Невірний формат JSON-файлу.');
      setTimeout(() => setImportMsg(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Top KPI + Greedy Recommendation */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800">
                <Sparkles className="h-3.5 w-3.5" />
                Маршрут найлегших балів: твій наступний тест
              </div>
              {greedyPlan.recommendedNext ? (
                <>
                  <h2 className="text-lg font-bold text-slate-900">
                    {greedyPlan.recommendedNext.testLabel}
                  </h2>
                  <p className="text-xs text-slate-700 sm:text-sm">
                    Закриє <strong className="text-blue-800">+{greedyPlan.recommendedNext.newCount}</strong>{' '}
                    нових типів задач за один тест ({greedyPlan.learnedCount} → {greedyPlan.recommendedNext.cumulativeLearned}{' '}
                    із {greedyPlan.totalUniqueTemplates}, {greedyPlan.recommendedNext.cumulativePct}%).
                  </p>
                </>
              ) : (
                <h2 className="text-lg font-bold text-emerald-800">
                  Ти вже розібрав усі {greedyPlan.totalUniqueTemplates} типів задач!
                </h2>
              )}
            </div>
            {greedyPlan.recommendedNext && digitizedTestIds.has(greedyPlan.recommendedNext.testId) && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onOpenVariant(greedyPlan.recommendedNext!.testId)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Розв’язати
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Пройдено тестів</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {completedTestIds.length} / {tests.length}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Освоєно типів задач</span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {greedyPlan.learnedCount} / {greedyPlan.totalUniqueTemplates}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Залишилось до 100%</span>
            <span className="font-bold text-blue-700 tabular-nums">
              {greedyPlan.stepsToSaturation} тест.
            </span>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Експорт
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Імпорт
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" />
          </div>
          {importMsg && <p className="text-[11px] font-medium text-emerald-700">{importMsg}</p>}
        </div>
      </div>

      {/* Saturation Curve */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-blue-700" />
          <h3 className="text-sm font-bold text-slate-900">
            Динаміка прогресу: як швидко ти закриєш усі типові задачі
          </h3>
        </div>
        <div className="thin-scroll overflow-x-auto">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-44 w-full min-w-[320px]">
            {[0, 25, 50, 75, 100].map((pct) => {
              const y = padT + (1 - pct / 100) * plotH;
              return (
                <g key={pct}>
                  <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                  <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#64748B">
                    {pct}%
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="#1D4ED8" strokeWidth="2.5" points={polyline} />
            {curve.map((pt, i) => {
              const x = padL + (pt.step / maxStep) * plotW;
              const y = padT + (1 - pt.pct / 100) * plotH;
              if (curve.length > 24 && i !== 0 && i !== curve.length - 1 && i % 3 !== 0) return null;
              return (
                <circle key={pt.step} cx={x} cy={y} r="3" fill="#1D4ED8">
                  <title>
                    Крок {pt.step}: {pt.label} — {pt.learned} шаблонів ({pt.pct}%)
                  </title>
                </circle>
              );
            })}
            <text x={padL} y={svgH - 6} fontSize="10" fill="#64748B">
              Крок 0
            </text>
            <text x={svgW - padR} y={svgH - 6} textAnchor="end" fontSize="10" fill="#64748B">
              Крок {maxStep} (насичення)
            </text>
          </svg>
        </div>
      </div>

      {/* Tests Checklist */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Усі тести бази ({tests.length})</h3>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {([
              ['all', 'Усі'],
              ['nmt', 'НМТ (2022–2026)'],
              ['zno', 'ЗНО (2007–2021)'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterYear(key)}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  filterYear === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTests.map((t) => {
            const done = completedSet.has(t.testId);
            return (
              <div
                key={t.testId}
                className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition ${
                  done ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleTest(t.testId)}
                  className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                >
                  {done ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 leading-snug">{t.testLabel}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                      {t.taskCount} завд. · {t.uniqueTemplates.length} шабл. · {t.trickCount} трюк.
                    </div>
                  </div>
                </button>
                {digitizedTestIds.has(t.testId) ? (
                  <button
                    type="button"
                    onClick={() => onOpenVariant(t.testId)}
                    className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    {(() => {
                      const savedCount = Object.keys(variantProgress?.[t.testId] ?? {}).length;
                      return savedCount > 0 && !done ? `Продовжити (${savedCount})` : 'Пройти';
                    })()}
                  </button>
                ) : (
                  <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-500">
                    аналітика
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
