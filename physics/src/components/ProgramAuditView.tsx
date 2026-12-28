import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
} from 'lucide-react';
import { SECTIONS, TEMPLATE_MAP } from '../lib/database';
import type { ProgramAuditItem, SectionId } from '../types/physics';

interface ProgramAuditViewProps {
  items: ProgramAuditItem[];
  coveredCount: number;
  partialCount: number;
  blindSpotCount: number;
  coveragePct: number;
  onOpenTemplate: (templateId: string) => void;
}

const SECTION_BADGES: Record<SectionId, string> = {
  mechanics: 'border-blue-200 bg-blue-50 text-blue-800',
  molecular: 'border-amber-200 bg-amber-50 text-amber-800',
  electro: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  waves_optics: 'border-violet-200 bg-violet-50 text-violet-800',
  quantum_relativity: 'border-red-200 bg-red-50 text-red-800',
};

function pluralBlindSpots(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} біла пляма`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${n} білі плями`;
  }
  return `${n} білих плям`;
}

function pluralAppearances(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} поява`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${n} появи`;
  }
  return `${n} появ`;
}

export function ProgramAuditView({
  items,
  coveredCount,
  partialCount,
  blindSpotCount,
  coveragePct,
  onOpenTemplate,
}: ProgramAuditViewProps) {
  const [sectionFilter, setSectionFilter] = useState<'all' | SectionId>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'covered' | 'partial' | 'blind_spot'
  >('all');

  const onlyGaps = statusFilter === 'blind_spot';

  const filtered = useMemo(
    () =>
      items.filter((i) => {
        if (sectionFilter !== 'all' && i.topic.section !== sectionFilter)
          return false;
        if (statusFilter !== 'all' && i.status !== statusFilter) return false;
        return true;
      }),
    [items, sectionFilter, statusFilter],
  );

  const grouped = useMemo(() => {
    return SECTIONS.map((sec) => ({
      section: sec,
      rows: filtered.filter((i) => i.topic.section === sec.id),
    })).filter((g) => g.rows.length > 0);
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Теми програми НМТ</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {coveragePct}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {coveredCount + partialCount}/{items.length} з задачами
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="text-xs text-emerald-700">Закриті підтеми</div>
          <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
            {coveredCount}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700/80">
            рідкі: {partialCount}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="text-xs text-amber-800">Прогалини (не було в тестах)</div>
          <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
            {blindSpotCount}
          </div>
          <div className="mt-0.5 text-[11px] text-amber-800/80">
            не було в 2007–2026 рр.
          </div>
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
          <button
            type="button"
            onClick={() => setStatusFilter(onlyGaps ? 'all' : 'blind_spot')}
            className={`w-full rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              onlyGaps
                ? 'border-amber-500 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {onlyGaps ? 'Показати всі теми' : 'Лише теми з прогалинами'}
          </button>
          <select
            value={sectionFilter}
            onChange={(e) =>
              setSectionFilter(e.target.value as 'all' | SectionId)
            }
            aria-label="Розділ програми"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">Усі розділи</option>
            {SECTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortLabel}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-3">
        {grouped.map(({ section, rows }) => {
          const gaps = rows.filter((r) => r.status === 'blind_spot').length;
          const totalAppearances = rows.reduce((s, r) => s + r.appearanceCount, 0);
          return (
            <div
              key={section.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${SECTION_BADGES[section.id]}`}>
                      {section.shortLabel}
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                      {rows.length} тем · {totalAppearances} появ
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {section.order}. {section.label}
                  </h3>
                </div>
                <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 tabular-nums">
                  {gaps > 0 ? pluralBlindSpots(gaps) : 'усі підтеми покрито'}
                </span>
              </div>

              <ul className="space-y-1.5">
                {rows.map((item) => {
                  const isGap = item.status === 'blind_spot';
                  const isPartial = item.status === 'partial';
                  return (
                    <li
                      key={item.topic.id}
                      className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        isGap || isPartial
                          ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                          : 'border-slate-100 bg-slate-50/70 text-slate-800'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        {isGap || isPartial ? (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="leading-snug font-semibold text-slate-900">
                            <span className="mr-1.5 font-mono text-[11px] font-medium text-slate-500">
                              {item.topic.id}
                            </span>
                            {item.topic.title}
                          </div>
                          <div className="text-[11px] text-slate-600 leading-snug">
                            {item.topic.blindSpotReason ? (
                              <>
                                <span className="font-semibold text-amber-900">
                                  Чому біла пляма:{' '}
                                </span>
                                {item.topic.blindSpotReason}
                              </>
                            ) : (
                              item.topic.requirements
                            )}
                          </div>
                          {item.templateIds.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {item.templateIds.map((tid) => {
                                const tpl = TEMPLATE_MAP[tid];
                                return (
                                  <button
                                    key={tid}
                                    type="button"
                                    onClick={() => onOpenTemplate(tid)}
                                    title={tpl?.title}
                                    className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer"
                                  >
                                    {tid}
                                    <ArrowUpRight className="h-2.5 w-2.5" />
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          isGap || isPartial
                            ? 'bg-amber-200/70 text-amber-950'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {isGap
                          ? 'Прогалина'
                          : isPartial
                            ? `Рідка · ${pluralAppearances(item.appearanceCount)}`
                            : `${pluralAppearances(item.appearanceCount)} · ${item.templateIds.length} шабл.`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
