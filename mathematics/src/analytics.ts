import { MathSection, ProgramTopicDef, TaskRecord } from './data/types';

export const ALL_SECTIONS: MathSection[] = [
  'Числа і вирази',
  'Рівняння і нерівності',
  'Функції',
  'Комбінаторика та ймовірність',
  'Планіметрія',
  'Стереометрія',
  'Координати і вектори',
];

export const ALGEBRA_SECTIONS = new Set<MathSection>([
  'Числа і вирази',
  'Рівняння і нерівності',
  'Функції',
  'Комбінаторика та ймовірність',
]);

export const GEOMETRY_SECTIONS = new Set<MathSection>([
  'Планіметрія',
  'Стереометрія',
  'Координати і вектори',
]);

export function parseTestYear(testId: string): number {
  const m = testId.match(/(20\d{2})/);
  return m ? Number(m[1]) : 0;
}

export interface TestSummary {
  testId: string;
  testLabel: string;
  year: number;
  taskCount: number;
  uniqueTemplates: string[];
  trickCount: number;
  formatLabel: string;
}

export function getUniqueTests(tasks: TaskRecord[]): TestSummary[] {
  const map = new Map<
    string,
    { testId: string; testLabel: string; year: number; tasks: TaskRecord[]; templates: Set<string>; tricks: number }
  >();
  for (const t of tasks) {
    let entry = map.get(t.testId);
    if (!entry) {
      entry = {
        testId: t.testId,
        testLabel: t.testLabel,
        year: parseTestYear(t.testId),
        tasks: [],
        templates: new Set<string>(),
        tricks: 0,
      };
      map.set(t.testId, entry);
    }
    entry.tasks.push(t);
    entry.templates.add(t.template_id);
    if (t.math_trick && t.math_trick !== 'без прихованого трюку') {
      entry.tricks++;
    }
  }

  return Array.from(map.values())
    .map((e) => ({
      testId: e.testId,
      testLabel: e.testLabel,
      year: e.year,
      taskCount: e.tasks.length,
      uniqueTemplates: Array.from(e.templates),
      trickCount: e.tricks,
      formatLabel: e.year >= 2022 ? `НМТ (${e.tasks.length})` : `ЗНО (${e.tasks.length})`,
    }))
    .sort((a, b) => b.year - a.year || a.testId.localeCompare(b.testId));
}

export interface TemplateOccurrence {
  testId: string;
  testLabel: string;
  year: number;
  qNum: number;
  decoration: string;
  math_trick: string;
  stepAlgorithm: string;
}

export interface TemplateCatalogEntry {
  template_id: string;
  section: MathSection;
  topic: string;
  totalCount: number;
  years: number[];
  occurrences: TemplateOccurrence[];
  decorations: string[];
  allDecorations: string[];
  tricks: string[];
  hasTrick: boolean;
  learned: boolean;
  sampleAlgorithm: string;
}

export function getTemplateCatalog(
  tasks: TaskRecord[],
  completedTestIds: string[]
): TemplateCatalogEntry[] {
  const completedSet = new Set(completedTestIds);
  const byTpl = new Map<string, TaskRecord[]>();
  for (const t of tasks) {
    const arr = byTpl.get(t.template_id);
    if (arr) arr.push(t);
    else byTpl.set(t.template_id, [t]);
  }

  const entries: TemplateCatalogEntry[] = [];
  for (const [template_id, list] of byTpl.entries()) {
    const sorted = [...list].sort(
      (a, b) => parseTestYear(b.testId) - parseTestYear(a.testId) || a.qNum - b.qNum
    );
    const yearsSet = new Set<number>();
    const storyDecorations = new Set<string>();
    const allDecorations = new Set<string>();
    const tricksSet = new Set<string>();
    let learned = false;

    const occurrences: TemplateOccurrence[] = sorted.map((t) => {
      const y = parseTestYear(t.testId);
      yearsSet.add(y);
      if (completedSet.has(t.testId)) learned = true;
      const dec = t.decoration.trim();
      allDecorations.add(dec);
      if (!/^гола формула/i.test(dec)) {
        storyDecorations.add(dec);
      }
      if (t.math_trick && t.math_trick !== 'без прихованого трюку') {
        tricksSet.add(t.math_trick);
      }
      return {
        testId: t.testId,
        testLabel: t.testLabel,
        year: y,
        qNum: t.qNum,
        decoration: t.decoration,
        math_trick: t.math_trick,
        stepAlgorithm: t.stepAlgorithm,
      };
    });

    entries.push({
      template_id,
      section: sorted[0].section,
      topic: sorted[0].topic,
      totalCount: list.length,
      years: Array.from(yearsSet).sort((a, b) => a - b),
      occurrences,
      decorations: Array.from(storyDecorations),
      allDecorations: Array.from(allDecorations),
      tricks: Array.from(tricksSet),
      hasTrick: tricksSet.size > 0,
      learned,
      sampleAlgorithm: sorted[0].stepAlgorithm,
    });
  }

  return entries.sort((a, b) => b.totalCount - a.totalCount || a.template_id.localeCompare(b.template_id));
}

export interface GreedyStep {
  stepIndex: number;
  testId: string;
  testLabel: string;
  year: number;
  newCount: number;
  newTemplates: string[];
  cumulativeLearned: number;
  cumulativePct: number;
}

export interface GreedyPlan {
  totalUniqueTemplates: number;
  learnedCount: number;
  remainingCount: number;
  stepsToSaturation: number;
  recommendedNext: GreedyStep | null;
  steps: GreedyStep[];
  curvePoints: Array<{ step: number; learned: number; pct: number; label: string }>;
}

export function getGreedyPlan(tasks: TaskRecord[], completedTestIds: string[]): GreedyPlan {
  const tests = getUniqueTests(tasks);
  const allTemplates = new Set<string>(tasks.map((t) => t.template_id));
  const totalUniqueTemplates = allTemplates.size;
  const completedSet = new Set(completedTestIds);

  const learnedSet = new Set<string>();
  for (const t of tasks) {
    if (completedSet.has(t.testId)) {
      learnedSet.add(t.template_id);
    }
  }

  const initialLearned = learnedSet.size;
  const remainingTests = tests.filter((t) => !completedSet.has(t.testId));
  const steps: GreedyStep[] = [];
  const curvePoints: Array<{ step: number; learned: number; pct: number; label: string }> = [
    {
      step: 0,
      learned: initialLearned,
      pct: totalUniqueTemplates ? Math.round((initialLearned / totalUniqueTemplates) * 1000) / 10 : 0,
      label: 'Поточний стан',
    },
  ];

  const pool = [...remainingTests];
  let stepIdx = 0;

  while (pool.length > 0) {
    let bestIdx = -1;
    let bestNew: string[] = [];

    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i];
      const newTpls = candidate.uniqueTemplates.filter((tpl) => !learnedSet.has(tpl));
      if (bestIdx === -1) {
        bestIdx = i;
        bestNew = newTpls;
      } else if (newTpls.length > bestNew.length) {
        bestIdx = i;
        bestNew = newTpls;
      } else if (newTpls.length === bestNew.length) {
        const bestTest = pool[bestIdx];
        if (
          candidate.year > bestTest.year ||
          (candidate.year === bestTest.year && candidate.uniqueTemplates.length > bestTest.uniqueTemplates.length)
        ) {
          bestIdx = i;
          bestNew = newTpls;
        }
      }
    }

    const chosen = pool.splice(bestIdx, 1)[0];
    if (bestNew.length === 0) {
      break;
    }

    stepIdx++;
    for (const tpl of bestNew) learnedSet.add(tpl);
    const pct = totalUniqueTemplates ? Math.round((learnedSet.size / totalUniqueTemplates) * 1000) / 10 : 100;

    steps.push({
      stepIndex: stepIdx,
      testId: chosen.testId,
      testLabel: chosen.testLabel,
      year: chosen.year,
      newCount: bestNew.length,
      newTemplates: bestNew,
      cumulativeLearned: learnedSet.size,
      cumulativePct: pct,
    });

    curvePoints.push({
      step: stepIdx,
      learned: learnedSet.size,
      pct,
      label: chosen.testLabel,
    });
  }

  return {
    totalUniqueTemplates,
    learnedCount: initialLearned,
    remainingCount: totalUniqueTemplates - initialLearned,
    stepsToSaturation: steps.length,
    recommendedNext: steps.length > 0 ? steps[0] : null,
    steps,
    curvePoints,
  };
}

interface SubtopicRule {
  topic: string;
  subtopic: string;
  pattern: RegExp;
}

const SUBTOPIC_RULES: SubtopicRule[] = [
  // Числа і вирази
  {
    topic: 'Дійсні числа, ознаки подільності, округлення, степені й корені, модуль',
    subtopic: 'Дії з дійсними числами, взаємно обернені числа та числові проміжки',
    pattern: /обернен|порівнянн.*чисел|числов.*проміж|діями|дробових|різниці|оцінювання.*знака/i,
  },
  {
    topic: 'Дійсні числа, ознаки подільності, округлення, степені й корені, модуль',
    subtopic: 'Ознаки подільності чисел та знаходження НСД і НСК, остача від ділення',
    pattern: /подільност|дільник|простим|остач|НСД|НСК/i,
  },
  {
    topic: 'Дійсні числа, ознаки подільності, округлення, степені й корені, модуль',
    subtopic: 'Округлення цілих і десяткових дробів, перетворення звичайного дробу в десятковий',
    pattern: /округлен/i,
  },
  {
    topic: 'Дійсні числа, ознаки подільності, округлення, степені й корені, модуль',
    subtopic: 'Перетворення нескінченного періодичного дробу у звичайний',
    pattern: /періодичн\w* дроб|нескінченн\w* періодичн/i,
  },
  {
    topic: 'Дійсні числа, ознаки подільності, округлення, степені й корені, модуль',
    subtopic: 'Степінь з натуральним, цілим та раціональним показником і корінь n-го степеня',
    pattern: /степен|корен|стандартний вигляд|радикал|множника під знак кореня/i,
  },
  {
    topic: 'Дійсні числа, ознаки подільності, округлення, степені й корені, модуль',
    subtopic: 'Модуль дійсного числа, властивості модуля та розкриття √(a²)=|a|',
    pattern: /модул|\\sqrt\{a\^2\}/i,
  },
  {
    topic: 'Відношення та пропорції, відсотки, арифметичні текстові задачі',
    subtopic: 'Відношення, основна властивість пропорції та пропорційний поділ',
    pattern: /пропорц|відношен|продуктивності/i,
  },
  {
    topic: 'Відношення та пропорції, відсотки, арифметичні текстові задачі',
    subtopic: 'Основні задачі на відсотки, знижки, подорожчання та концентрацію',
    pattern: /відсот|знижк|концентрац/i,
  },
  {
    topic: 'Відношення та пропорції, відсотки, арифметичні текстові задачі',
    subtopic: 'Арифметичні текстові задачі на покупки, акції, тарифи, оцінки й розрахунки',
    pattern: /покупк|витрат|остачу|тариф|акці/i,
  },
  {
    topic: 'Раціональні, ірраціональні, степеневі, логарифмічні та тригонометричні вирази',
    subtopic: 'Формули скороченого множення та перетворення раціональних дробів',
    pattern: /многочлен|скороч|різниці квадратів|розкладання|параметр підстановкою|раціонально/i,
  },
  {
    topic: 'Раціональні, ірраціональні, степеневі, логарифмічні та тригонометричні вирази',
    subtopic: 'Перетворення ірраціональних та степеневих виразів із параметром або змінною',
    pattern: /степенев|корен|ірраціонал|радикал|золотий перетин/i,
  },
  {
    topic: 'Раціональні, ірраціональні, степеневі, логарифмічні та тригонометричні вирази',
    subtopic: 'Властивості логарифмів, основна логарифмічна тотожність та зміна основи',
    pattern: /логарифм/i,
  },
  {
    topic: 'Раціональні, ірраціональні, степеневі, логарифмічні та тригонометричні вирази',
    subtopic: 'Тригонометричні тотожності, формули зведення та подвійний кут',
    pattern: /тригонометрич/i,
  },
  {
    topic: 'Раціональні, ірраціональні, степеневі, логарифмічні та тригонометричні вирази',
    subtopic: 'Доведення тригонометричних та алгебраїчних тотожностей (профільний рівень)',
    pattern: /доведення.*тотожност/i,
  },
  // Рівняння і нерівності
  {
    topic: 'Лінійні, квадратні, раціональні та ірраціональні рівняння й нерівності',
    subtopic: 'Лінійні рівняння та нерівності першого степеня, вираження змінної з формули',
    pattern: /лінійне|лінійна|вираження змінної|пропорція та лінійне/i,
  },
  {
    topic: 'Лінійні, квадратні, раціональні та ірраціональні рівняння й нерівності',
    subtopic: 'Квадратні рівняння, теорема Вієта, квадратні та дробово-раціональні нерівності (метод інтервалів)',
    pattern: /квадратн|методом інтервалів|цілих розв’язків|нерівності або тотожності/i,
  },
  {
    topic: 'Лінійні, квадратні, раціональні та ірраціональні рівняння й нерівності',
    subtopic: 'Дробово-раціональні та біквадратні рівняння, зведення до квадратного',
    pattern: /дробово-раціональне|біквадратне|трансцендентної/i,
  },
  {
    topic: 'Лінійні, квадратні, раціональні та ірраціональні рівняння й нерівності',
    subtopic: 'Ірраціональні рівняння та нерівності з урахуванням ОДЗ',
    pattern: /ірраціональне|ірраціональн/i,
  },
  {
    topic: 'Показникові, логарифмічні та тригонометричні рівняння й нерівності',
    subtopic: 'Показникові рівняння та нерівності зі спільною основою або виносом множника',
    pattern: /показников/i,
  },
  {
    topic: 'Показникові, логарифмічні та тригонометричні рівняння й нерівності',
    subtopic: 'Логарифмічні рівняння та нерівності з урахуванням ОДЗ і монотонності основи',
    pattern: /логарифмічн/i,
  },
  {
    topic: 'Показникові, логарифмічні та тригонометричні рівняння й нерівності',
    subtopic: 'Тригонометричні рівняння, відбір коренів на проміжку та зведення до квадратного',
    pattern: /тригонометрич/i,
  },
  {
    topic: 'Системи рівнянь і нерівностей, рівняння з модулем',
    subtopic: 'Системи лінійних і нелінійних рівнянь (підстановка, додавання, заміна)',
    pattern: /система.*рівнянь|системи/i,
  },
  {
    topic: 'Системи рівнянь і нерівностей, рівняння з модулем',
    subtopic: 'Системи нерівностей з однією змінною та визначення інтервалу розв’язків',
    pattern: /система.*нерівностей/i,
  },
  {
    topic: 'Системи рівнянь і нерівностей, рівняння з модулем',
    subtopic: 'Рівняння та нерівності, що містять змінну під знаком модуля',
    pattern: /модул/i,
  },
  {
    topic: 'Текстові задачі за допомогою рівнянь/систем та завдання з параметрами',
    subtopic: 'Текстові задачі на рух, спільну роботу, розчини та цілі числа через рівняння/системи',
    pattern: /текстова задача/i,
  },
  {
    topic: 'Текстові задачі за допомогою рівнянь/систем та завдання з параметрами',
    subtopic: 'Рівняння та системи рівнянь із параметром (кількість коренів, розташування на проміжку)',
    pattern: /рівняння.*з параметром|графічний метод із параметром|система рівнянь із параметром/i,
  },
  {
    topic: 'Текстові задачі за допомогою рівнянь/систем та завдання з параметрами',
    subtopic: 'Нерівності та системи нерівностей із параметром (логарифмічні, показникові, квадратні)',
    pattern: /нерівність з параметром|система нерівностей з параметром/i,
  },
  // Функції
  {
    topic: 'Числові послідовності: арифметична та геометрична прогресії',
    subtopic: 'Формула n-го члена, різниця, характеристична властивість та сума арифметичної прогресії',
    pattern: /арифметичн|прогресі/i,
  },
  {
    topic: 'Числові послідовності: арифметична та геометрична прогресії',
    subtopic: 'Знаменник, формула n-го члена та сума перших членів геометричної прогресії',
    pattern: /геометричн|характеристична властивість/i,
  },
  {
    topic: 'Властивості та графіки функцій, перетворення графіків, обернена й періодичні функції',
    subtopic: 'Читання графіка: точка на графіку, область визначення, область значень, нулі та екстремуми',
    pattern: /читання|область визначення|область значень|нулі|пряма пропорційність|перетину графіка|відповідність/i,
  },
  {
    topic: 'Властивості та графіки функцій, перетворення графіків, обернена й періодичні функції',
    subtopic: 'Властивості елементарних функцій та парність/непарність',
    pattern: /парність|властивості степеневої|властивістю|ескіз/i,
  },
  {
    topic: 'Властивості та графіки функцій, перетворення графіків, обернена й періодичні функції',
    subtopic: 'Обернена функція (означення, графік і властивості, профільний рівень)',
    pattern: /обернен\w* функці/i,
  },
  {
    topic: 'Властивості та графіки функцій, перетворення графіків, обернена й періодичні функції',
    subtopic: 'Геометричні перетворення графіків функцій (зсуви, відображення)',
    pattern: /перенесенн|перетворен/i,
  },
  {
    topic: 'Властивості та графіки функцій, перетворення графіків, обернена й періодичні функції',
    subtopic: 'Періодичні функції: обчислення значень за періодом',
    pattern: /періодичн/i,
  },
  {
    topic: 'Похідна функції, геометричний та фізичний зміст, дослідження функцій',
    subtopic: 'Табличні похідні, похідна суми, добутку та частки двох функцій',
    pattern: /похідна многочлена|похідна частки|похідна функції в точці/i,
  },
  {
    topic: 'Похідна функції, геометричний та фізичний зміст, дослідження функцій',
    subtopic: 'Правило знаходження похідної складеної функції (профільний рівень)',
    pattern: /похідна складеної|складен\w* функці/i,
  },
  {
    topic: 'Похідна функції, геометричний та фізичний зміст, дослідження функцій',
    subtopic: 'Геометричний і фізичний зміст похідної: рівняння дотичної, кутовий коефіцієнт, швидкість',
    pattern: /дотичн/i,
  },
  {
    topic: 'Похідна функції, геометричний та фізичний зміст, дослідження функцій',
    subtopic: 'Дослідження функції на монотонність, екстремуми та найбільше/найменше значення',
    pattern: /дослідження|екстремум/i,
  },
  {
    topic: 'Первісна та визначений інтеграл, обчислення площ плоских фігур',
    subtopic: 'Знаходження загального вигляду первісних та відновлення функції за її первісною',
    pattern: /первісної функції|відомою первісною/i,
  },
  {
    topic: 'Первісна та визначений інтеграл, обчислення площ плоских фігур',
    subtopic: 'Формула Ньютона–Лейбніца, геометричний зміст інтеграла та площа криволінійної трапеції',
    pattern: /інтеграл/i,
  },
  // Комбінаторика та ймовірність
  {
    topic: 'Перестановки, комбінації, розміщення, правила суми та добутку',
    subtopic: 'Правила суми й добутку, перестановки та розміщення без повторень',
    pattern: /перестановк|розміщення|правила суми/i,
  },
  {
    topic: 'Перестановки, комбінації, розміщення, правила суми та добутку',
    subtopic: 'Комбінації та комбіновані вибірки з обмеженнями',
    pattern: /комбінац|вибір із фіксованими/i,
  },
  {
    topic: 'Класична ймовірність випадкової події',
    subtopic: 'Класичне визначення ймовірності події за таблицею, діаграмою чи умовою',
    pattern: /ймовірн/i,
  },
  {
    topic: 'Вибіркові характеристики (середнє, медіана, мода, розмах), діаграми й таблиці',
    subtopic: 'Аналіз таблиць, стовпчастих, лінійних та кругових діаграм',
    pattern: /діаграм|графіка руху/i,
  },
  {
    topic: 'Вибіркові характеристики (середнє, медіана, мода, розмах), діаграми й таблиці',
    subtopic: 'Обчислення середнього арифметичного, медіани, моди та розмаху вибірки',
    pattern: /середнє арифметичне|медіан|розмах|вибірк/i,
  },
  // Планіметрія
  {
    topic: 'Елементарні фігури, кути, паралельні й перпендикулярні прямі, теорема Фалеса',
    subtopic: 'Суміжні й вертикальні кути, промені та кут між прямими',
    pattern: /суміжні|вертикальні|променями/i,
  },
  {
    topic: 'Елементарні фігури, кути, паралельні й перпендикулярні прямі, теорема Фалеса',
    subtopic: 'Паралельні прямі, січна, різносторонні та внутрішні односторонні кути',
    pattern: /паралельн.*січн|відстань між паралельними/i,
  },
  {
    topic: 'Елементарні фігури, кути, паралельні й перпендикулярні прямі, теорема Фалеса',
    subtopic: 'Перпендикуляр, похила, серединний перпендикуляр та теорема Фалеса',
    pattern: /фалес|перпендикуляр.*похил/i,
  },
  {
    topic: 'Коло та круг, центральні й вписані кути, дотична, хорди',
    subtopic: 'Центральні й вписані кути, довжина дуги кола та площа круга/сектора/сегмента',
    pattern: /центральний|вписаний кут|довжина дуги|сектор|сегмент/i,
  },
  {
    topic: 'Коло та круг, центральні й вписані кути, дотична, хорди',
    subtopic: 'Дотична до кола, властивість двох дотичних, дотик кіл та хорди',
    pattern: /дотик|дотичн|хорд/i,
  },
  {
    topic: 'Трикутники (види, Піфагор, синуси/косинуси, подібність, вписане/описане коло)',
    subtopic: 'Сума кутів, нерівність трикутника, рівнобедрений і рівносторонній трикутники',
    pattern: /тупокутного|рівнобедреного|нерівність трикутника|сума кутів/i,
  },
  {
    topic: 'Трикутники (види, Піфагор, синуси/косинуси, подібність, вписане/описане коло)',
    subtopic: 'Прямокутний трикутник: теорема Піфагора, тригонометрія та пропорційні відрізки',
    pattern: /прямокутн|тригонометрія|прикладн/i,
  },
  {
    topic: 'Трикутники (види, Піфагор, синуси/косинуси, подібність, вписане/описане коло)',
    subtopic: 'Теорема синусів, теорема косинусів, медіана, бісектриса й середня лінія',
    pattern: /синусів|косинусів|медіан|бісектрис|середня лінія/i,
  },
  {
    topic: 'Трикутники (види, Піфагор, синуси/косинуси, подібність, вписане/описане коло)',
    subtopic: 'Подібність трикутників та відношення площ подібних фігур',
    pattern: /подібн/i,
  },
  {
    topic: 'Трикутники (види, Піфагор, синуси/косинуси, подібність, вписане/описане коло)',
    subtopic: 'Коло, вписане у трикутник та описане навколо трикутника',
    pattern: /вписан.*коло|описан.*коло|серединних перпендикулярів/i,
  },
  {
    topic: 'Чотирикутники та многокутники, площі та вимірювання фігур',
    subtopic: 'Паралелограм, прямокутник, ромб і квадрат: кути, діагоналі, бісектриси та площі',
    pattern: /паралелограм|прямокутник|ромб|квадрат/i,
  },
  {
    topic: 'Чотирикутники та многокутники, площі та вимірювання фігур',
    subtopic: 'Трапеція (рівнобічна й прямокутна), середня лінія та площа',
    pattern: /трапеці/i,
  },
  {
    topic: 'Чотирикутники та многокутники, площі та вимірювання фігур',
    subtopic: 'Вписані й описані чотирикутники та правильні многокутники, сума кутів n-кутника',
    pattern: /описаної трапеції|вписане та описане коло чотирикутника|многокутник/i,
  },
  {
    topic: 'Геометричні переміщення (симетрія, поворот, паралельне перенесення)',
    subtopic: 'Осьова та центральна симетрія на координатній площині',
    pattern: /симетрія/i,
  },
  {
    topic: 'Геометричні переміщення (симетрія, поворот, паралельне перенесення)',
    subtopic: 'Поворот і паралельне перенесення геометричних фігур на площині',
    pattern: /поворот\w*|паралельн\w* перенесенн\w* фігур/i,
  },
  // Стереометрія
  {
    topic: 'Прямі та площини у просторі, кути й відстані, теорема про три перпендикуляри',
    subtopic: 'Аксіоми стереометрії, паралельність та мимобіжність прямих і площин',
    pattern: /взаємне розміщення|паралельн|елементи та грані/i,
  },
  {
    topic: 'Прямі та площини у просторі, кути й відстані, теорема про три перпендикуляри',
    subtopic: 'Перпендикулярність прямої й площини, теорема про три перпендикуляри, ортогональна проєкція',
    pattern: /перпендикуляр|проєкц/i,
  },
  {
    topic: 'Прямі та площини у просторі, кути й відстані, теорема про три перпендикуляри',
    subtopic: 'Кути в просторі (між прямою і площиною, двогранний кут) та відстані між мимобіжними прямими',
    pattern: /відстаней|діагоналей|кут|мимобіж/i,
  },
  {
    topic: 'Многогранники (призма, паралелепіпед, піраміда), розгортки й перерізи',
    subtopic: 'Елементи, розгортки, площі поверхонь та об’єми призми й прямокутного паралелепіпеда',
    pattern: /призм|паралелепіпед|куб|розгортк/i,
  },
  {
    topic: 'Многогранники (призма, паралелепіпед, піраміда), розгортки й перерізи',
    subtopic: 'Правильна піраміда: апофема, висота, площі поверхонь та об’єм',
    pattern: /піраміди(?!.*переріз)/i,
  },
  {
    topic: 'Многогранники (призма, паралелепіпед, піраміда), розгортки й перерізи',
    subtopic: 'Перерізи многогранників площиною',
    pattern: /переріз/i,
  },
  {
    topic: 'Многогранники (призма, паралелепіпед, піраміда), розгортки й перерізи',
    subtopic: 'Зрізана піраміда (елементи, площа бічної поверхні, об’єм)',
    pattern: /зрізан\w* пірамід/i,
  },
  {
    topic: 'Тіла обертання (циліндр, конус, куля, сфера), площі поверхонь та об’єми',
    subtopic: 'Циліндр: осьовий переріз, розгортка, площа поверхні та об’єм',
    pattern: /циліндр/i,
  },
  {
    topic: 'Тіла обертання (циліндр, конус, куля, сфера), площі поверхонь та об’єми',
    subtopic: 'Конус: твірна, перерізи, площа поверхні та об’єм',
    pattern: /конус(?!.*зрізан)/i,
  },
  {
    topic: 'Тіла обертання (циліндр, конус, куля, сфера), площі поверхонь та об’єми',
    subtopic: 'Зрізаний конус (елементи, площа поверхні та об’єм)',
    pattern: /зрізан\w* конус/i,
  },
  {
    topic: 'Тіла обертання (циліндр, конус, куля, сфера), площі поверхонь та об’єми',
    subtopic: 'Куля та сфера: переріз площиною, площа сфери та об’єм кулі/півкулі',
    pattern: /кул|сфер/i,
  },
  // Координати і вектори
  {
    topic: 'Координати точки, відстань, середина відрізка, рівняння прямої, кола та сфери',
    subtopic: 'Координати точки в 2D/3D, відстань між точками та середина відрізка',
    pattern: /середини відрізка|відстані|3D/i,
  },
  {
    topic: 'Координати точки, відстань, середина відрізка, рівняння прямої, кола та сфери',
    subtopic: 'Рівняння прямої та рівняння кола на площині',
    pattern: /рівняння кола|рівняння прямої/i,
  },
  {
    topic: 'Координати точки, відстань, середина відрізка, рівняння прямої, кола та сфери',
    subtopic: 'Рівняння сфери у прямокутній системі координат у просторі',
    pattern: /рівняння сфери/i,
  },
  {
    topic: 'Вектори на площині та у просторі, модуль, колінеарність, скалярний добуток',
    subtopic: 'Дії з векторами в координатах та обчислення модуля вектора',
    pattern: /координати вершин|модуль векторів/i,
  },
  {
    topic: 'Вектори на площині та у просторі, модуль, колінеарність, скалярний добуток',
    subtopic: 'Колінеарність, перпендикулярність та скалярний добуток векторів, кут між векторами',
    pattern: /колінеарн|скалярний|перпендикулярність векторів/i,
  },
];

export interface SubtopicAudit {
  subtopic: string;
  taskCount: number;
  templateCount: number;
  learnedCount: number;
  status: 'covered' | 'gap';
  sampleTemplates: string[];
}

export interface TopicAudit {
  section: MathSection;
  topic: string;
  taskCount: number;
  uniqueTemplates: number;
  learnedTemplates: number;
  status: 'covered' | 'partial_gap' | 'full_gap';
  subtopics: SubtopicAudit[];
}

export interface ProgramAuditSummary {
  totalTopics: number;
  coveredTopics: number;
  totalSubtopics: number;
  coveredSubtopics: number;
  gapSubtopics: number;
  topics: TopicAudit[];
}

export function getProgramAudit(
  tasks: TaskRecord[],
  programTopics: ProgramTopicDef[],
  completedTestIds: string[]
): ProgramAuditSummary {
  const completedSet = new Set(completedTestIds);
  const byTopic = new Map<string, TaskRecord[]>();
  for (const t of tasks) {
    const arr = byTopic.get(t.topic);
    if (arr) arr.push(t);
    else byTopic.set(t.topic, [t]);
  }

  let coveredTopics = 0;
  let totalSubtopics = 0;
  let coveredSubtopics = 0;
  let gapSubtopics = 0;

  const topics: TopicAudit[] = programTopics.map((def) => {
    const topicTasks = byTopic.get(def.topic) || [];
    const topicTpls = new Set(topicTasks.map((t) => t.template_id));
    const learnedTpls = new Set(
      topicTasks.filter((t) => completedSet.has(t.testId)).map((t) => t.template_id)
    );
    if (topicTasks.length > 0) coveredTopics++;

    const subtopics: SubtopicAudit[] = def.subtopics.map((sub) => {
      totalSubtopics++;
      const rule = SUBTOPIC_RULES.find((r) => r.topic === def.topic && r.subtopic === sub);
      const matched = rule
        ? topicTasks.filter((t) =>
            rule.pattern.test(`${t.template_id} ${t.decoration} ${t.math_trick} ${t.stepAlgorithm}`)
          )
        : topicTasks;

      const tplSet = new Set(matched.map((t) => t.template_id));
      const learnedSubSet = new Set(
        matched.filter((t) => completedSet.has(t.testId)).map((t) => t.template_id)
      );

      const isCovered = matched.length > 0;
      if (isCovered) coveredSubtopics++;
      else gapSubtopics++;

      return {
        subtopic: sub,
        taskCount: matched.length,
        templateCount: tplSet.size,
        learnedCount: learnedSubSet.size,
        status: isCovered ? 'covered' : 'gap',
        sampleTemplates: Array.from(tplSet).slice(0, 4),
      };
    });

    const hasSubGap = subtopics.some((s) => s.status === 'gap');
    return {
      section: def.section,
      topic: def.topic,
      taskCount: topicTasks.length,
      uniqueTemplates: topicTpls.size,
      learnedTemplates: learnedTpls.size,
      status: topicTasks.length === 0 ? 'full_gap' : hasSubGap ? 'partial_gap' : 'covered',
      subtopics,
    };
  });

  return {
    totalTopics: programTopics.length,
    coveredTopics,
    totalSubtopics,
    coveredSubtopics,
    gapSubtopics,
    topics,
  };
}

export interface DormancyInsight {
  template_id: string;
  section: MathSection;
  gapYears: number;
  fromYear: number;
  toYear: number;
  toTestLabel: string;
  toQNum: number;
  totalAppearances: number;
  runnerUps: Array<{ template_id: string; gapYears: number; fromYear: number; toYear: number }>;
}

export interface MaskingInsight {
  template_id: string;
  section: MathSection;
  uniqueDecorationsCount: number;
  decorations: string[];
  totalAppearances: number;
  runnerUps: Array<{ template_id: string; uniqueDecorationsCount: number; section: MathSection }>;
}

export interface GhostStatsInsight {
  recentYears: number[];
  recentYearsLabel: string;
  recentTestsCount: number;
  totalGhostTasks: number;
  avgGhostsPerTest: number;
  thresholdGapYears: number;
  examples: Array<{
    testId: string;
    testLabel: string;
    year: number;
    qNum: number;
    template_id: string;
    prevYear: number;
    gapYears: number;
  }>;
}

export interface YearEvolutionPoint {
  year: number;
  totalTasks: number;
  testsCount: number;
  formatLabel: string;
  algebraCount: number;
  algebraPct: number;
  geometryCount: number;
  geometryPct: number;
  sectionCounts: Record<MathSection, number>;
}

export interface NmtSlotSummary {
  qNum: number;
  formatGroup: 'choice' | 'matching' | 'short';
  formatLabel: string;
  isParameterSlot: boolean;
  totalAtPos: number;
  dominantSection: MathSection;
  sectionShares: Array<{ section: MathSection; count: number; pct: number }>;
  topTemplates: Array<{ template_id: string; section: MathSection; count: number; pct: number }>;
}

export interface TrendsAnalytics {
  minYear: number;
  maxYear: number;
  years: number[];
  totalTasks: number;
  totalTests: number;
  totalUniqueTemplates: number;
  modernNmtTestsCount: number;
  longestDormancy: DormancyInsight;
  maskingKing: MaskingInsight;
  ghostStats: GhostStatsInsight;
  sectionEvolution: YearEvolutionPoint[];
  nmtMatrix: NmtSlotSummary[];
}

export function computeTrendsAnalytics(tasks: TaskRecord[]): TrendsAnalytics {
  const tests = getUniqueTests(tasks);
  const yearsSet = new Set(tests.map((t) => t.year).filter((y) => y > 0));
  const years = Array.from(yearsSet).sort((a, b) => a - b);
  const minYear = years[0] || 0;
  const maxYear = years[years.length - 1] || 0;

  // Group tasks by template_id
  const byTpl = new Map<string, TaskRecord[]>();
  for (const t of tasks) {
    const arr = byTpl.get(t.template_id);
    if (arr) arr.push(t);
    else byTpl.set(t.template_id, [t]);
  }

  // 1. Longest dormancy (adjacent appearance year gap)
  interface GapCandidate {
    template_id: string;
    section: MathSection;
    gapYears: number;
    fromYear: number;
    toYear: number;
    toTestLabel: string;
    toQNum: number;
    totalAppearances: number;
  }
  const gapCandidates: GapCandidate[] = [];
  for (const [template_id, list] of byTpl.entries()) {
    const sorted = [...list].sort((a, b) => parseTestYear(a.testId) - parseTestYear(b.testId));
    const distinctYears = Array.from(new Set(sorted.map((x) => parseTestYear(x.testId)))).sort((a, b) => a - b);
    if (distinctYears.length < 2) continue;
    let bestGap = 0;
    let bestFrom = 0;
    let bestTo = 0;
    for (let i = 1; i < distinctYears.length; i++) {
      const gap = distinctYears[i] - distinctYears[i - 1];
      if (gap > bestGap) {
        bestGap = gap;
        bestFrom = distinctYears[i - 1];
        bestTo = distinctYears[i];
      }
    }
    if (bestGap > 0) {
      const comebackTask = sorted.find((x) => parseTestYear(x.testId) === bestTo) || sorted[sorted.length - 1];
      gapCandidates.push({
        template_id,
        section: sorted[0].section,
        gapYears: bestGap,
        fromYear: bestFrom,
        toYear: bestTo,
        toTestLabel: comebackTask.testLabel,
        toQNum: comebackTask.qNum,
        totalAppearances: list.length,
      });
    }
  }
  gapCandidates.sort(
    (a, b) =>
      b.gapYears - a.gapYears ||
      b.toYear - a.toYear ||
      b.totalAppearances - a.totalAppearances ||
      a.template_id.localeCompare(b.template_id)
  );
  const topDormant = gapCandidates[0] || {
    template_id: '—',
    section: 'Числа і вирази' as MathSection,
    gapYears: 0,
    fromYear: minYear,
    toYear: maxYear,
    toTestLabel: '—',
    toQNum: 1,
    totalAppearances: 0,
  };

  // 2. Masking King (most unique story decorations)
  interface MaskCandidate {
    template_id: string;
    section: MathSection;
    uniqueDecorationsCount: number;
    decorations: string[];
    totalAppearances: number;
  }
  const maskCandidates: MaskCandidate[] = [];
  for (const [template_id, list] of byTpl.entries()) {
    const decs = new Set<string>();
    for (const t of list) {
      const d = t.decoration.trim();
      if (d && !/^гола формула/i.test(d)) {
        decs.add(d);
      }
    }
    maskCandidates.push({
      template_id,
      section: list[0].section,
      uniqueDecorationsCount: decs.size,
      decorations: Array.from(decs),
      totalAppearances: list.length,
    });
  }
  maskCandidates.sort(
    (a, b) =>
      b.uniqueDecorationsCount - a.uniqueDecorationsCount ||
      b.totalAppearances - a.totalAppearances ||
      a.template_id.localeCompare(b.template_id)
  );
  const topMask = maskCandidates[0] || {
    template_id: '—',
    section: 'Числа і вирази' as MathSection,
    uniqueDecorationsCount: 0,
    decorations: [],
    totalAppearances: 0,
  };

  // 3. Archive Ghosts in latest 3 years (gap >= 5 years, i.e., absent > 4 years)
  const recentYears = years.slice(-3);
  const recentYearSet = new Set(recentYears);
  const recentTests = tests.filter((t) => recentYearSet.has(t.year));
  const thresholdGapYears = 5;
  const ghostExamples: GhostStatsInsight['examples'] = [];

  for (const [template_id, list] of byTpl.entries()) {
    const sortedYears = Array.from(new Set(list.map((t) => parseTestYear(t.testId)))).sort((a, b) => a - b);
    for (let i = 1; i < sortedYears.length; i++) {
      const y = sortedYears[i];
      const prevY = sortedYears[i - 1];
      if (recentYearSet.has(y) && y - prevY >= thresholdGapYears) {
        const tasksInYear = list.filter((t) => parseTestYear(t.testId) === y);
        for (const task of tasksInYear) {
          ghostExamples.push({
            testId: task.testId,
            testLabel: task.testLabel,
            year: y,
            qNum: task.qNum,
            template_id,
            prevYear: prevY,
            gapYears: y - prevY,
          });
        }
      }
    }
  }
  ghostExamples.sort((a, b) => b.gapYears - a.gapYears || b.year - a.year || a.qNum - b.qNum);

  const avgGhostsPerTest =
    recentTests.length > 0 ? Math.round((ghostExamples.length / recentTests.length) * 100) / 100 : 0;

  // 4. Section Evolution per year
  const sectionEvolution: YearEvolutionPoint[] = years.map((year) => {
    const yTasks = tasks.filter((t) => parseTestYear(t.testId) === year);
    const yTests = tests.filter((t) => t.year === year);
    const sectionCounts: Record<MathSection, number> = {
      'Числа і вирази': 0,
      'Рівняння і нерівності': 0,
      'Функції': 0,
      'Комбінаторика та ймовірність': 0,
      'Планіметрія': 0,
      'Стереометрія': 0,
      'Координати і вектори': 0,
    };
    let algebraCount = 0;
    let geometryCount = 0;
    for (const t of yTasks) {
      sectionCounts[t.section]++;
      if (ALGEBRA_SECTIONS.has(t.section)) algebraCount++;
      else geometryCount++;
    }
    const total = yTasks.length || 1;
    const avgCount = yTests.length ? Math.round(yTasks.length / yTests.length) : 0;
    return {
      year,
      totalTasks: yTasks.length,
      testsCount: yTests.length,
      formatLabel: year >= 2022 ? `НМТ ${avgCount}` : `ЗНО ${avgCount}`,
      algebraCount,
      algebraPct: Math.round((algebraCount / total) * 1000) / 10,
      geometryCount,
      geometryPct: Math.round((geometryCount / total) * 1000) / 10,
      sectionCounts,
    };
  });

  // 5. NMT Structure Matrix (positions 1..22 across 22-task NMT tests)
  const modern22TestIds = new Set(tests.filter((t) => t.taskCount === 22).map((t) => t.testId));
  const modernTasks = tasks.filter((t) => modern22TestIds.has(t.testId));
  const nmtMatrix: NmtSlotSummary[] = [];

  for (let q = 1; q <= 22; q++) {
    const slotTasks = modernTasks.filter((t) => t.qNum === q);
    const secMap = new Map<MathSection, number>();
    const tplMap = new Map<string, { count: number; section: MathSection }>();
    for (const t of slotTasks) {
      secMap.set(t.section, (secMap.get(t.section) || 0) + 1);
      const prev = tplMap.get(t.template_id);
      if (prev) prev.count++;
      else tplMap.set(t.template_id, { count: 1, section: t.section });
    }
    const totalAtPos = slotTasks.length;
    const sectionShares = Array.from(secMap.entries())
      .map(([section, count]) => ({
        section,
        count,
        pct: totalAtPos ? Math.round((count / totalAtPos) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const topTemplates = Array.from(tplMap.entries())
      .map(([template_id, info]) => ({
        template_id,
        section: info.section,
        count: info.count,
        pct: totalAtPos ? Math.round((info.count / totalAtPos) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || a.template_id.localeCompare(b.template_id))
      .slice(0, 4);

    const formatGroup: NmtSlotSummary['formatGroup'] = q <= 15 ? 'choice' : q <= 18 ? 'matching' : 'short';
    const formatLabel =
      q <= 15 ? 'Тест (1 з 5)' : q <= 18 ? 'Відповідність' : q === 22 ? 'Коротка · Параметр' : 'Коротка відповідь';

    nmtMatrix.push({
      qNum: q,
      formatGroup,
      formatLabel,
      isParameterSlot: q === 22,
      totalAtPos,
      dominantSection: sectionShares[0]?.section || 'Числа і вирази',
      sectionShares,
      topTemplates,
    });
  }

  return {
    minYear,
    maxYear,
    years,
    totalTasks: tasks.length,
    totalTests: tests.length,
    totalUniqueTemplates: byTpl.size,
    modernNmtTestsCount: modern22TestIds.size,
    longestDormancy: {
      ...topDormant,
      runnerUps: gapCandidates.slice(1, 4).map((c) => ({
        template_id: c.template_id,
        gapYears: c.gapYears,
        fromYear: c.fromYear,
        toYear: c.toYear,
      })),
    },
    maskingKing: {
      ...topMask,
      runnerUps: maskCandidates.slice(1, 4).map((c) => ({
        template_id: c.template_id,
        uniqueDecorationsCount: c.uniqueDecorationsCount,
        section: c.section,
      })),
    },
    ghostStats: {
      recentYears,
      recentYearsLabel: recentYears.length > 0 ? `${recentYears[0]}–${recentYears[recentYears.length - 1]}` : '—',
      recentTestsCount: recentTests.length,
      totalGhostTasks: ghostExamples.length,
      avgGhostsPerTest,
      thresholdGapYears,
      examples: ghostExamples,
    },
    sectionEvolution,
    nmtMatrix,
  };
}

export interface ForecastCandidate {
  template_id: string;
  section: MathSection;
  score: number;
  confidencePct: number;
  rationale: string;
  decorations: string[];
  hasTrick: boolean;
  lastYear: number;
  exactPosHits: number;
  totalAppearances: number;
}

export interface ForecastSlotModel {
  qNum: number;
  formatLabel: string;
  formatGroup: 'choice' | 'matching' | 'short';
  targetSection: MathSection;
  top3: ForecastCandidate[];
  allCandidates: ForecastCandidate[];
}

export interface ForecastModel {
  targetYear: number;
  baseMaxYear: number;
  slots: ForecastSlotModel[];
  expectedSectionMix: Record<MathSection, number>;
}

export interface PredictedVariantSlot {
  qNum: number;
  formatLabel: string;
  formatGroup: 'choice' | 'matching' | 'short';
  selected: ForecastCandidate;
  selectedDecoration: string;
  top3: ForecastCandidate[];
}

export interface PredictedVariant {
  targetYear: number;
  slots: PredictedVariantSlot[];
  sectionMix: Record<MathSection, number>;
  comebackCount: number;
  coreCount: number;
}

function getSlotFormatGroup(qNum: number): 'choice' | 'matching' | 'short' {
  if (qNum <= 15) return 'choice';
  if (qNum <= 18) return 'matching';
  return 'short';
}

export function computeForecastModel(tasks: TaskRecord[]): ForecastModel {
  const tests = getUniqueTests(tasks);
  const years = Array.from(new Set(tests.map((t) => t.year).filter((y) => y > 0))).sort((a, b) => a - b);
  const maxYear = years[years.length - 1] || 2026;
  const targetYear = maxYear + 1;

  const modern22Ids = new Set(tests.filter((t) => t.taskCount === 22).map((t) => t.testId));
  const modernTasks = tasks.filter((t) => modern22Ids.has(t.testId));

  // Pre-compute template global stats
  const tplStats = new Map<
    string,
    {
      section: MathSection;
      years: number[];
      lastYear: number;
      maxYearCount: number;
      totalCount: number;
      decorations: string[];
      hasTrick: boolean;
      formatGroups: Set<'choice' | 'matching' | 'short'>;
      slotCounts: Map<number, number>;
    }
  >();

  for (const t of tasks) {
    const y = parseTestYear(t.testId);
    let st = tplStats.get(t.template_id);
    if (!st) {
      st = {
        section: t.section,
        years: [],
        lastYear: y,
        maxYearCount: 0,
        totalCount: 0,
        decorations: [],
        hasTrick: false,
        formatGroups: new Set(),
        slotCounts: new Map(),
      };
      tplStats.set(t.template_id, st);
    }
    if (!st.years.includes(y)) st.years.push(y);
    if (y > st.lastYear) st.lastYear = y;
    if (y === maxYear) st.maxYearCount++;
    st.totalCount++;
    const dec = t.decoration.trim();
    if (dec && !/^гола формула/i.test(dec) && !st.decorations.includes(dec)) {
      st.decorations.push(dec);
    }
    if (t.math_trick && t.math_trick !== 'без прихованого трюку') {
      st.hasTrick = true;
    }
    if (modern22Ids.has(t.testId)) {
      st.formatGroups.add(getSlotFormatGroup(t.qNum));
      st.slotCounts.set(t.qNum, (st.slotCounts.get(t.qNum) || 0) + 1);
    } else {
      // Map older ZNO positions approximately so archived ZNO templates can be comeback candidates
      if (t.qNum <= 20) st.formatGroups.add('choice');
      else if (t.qNum <= 24) st.formatGroups.add('matching');
      else st.formatGroups.add('short');
    }
  }

  const expectedSectionMix: Record<MathSection, number> = {
    'Числа і вирази': 0,
    'Рівняння і нерівності': 0,
    'Функції': 0,
    'Комбінаторика та ймовірність': 0,
    'Планіметрія': 0,
    'Стереометрія': 0,
    'Координати і вектори': 0,
  };

  const slots: ForecastSlotModel[] = [];

  for (let q = 1; q <= 22; q++) {
    const group = getSlotFormatGroup(q);
    const slotTasks = modernTasks.filter((t) => t.qNum === q);
    const secFreq = new Map<MathSection, number>();
    for (const t of slotTasks) {
      secFreq.set(t.section, (secFreq.get(t.section) || 0) + 1);
    }

    // Dominant section for slot q in 22-task NMT
    const dominantSection =
      Array.from(secFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Числа і вирази';
    expectedSectionMix[dominantSection]++;

    const allowedSections = new Set(secFreq.keys());
    if (allowedSections.size === 0) allowedSections.add(dominantSection);

    const candidates: ForecastCandidate[] = [];

    for (const [template_id, st] of tplStats.entries()) {
      const exactHits = st.slotCounts.get(q) || 0;
      const neighborHits =
        (st.slotCounts.get(q - 1) || 0) +
        (st.slotCounts.get(q + 1) || 0);

      // Must either appear in this slot/neighbor in modern NMT, OR belong to same format group & dominant section as a dormant archive candidate
      const sameGroupAndSection =
        st.formatGroups.has(group) && allowedSections.has(st.section);

      if (exactHits === 0 && neighborHits === 0 && !sameGroupAndSection) {
        continue;
      }

      // Special rule for qNum 22: parameter tasks belong in slot 22
      if (q === 22 && !/параметр/i.test(template_id)) continue;
      if (q !== 22 && /параметр/i.test(template_id) && exactHits === 0) continue;

      // Special rule for qNum 19..21: keep matching-specific templates out of short answer unless they occurred there
      if (q >= 19 && /^Відповідність/i.test(template_id) && exactHits === 0) continue;
      if (q <= 15 && /^Відповідність/i.test(template_id) && exactHits === 0) continue;
      if (group === 'matching' && !/^Відповідність|Двокрокова планіметрія/i.test(template_id) && exactHits === 0) continue;

      const distinctYears = st.years.length;
      const dormancyGap = maxYear - st.lastYear; // 0 if appeared in maxYear

      // Scoring components
      const posScore = exactHits * 5.0 + neighborHits * 1.4;
      const coreScore = Math.min(distinctYears, 7) * 1.25 + Math.min(st.totalCount, 12) * 0.45;
      const comebackBoost =
        dormancyGap >= 4
          ? 4.8 + Math.min(dormancyGap - 4, 4) * 0.5
          : dormancyGap >= 2
          ? 2.2
          : dormancyGap === 1
          ? 0.9
          : 0;

      // Recency penalty if appeared in latest year (softened for ultra-stable core slots)
      const isUltraCore = exactHits >= Math.max(3, Math.floor(modern22Ids.size * 0.45));
      const recencyPenalty =
        st.maxYearCount > 0 ? (isUltraCore ? 1.0 * st.maxYearCount : 3.2 * st.maxYearCount) : 0;

      // Section alignment bonus
      const secBonus = secFreq.get(st.section) ? (secFreq.get(st.section)! / Math.max(1, slotTasks.length)) * 3.0 : 0;

      const rawScore = Math.max(0.4, posScore + coreScore + comebackBoost + secBonus - recencyPenalty);

      // Build human-readable Ukrainian rationale
      let rationale = '';
      if (q === 22 && exactHits >= 2) {
        rationale = `Стабільний фаворит позиції №22 (параметр, ${exactHits} появ на НМТ)`;
      } else if (dormancyGap >= 4) {
        rationale = `Давно не траплявся (з ${st.lastYear} р.) — високий ризик архівного камбеку`;
      } else if (exactHits >= 3) {
        rationale = `Стабільний фаворит позиції №${q} (${exactHits} разів у форматі НМТ-22)`;
      } else if (st.maxYearCount > 0 && exactHits >= 1) {
        rationale = `Поточне ядро НМТ (був у ${maxYear} р., невелике зниження ваги за повтор)`;
      } else if (dormancyGap >= 2) {
        rationale = `Помірна пауза з ${st.lastYear} р. та висока сумісність із позицією №${q}`;
      } else {
        rationale = `Регулярний шаблон розділу «${st.section}» (${distinctYears} р. у базі)`;
      }

      candidates.push({
        template_id,
        section: st.section,
        score: Math.round(rawScore * 100) / 100,
        confidencePct: 0,
        rationale,
        decorations: st.decorations.length > 0 ? st.decorations.slice(0, 5) : ['гола формула'],
        hasTrick: st.hasTrick,
        lastYear: st.lastYear,
        exactPosHits: exactHits,
        totalAppearances: st.totalCount,
      });
    }

    candidates.sort(
      (a, b) =>
        b.score - a.score ||
        b.exactPosHits - a.exactPosHits ||
        a.template_id.localeCompare(b.template_id)
    );

    const poolTop = candidates.slice(0, 8);
    const scoreSum = poolTop.reduce((acc, c) => acc + c.score, 0) || 1;
    for (const c of poolTop) {
      c.confidencePct = Math.max(4, Math.min(89, Math.round((c.score / scoreSum) * 100)));
    }
    // Re-normalize top 3 confidencePct nicely so relative confidence is clear and honest
    const top3 = poolTop.slice(0, 3);
    const formatLabel =
      q <= 15
        ? 'Тест (1 з 5)'
        : q <= 18
        ? 'На відповідність'
        : q === 22
        ? 'Коротка відповідь · Параметр'
        : 'Коротка відповідь';

    slots.push({
      qNum: q,
      formatLabel,
      formatGroup: group,
      targetSection: dominantSection,
      top3,
      allCandidates: poolTop,
    });
  }

  return {
    targetYear,
    baseMaxYear: maxYear,
    slots,
    expectedSectionMix,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generatePredictedVariant(
  model: ForecastModel,
  seed?: number
): PredictedVariant {
  const rng = seed !== undefined ? mulberry32(seed) : Math.random;
  const usedTemplates = new Set<string>();
  const sectionMix: Record<MathSection, number> = {
    'Числа і вирази': 0,
    'Рівняння і нерівності': 0,
    'Функції': 0,
    'Комбінаторика та ймовірність': 0,
    'Планіметрія': 0,
    'Стереометрія': 0,
    'Координати і вектори': 0,
  };

  let comebackCount = 0;
  let coreCount = 0;

  const slots: PredictedVariantSlot[] = [];
  for (const slot of model.slots) {
    const unused = slot.allCandidates.filter((c) => !usedTemplates.has(c.template_id));
    const pool = unused.length > 0 ? unused : slot.allCandidates;
    if (pool.length === 0) continue;
    const weights = pool.map((c) => Math.pow(c.score, 1.4));
    const totalW = weights.reduce((acc, w) => acc + w, 0) || 1;

    let r = rng() * totalW;
    let picked = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        picked = pool[i];
        break;
      }
    }

    usedTemplates.add(picked.template_id);
    sectionMix[picked.section]++;

    if (model.baseMaxYear - picked.lastYear >= 4) comebackCount++;
    else if (picked.exactPosHits >= 2) coreCount++;

    const decPool = picked.decorations.length > 0 ? picked.decorations : ['гола формула'];
    const decIdx = Math.floor(rng() * decPool.length) % decPool.length;

    slots.push({
      qNum: slot.qNum,
      formatLabel: slot.formatLabel,
      formatGroup: slot.formatGroup,
      selected: picked,
      selectedDecoration: decPool[decIdx] || 'гола формула',
      top3: slot.top3,
    });
  }

  return {
    targetYear: model.targetYear,
    slots,
    sectionMix,
    comebackCount,
    coreCount,
  };
}
