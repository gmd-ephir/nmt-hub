import {
  ArrowRight,
  Atom,
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  Flame,
  LineChart,
  Rocket,
  Target,
  Zap,
} from 'lucide-react';
import type { SubjectTab } from '../lib/introGate';

interface IntroViewProps {
  mathCompleted: number;
  mathAttempts: number;
  physicsCompleted: number;
  physicsTotal: number;
  onSelectSubject: (subject: SubjectTab) => void;
}

const SPEEDRUN_STEPS = [
  {
    step: '01',
    icon: Target,
    title: 'Не розв’язуй усе підряд',
    text: 'Зазирни в «Мій план» — сайт сам підкаже один тест, який закриє максимум тем за раз, замість п’яти випадкових.',
  },
  {
    step: '02',
    icon: Zap,
    title: 'Набивай руку в «Тренажері»',
    text: 'Обирай реальний варіант НМТ або мікс по темах. Кожна відповідь по кнопці «Відповісти» зберігається миттєво — можеш вийти хоч посеред тесту і потім продовжити з того ж місця.',
  },
  {
    step: '03',
    icon: Flame,
    title: 'Добивай те, на чому гориш',
    text: 'У «Прогалинах» видно червоні теми, де ти реально зливаєш бали, а в «Схемах задач» лежать короткі розбори без підручникової води.',
  },
] as const;

const TAB_CHEATSHEET = [
  { icon: Zap, name: 'Тренажер', desc: 'Реальні тести 2007–2026 і швидкі добірки задач із поясненням.' },
  { icon: BookOpen, name: 'Схеми задач', desc: 'Типові ходи в 2–3 кроки: побачив умову — одразу знаєш формулу.' },
  { icon: Compass, name: 'Мій план', desc: 'Готова черга варіантів, щоб закрити всю програму швидше.' },
  { icon: CheckCircle2, name: 'Прогалини', desc: 'Карта тем НМТ: видно, що вже норм, а де втрачаються бали.' },
  { icon: LineChart, name: 'Динаміка', desc: 'Чи росте твій результат і точність від спроби до спроби.' },
  { icon: Rocket, name: 'Прогноз балу', desc: 'Чесний підрахунок, на скільки балів НМТ ти йдеш прямо зараз.' },
] as const;

export function IntroView({
  mathCompleted,
  mathAttempts,
  physicsCompleted,
  physicsTotal,
  onSelectSubject,
}: IntroViewProps) {
  const hasAnyProgress = mathCompleted > 0 || mathAttempts > 0 || physicsCompleted > 0;

  return (
    <div className="mx-auto max-w-[1040px] px-4 sm:px-6 py-6 sm:py-8 space-y-5 animate-reveal">
      {/* Hero: 10-second TL;DR */}
      <section className="rounded-2xl border border-[#E2E6EC] bg-white p-5 sm:p-7 shadow-xs">
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
          <Rocket className="h-3.5 w-3.5" />
          Гід за 30 секунд · НМТ 2007–2026
        </div>

        <h2 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] leading-tight">
          Як витиснути максимум балів на НМТ і не згоріти
        </h2>

        <p className="mt-2.5 max-w-2xl text-sm sm:text-[15px] leading-relaxed text-slate-600">
          Тут зібрані всі реальні тести з математики (53 варіанти) та фізики (45 варіантів). Без довгих лекцій і платних марафонів — просто відкриваєш і набиваєш руку на задачах, які реально випадають на НМТ.
        </p>

        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => onSelectSubject('math')}
            className="inline-flex items-center justify-between sm:justify-center gap-2.5 rounded-xl bg-[#1D4ED8] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1E40AF] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Calculator className="h-4 w-4" />
              <span>{mathCompleted > 0 || mathAttempts > 0 ? 'Продовжити Математику' : 'Погнали в Математику'}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-100">
              {mathCompleted > 0 ? `${mathCompleted}/53` : '53 тести'}
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectSubject('physics')}
            className="inline-flex items-center justify-between sm:justify-center gap-2.5 rounded-xl border border-[#E2E6EC] bg-[#F6F7F9] px-4 py-3 text-sm font-bold text-[#0F172A] transition hover:border-blue-300 hover:bg-white cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Atom className="h-4 w-4 text-[#1D4ED8]" />
              <span>{physicsCompleted > 0 ? 'Продовжити Фізику' : 'Погнали у Фізику'}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              {physicsCompleted > 0 ? `${physicsCompleted}/${physicsTotal}` : `${physicsTotal} тестів`}
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          {hasAnyProgress
            ? 'У тебе вже є збережений прогрес, тож при наступному вході сайт одразу відкриє твій предмет. Ця підказка завжди під рукою у вкладці «Старт».'
            : 'Поки не зробиш перші завдання, при вході буде відкриватися ця сторінка. Щойно вирішиш хоча б пару задач — наступного разу одразу перекине у твій предмет.'}
        </p>
      </section>

      {/* 3-step speedrun */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {SPEEDRUN_STEPS.map(({ step, icon: Icon, title, text }) => (
          <article key={step} className="rounded-2xl border border-[#E2E6EC] bg-white p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8]">
                <Icon className="h-4 w-4" />
              </span>
              <span className="font-mono-tabular text-xs font-bold text-slate-400">КРОК {step}</span>
            </div>
            <h3 className="font-display text-[15px] font-bold text-[#0F172A]">{title}</h3>
            <p className="text-[13px] leading-relaxed text-slate-600">{text}</p>
          </article>
        ))}
      </section>

      {/* 6-tab cheat sheet */}
      <section className="rounded-2xl border border-[#E2E6EC] bg-white p-5 space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            Що є всередині предмета (коротко про 6 вкладок)
          </h3>
          <span className="text-xs font-medium text-slate-500">Працює однаково для математики і фізики</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {TAB_CHEATSHEET.map(({ icon: Icon, name, desc }) => (
            <div key={name} className="rounded-xl border border-[#E2E6EC] bg-[#F6F7F9]/70 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#0F172A]">
                <Icon className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
                <span>{name}</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Anti-stress note */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs sm:text-[13px] text-emerald-950">
        <span>
          <strong>Лайфхак:</strong> зробив 3 задачі в метро — закрив вкладку — ввечері відкрив і докрутив тест далі з того ж питання.
        </span>
      </div>
    </div>
  );
}
