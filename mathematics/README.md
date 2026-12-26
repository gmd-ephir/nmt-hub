# NMT Math Lab — Інструкція з інтеграції в «НМТ Хаб»

Цей проєкт містить **усі 53 офіційні тести НМТ та ЗНО з математики (2007–2026, 1 627 завдань)** у повністю інтерактивному вигляді — із перевіреними відповідями, офіційними рисунками/графіками/розв’язаннями з PDF, аналітикою та **greedy-алгоритмом**, який першим підбирає оптимальний варіант для максимального покриття унікальних шаблонів.

Головне: **«НМТ Хаб» НЕ повинен парсити жодних PDF-файлів**. Усі готові JSON-файли з завданнями, відповідями, маніфестом та вже вирізаними PNG-зображеннями лежать у репозиторії.

---

## 1. Що є готового «з коробки»

| Шлях | Призначення |
|---|---|
| `public/data/nmt_manifest.json` | Головний індекс усіх 53 тестів (2007–2026): `testId`, `testLabel`, `year`, `maxScore`, кількість задач по типах, `recommendedFirstTestId` та повний `greedySequence`. |
| `public/data/archive/y2007.json` … `y2026.json` | Готові JSON-файли по роках, які можна напряму віддавати через `fetch()` або CDN. |
| `src/data/archive/y2007.json` … `y2026.json` | Ідентичні JSON-шарди для статичного/лінивого імпорту через Vite (`import.meta.glob`). |
| `public/diagrams/official/` | Оригінальні ілюстрації, графіки, діаграми та подвійні схеми (умова / розв’язання з домальовками) для всіх 53 тестів (2007–2026) — **виключно рисунки й додатки**, без текстових скріншотів умов. |
| `src/index.ts` | Публічний barrel-експорт компонента, типів, адаптерів пам’яті та хелперів. |
| `src/lib/hubExport.ts` | Хелпери для завантаження маніфесту, шардів, тесту за `testId`, резолву шляхів картинок (`resolveNmtAssetUrl`), greedy-рекомендації та підключення власної БД. |
| `scripts/verify_hub_assets.mjs` | Перевірка цілісності всіх 53 тестів, 1 627 відповідей, балансу `$`-формул LaTeX та кожної картинки на диску. |

### Формати завдань (`CompactTask.kind`)
- Усі **1 627 завдань** збережено у вигляді справжнього тексту з формулами KaTeX/LaTeX (`q`, `opts`, `matchRows`, `matchCols`, `method`, `step1`, `step2`, `step3`, `origExp`) — поля `condImg`/`expImg` зі скріншотами умов більше не використовуються.
- `choice` — вибір однієї відповіді (`А–Д` або `А–Г`), правильна літера в `ans`, графічні варіанти (якщо є) у `optImgs`.
- `match` — встановлення відповідності (`1–3` або `1–4` × `А–Д`), правильні пари в `matchAns`, графічні рядки/стовпці (якщо є) у `matchRowImgs` / `matchColImgs`.
- `numeric` — коротка числова відповідь, очікуване значення в `numAns` (при перевірці підтримуються кома, крапка, мінус `−` і прості дроби на кшталт `3/4`).
- `multi_numeric` — дві числові частини, очікувані значення в `multiAns`.
- `open` — завдання з розгорнутою відповіддю (2007–2009, 2016–2021): чернетка, показ текстового LaTeX-розв’язання (`step1–3` + `origExp` + `imgExps` за наявності креслення) та самооцінка до `openMaxScore` балів.

---

## 2. Вбудовування компонента без `localStorage`

`NmtMathTrainer` повністю підтримує абстрактне сховище (`NmtStorageAdapter`) **та** контрольований режим (`initialState` + `onStateChange`). Коли передано `storageAdapter`, `onStateChange` або `disableBrowserStorage={true}`, **компонент не торкається `window.localStorage`**.

### Варіант A — Через абстрактний `storageAdapter` (Firebase / REST API / IndexedDB / Zustand)

```tsx
import { NmtMathTrainer, createHubSyncAdapter } from './nmt-math-lab/src';

const hubAdapter = createHubSyncAdapter({
  load: (key) => myHubApi.getUserBlob(userId, key),
  save: (key, json) => myHubApi.saveUserBlob(userId, key, json),
  remove: (key) => myHubApi.deleteUserBlob(userId, key),
});

export function MathModulePage() {
  return (
    <NmtMathTrainer
      embedded
      storageAdapter={hubAdapter}
      storageKeyPrefix={`hub_${userId}_`}
      assetBaseUrl="/nmt-assets" // опційно, якщо public/ скопійовано в підпапку або CDN
    />
  );
}
```

### Варіант B — Через `initialState` + `onStateChange` (без жодних ключів)

```tsx
import { NmtMathTrainer, type NmtPersistedState } from './nmt-math-lab/src';

export function MathModulePage({ savedState, saveToDb }: {
  savedState: NmtPersistedState;
  saveToDb: (next: NmtPersistedState) => void;
}) {
  return (
    <NmtMathTrainer
      embedded
      disableBrowserStorage
      initialState={savedState}
      onStateChange={saveToDb}
      assetBaseUrl="https://cdn.my-hub.ua/nmt"
    />
  );
}
```

### Інтерфейс стану (`NmtPersistedState`)
```ts
interface NmtPersistedState {
  completedTestIds: string[];
  attempts: Record<string, TaskAttempt>;
  sessionHistory: Array<{
    id: string;
    mode: string;
    testId?: string;
    label: string;
    score: number;
    maxScore: number;
    nmtScore200?: number;
    totalTasks: number;
    at: number;
  }>;
}
```

За замовчуванням у вкладці **«Тренажер»** одразу відкривається **варіант НМТ/ЗНО, підібраний greedy-алгоритмом** (для нового користувача — `2007_main`, який покриває максимум нових шаблонів за перший прохід). Після завершення варіанта тренажер автоматично пропонує наступний крок за greedy-алгоритмом.

---

## 3. Як «НМТ Хаб» може підтягнути готові JSON і картинки (без PDF)

1. **Скопіюйте статичні ресурси** у `public/` вашого хабу (або на CDN / S3):
   - `public/data/` → `<hub>/public/data/` (`nmt_manifest.json` + `archive/y2007.json` … `y2026.json`)
   - `public/diagrams/official/` → `<hub>/public/diagrams/official/`
2. Якщо ресурси розміщені не в корені домену (наприклад, `/nmt` або `https://cdn.example.com/nmt`), передайте цей префікс в `assetBaseUrl` компонента або у хелпери `hubExport.ts`:

```ts
import {
  loadNmtManifest,
  loadNmtTestTasks,
  getRecommendedGreedyTest,
  resolveNmtAssetUrl,
} from './nmt-math-lab/src';

const BASE = 'https://cdn.my-hub.ua/nmt';

// 1. Завантажити індекс усіх 53 тестів і порядок greedy-алгоритму
const manifest = await loadNmtManifest(BASE);
console.log(manifest.recommendedFirstTestId); // "2007_main"

// 2. Завантажити конкретний варіант із уже готовими абсолютними URL діаграм
const tasks = await loadNmtTestTasks(manifest.recommendedFirstTestId, {
  assetBaseUrl: BASE,
});

// 3. Якщо потрібно обробити конкретний шлях малюнка вручну
const firstImg = tasks.find((t) => t.imgs?.length)?.imgs?.[0];
const imgUrl = firstImg ? resolveNmtAssetUrl(firstImg, BASE) : null;

// 4. Перерахувати наступний greedy-крок на основі completedTestIds користувача
const { recommended } = getRecommendedGreedyTest(tasks, ['2007_main']);
```

### Як правильно відображати завдання у власному UI хабу
- Умову `q`, варіанти `opts`, колонки `matchRows`/`matchCols`, кроки `method`/`step1`/`step2`/`step3` та `origExp` рендерьте через **KaTeX** (`$...$` / `$$...$$`).
- Картинки підключайте лише з офіційних полів діаграм:
  - `imgs` — малюнки/графіки/таблиці до умови;
  - `optImgs` — графічні варіанти відповіді (`А–Д` / `А–Г`);
  - `matchRowImgs` / `matchColImgs` — графічні рядки (`1–4`) або стовпці (`А–Д`) у задачах на відповідність;
  - `imgExps` — рисунки з побудовами/домальовками в розв’язанні (показуйте після перевірки, з перемикачем «Чистий / З домальовками» коли `hasDual === true`).
- **Важливо**: використовуйте лише точні шляхи з JSON (`/diagrams/official/...`). Нічого не домислюйте й не підмінюйте файли вручну.

---

## 4. Перевірка цілісності даних і картинок

Запустіть перед кожним релізом або після оновлення бази:

```bash
node scripts/verify_hub_assets.mjs
```

Очікуваний результат:
```
OK: 53 tests, 1627/1627 full interactive tasks, ... verified image references, greedy first test: 2007_main.
```

---

## 5. Повторна генерація з офіційних PDF (лише якщо додасте нові тести)

У звичайній роботі хабу цей крок **не потрібен**. Якщо з’явиться новий PDF-файл офіційного тесту у `public/assets/aistudio/`:

1. Виріжте офіційні PNG-картки умов та розв’язань (скрипт використовує Ghostscript і автоматично бере найбільший/повний файл PDF за наявності дублікатів):
   ```bash
   python3 scripts/extract_all_zno_cards.py --tests <testId>
   ```
2. Заповніть/оновіть перевірені числові й відкриті відповіді у `scripts/verified_zno_answers.json`.
3. Перезберіть JSON-шарди та `public/data/nmt_manifest.json`:
   ```bash
   npx tsx scripts/build_sharded_archive.ts
   ```
4. Перевірте цілісність та тести:
   ```bash
   node scripts/verify_hub_assets.mjs
   npx tsx --test src/analytics.test.ts src/lib/trainer.test.ts
   ```
