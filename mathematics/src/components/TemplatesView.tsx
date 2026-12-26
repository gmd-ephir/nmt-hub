import React, { useMemo, useState } from 'react';
import {
  Search,
  Lightbulb,
  CheckCircle2,
  Circle,
  ArrowUpRight,
  ChevronDown,
  Tag,
} from 'lucide-react';
import { ALL_SECTIONS, TemplateCatalogEntry } from '../analytics';
import { TemplateStats } from '../data/archiveTypes';
import { MathSection } from '../data/types';
import { SECTION_STYLES } from '../lib/uiHelpers';
import { MathText } from './MathText';

interface TemplatesViewProps {
  catalog: TemplateCatalogEntry[];
  templateStats: Record<string, TemplateStats>;
  digitizedTaskIds: Set<string>;
  onOpenTask: (testId: string, qNum: number) => void;
  onPracticeTemplate: (templateId: string) => void;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  catalog,
  templateStats,
  digitizedTaskIds,
  onOpenTask,
  onPracticeTemplate,
}) => {
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<MathSection | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'learned' | 'unlearned'>('all');
  const [trickOnly, setTrickOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((tpl) => {
      if (section !== 'all' && tpl.section !== section) return false;
      if (status === 'learned' && !tpl.learned) return false;
      if (status === 'unlearned' && tpl.learned) return false;
      if (trickOnly && !tpl.hasTrick) return false;
      if (q) {
        const hay = `${tpl.template_id} ${tpl.topic} ${tpl.decorations.join(' ')} ${tpl.tricks.join(' ')} ${tpl.sampleAlgorithm}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, query, section, status, trickOnly]);

  const learnedTotal = useMemo(() => catalog.filter((c) => c.learned).length, [catalog]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">База канонічних шаблонів</h2>
            <p className="text-xs text-slate-600">
              {catalog.length} унікальних шаблонів · вивчено за трекером: {learnedTotal}. Натисніть
              декорацію, щоб відкрити точну задачу (позначка «інтерактивно») або подібне завдання НМТ того самого шаблону.
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
            Показано: {filtered.length}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Пошук шаблону, сюжету, трюку..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
            />
          </div>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value as MathSection | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 sm:text-sm"
            aria-label="Розділ"
          >
            <option value="all">Усі розділи</option>
            {ALL_SECTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'all' | 'learned' | 'unlearned')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 sm:text-sm"
            aria-label="Статус вивчення"
          >
            <option value="all">Усі статуси</option>
            <option value="learned">Вивчені</option>
            <option value="unlearned">Не вивчені</option>
          </select>
          <button
            type="button"
            onClick={() => setTrickOnly((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm ${
              trickOnly
                ? 'border-amber-500 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Lightbulb className="h-4 w-4" />
            Лише з трюком
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.map((tpl) => {
          const isOpen = expandedId === tpl.template_id;
          const st = templateStats[tpl.template_id];
          const secStyle = SECTION_STYLES[tpl.section];

          return (
            <div
              key={tpl.template_id}
              className="rounded-xl border border-slate-200 bg-white transition hover:border-slate-300"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : tpl.template_id)}
                className="flex w-full items-start justify-between gap-3 p-3.5 text-left cursor-pointer sm:p-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {tpl.learned ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                    )}
                    <span className="text-sm font-bold text-slate-900">{tpl.template_id}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${secStyle.badge}`}>
                      {tpl.section}
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums">
                      {tpl.totalCount} появ · {tpl.years[0]}–{tpl.years[tpl.years.length - 1]}
                    </span>
                    {tpl.hasTrick && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                        <Lightbulb className="h-3 w-3" />
                        Прихований трюк
                      </span>
                    )}
                    {st && st.attempts > 0 && (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          st.accuracy >= 75
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        Тренажер: {st.accuracy}% ({st.correct}/{st.attempts})
                      </span>
                    )}
                  </div>
                </div>
                <ChevronDown
                  className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isOpen && (
                <div className="space-y-3 border-t border-slate-100 px-3.5 pt-3 pb-4 sm:px-4">
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Тема програми:</span> {tpl.topic}
                  </div>
                  <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-sm text-slate-800">
                    <div className="mb-1 text-[11px] font-semibold uppercase text-blue-800">
                      Покроковий алгоритм
                    </div>
                    <MathText text={tpl.sampleAlgorithm} />
                  </div>
                  {tpl.tricks.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-950 space-y-1">
                      <div className="font-semibold text-amber-900">Приховані трюки / містки:</div>
                      {tpl.tricks.map((tr, i) => (
                        <div key={i}>
                          • <MathText text={tr} />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Clickable Decorations in Tests */}
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                        <Tag className="h-3.5 w-3.5 text-slate-500" />
                        Декорації у тестах ({tpl.occurrences.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => onPracticeTemplate(tpl.template_id)}
                        className="rounded-lg bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        Тренувати цей шаблон
                      </button>
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {tpl.occurrences.map((occ, idx) => {
                        const isLive = digitizedTaskIds.has(`${occ.testId}#${occ.qNum}`);
                        return (
                          <button
                            key={`${occ.testId}-${occ.qNum}-${idx}`}
                            type="button"
                            onClick={() => onOpenTask(occ.testId, occ.qNum)}
                            className="group flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-left text-xs transition hover:border-blue-400 hover:bg-blue-50/60 cursor-pointer"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900 group-hover:text-blue-800">
                                <span>{occ.testLabel} · №{occ.qNum}</span>
                                <span
                                  className={`rounded border px-1 py-0 text-[10px] font-medium ${
                                    isLive
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      : 'border-slate-200 bg-white text-slate-500'
                                  }`}
                                >
                                  {isLive ? 'інтерактивно' : 'аналітика'}
                                </span>
                              </div>
                              <div className="truncate text-slate-600">{occ.decoration}</div>
                            </div>
                            <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-700" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            Шаблонів за вашим запитом не знайдено.
          </div>
        )}
      </div>
    </div>
  );
};
