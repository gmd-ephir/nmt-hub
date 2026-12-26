import { MathSection } from '../data/types';

export const SECTION_STYLES: Record<
  MathSection,
  { badge: string; bar: string; dot: string; shortLabel: string }
> = {
  'Числа і вирази': {
    badge: 'bg-blue-50 text-blue-800 border-blue-200',
    bar: 'bg-blue-600',
    dot: 'bg-blue-600',
    shortLabel: 'Числа',
  },
  'Рівняння і нерівності': {
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    bar: 'bg-indigo-600',
    dot: 'bg-indigo-600',
    shortLabel: 'Рівняння',
  },
  'Функції': {
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    bar: 'bg-cyan-600',
    dot: 'bg-cyan-600',
    shortLabel: 'Функції',
  },
  'Комбінаторика та ймовірність': {
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
    bar: 'bg-violet-600',
    dot: 'bg-violet-600',
    shortLabel: 'Ймовірн.',
  },
  'Планіметрія': {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    bar: 'bg-emerald-600',
    dot: 'bg-emerald-600',
    shortLabel: 'Планім.',
  },
  'Стереометрія': {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    bar: 'bg-amber-600',
    dot: 'bg-amber-600',
    shortLabel: 'Стереом.',
  },
  'Координати і вектори': {
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    bar: 'bg-rose-600',
    dot: 'bg-rose-600',
    shortLabel: 'Вектори',
  },
};

export const SECTION_HEX: Record<MathSection, string> = {
  'Числа і вирази': '#2563EB',
  'Рівняння і нерівності': '#4F46E5',
  'Функції': '#0891B2',
  'Комбінаторика та ймовірність': '#7C3AED',
  'Планіметрія': '#059669',
  'Стереометрія': '#D97706',
  'Координати і вектори': '#E11D48',
};

export function hasHiddenTrick(trick?: string): boolean {
  return !!trick && trick.trim() !== '' && trick.trim() !== 'без прихованого трюку';
}

export function formatUkDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}
