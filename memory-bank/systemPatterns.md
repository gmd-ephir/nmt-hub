# System Patterns & Architectural Constraints

## 1. Архітектурне обмеження: Ізоморфізм предметних модулів (КРИТИЧНО)
Модулі математики (`/mathematics`) та фізики (`/physics`) є самостійними автономними додатками, створеними для роботи як окремо, так і у складі хабу:
- **Заборона**: Категорично заборонено змінювати внутрішні бізнес-інтерфейси, типи даних завдань, розрахунки аналітики, шаблони чи ламати їхню автономність.
- **Уніфікація UI Фізики 1:1 з Математикою**: Візуальні токени вирівняні через CSS-шар у `src/index.css` (`[aria-label="Модуль Фізики"]`) та `physics/src/index.css`, а структура інтерфейсу (порядок/назви вкладок у `src/App.tsx`, прибраний зайвий `<h1>`-заголовок у `embedded`-режимі `NmtPhysicsModule.tsx`, макети `TrainerView`, `OverviewView`, `ProgramAuditView`, `TemplatesView`, `TrackerView`, `TrendsView`) перебудована 1-в-1 під `mathematics/` — без змін бізнес-логіки та без редагування `mathematics/`.
- **Точки інтеграції**: Хаб взаємодіє з модулями виключно через публічні точки входу:
  - `NmtMathTrainer` із `mathematics/src/index.ts`
  - `NmtPhysicsModule` із `physics/src/index.ts`
- **Контракти сховища**: Обидва модулі використовують інтерфейс `NmtStorageAdapter`:
  ```ts
  export interface NmtStorageAdapter {
    getItem: (key: string) => string | null | Promise<string | null>;
    setItem: (key: string, value: string) => void | Promise<void>;
    removeItem?: (key: string) => void | Promise<void>;
  }
  ```
  Будь-яка інтеграція нових сховищ (включно з Telegram CloudStorage) реалізується через реалізацію цього адаптера на рівні хабу (`src/services/storageService.ts`).

## 2. Патерн «Стратегія» для персистентності (`storageService.ts`)
Хаб підтримує три взаємозамінні бекенди збереження через спільний `NmtStorageAdapter`:
1. **`'api'` (ApiSqliteStorageAdapter — основний у Telegram TMA)**:
   - Збереження у серверний SQLite (`server.ts`, `better-sqlite3`, WAL) через `/api/storage`.
   - Ізоляція рядків по `(user_id, namespace, key)`, де `user_id` береться з криптографічно валідованого `initData` (HMAC-SHA256), а `namespace ∈ {'math', 'physics', 'shared'}`.
   - In-memory `Map` кеш, дедуплікація ідентичних echo-записів, debounced batch flush (`POST /api/storage/batch`), одноразова ідемпотентна міграція старих даних із `CloudStorage`/`localStorage`.
   - При `401` або відсутності `initData` — автоматичний fallback на `'local'`.
2. **`'local'` (LocalStorageAdapter)**:
   - SSR/Node-безпечне збереження у `window.localStorage`.
   - Застосовується поза Telegram або як fallback.
3. **`'telegram'` (TelegramCloudStorageAdapter — legacy)**:
   - Збережено для сумісності та chunk-aware читання при міграції старих даних.

### Ліміти Telegram CloudStorage (ЖОРСТКЕ ОБМЕЖЕННЯ)
- **Максимум ключів**: 1024 ключі.
- **Максимум розміру на значення**: 4096 байт (символів).
- **Правило розбиття**: Заборонено зберігати весь стан хабу в один монолітний JSON. Прогрес шардується по ключах:
  - `nmt_math_state_v2` / `nmt_math_progress_v1`
  - `nmt_phy_progress_v1` / `nmt_phy_trainer_v1`
  - Зберігаються лише компактні масиви ID (`testId`, `templateId`), лічильники та результати спроб, без дублювання текстів умов чи описів.

## 3. Обслуговування статичних ресурсів (Multi-Subject Public)
- Предмети містять понад 1 300 зображень та архівні JSON-шарди.
- Щоб не копіювати гігабайти файлів у репозиторій, використовується плагін `nmt-hub-multi-public` у `vite.config.ts`.
- У режимі `dev`/`preview` ресурси транслюються на льоту з `mathematics/public` та `physics/public`.
- У режимі `build` артефакти автоматично копіюються у папку `dist/`.

## 4. Дизайн-система та інтерфейс
- **Колірна палітра**:
  - Основний фон: `#F6F7F9`
  - Контейнери й карточки: `#FFFFFF` з рамками `#E2E6EC`
  - Акцент: `#1D4ED8` (синій)
  - Текст: `#0F172A` (темно-синій/вугільний)
- **Єдина шапка**:
  - Верхній ярус: логотип, бренд хабу, перемикач предметів (Математика / Фізика) з бейджами статистики та перемикач сховища (Local / TMA Cloud).
  - Нижній ярус: уніфіковані вкладки розділів активного предмета (`3×2` на телефонах, горизонтальний ряд на десктопі).
  - Внутрішні заголовки модулів приховані в режимі `embedded={true}`, щоб уникнути дублювання.

## 5. UX-словник (Tone of Voice) і прихований Dev Mode
- **Термінологія для школярів**: внутрішні алгоритмічні назви приховані від учня; у UI використовуються виключно формулювання про економію часу та бали (`персональний маршрут найлегших балів`, `пошук прогалин, на яких найчастіше втрачаються бали`, `готові алгоритми та схеми для типових задач`, `реальний прогноз балу на сьогодні та динаміка прогресу`).
- **Ізоморфна інтеграція Dev Mode**:
  - Клієнтський доступ відкривається лише після 5 швидких кліків (≤ 2 с) по логотипу або мітці версії в шапці **та** точного збігу `Telegram.WebApp.initDataUnsafe.user.id` із `VITE_DEV_TELEGRAM_USER_ID`.
  - Серверні маршрути `/api/dev/state` і `/api/dev/bug-report` у `server.ts` додатково перевіряють HMAC-підписаний `req.userId === DEV_TELEGRAM_USER_ID`.
  - Предметні модулі (`NmtMathTrainer`, `NmtPhysicsModule`) отримують опціональний проп `devMode` без жодних змін у внутрішніх розрахунках, аналітиці чи контрактах `NmtStorageAdapter`.
