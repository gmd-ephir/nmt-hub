# Посібник розробника «НМТ Хаб»

Цей гайд допомагає новому розробнику швидко розібратися, як влаштований проєкт, **що можна безпечно змінювати**, **як підключити Telegram-бота** та **як змінити або повністю замінити базу даних**.

---

## 1. Архітектура

```text
┌─────────────────────────────────────────────────────────────┐
│  Клієнт (React 19 + Vite 8 + Tailwind v4)                   │
│  src/App.tsx                                                │
│    ├── <NmtMathTrainer   storageAdapter={storageService} /> │
│    └── <NmtPhysicsModule storage={storageService} />        │
│                         │                                   │
│                         ▼                                   │
│             src/services/storageService.ts                  │
│             (NmtStorageAdapter: Strategy)                   │
│         ┌───────────────┼───────────────┐                   │
│         ▼               ▼               ▼                   │
│       'api'          'local'        'telegram' (legacy)     │
│  (in-memory cache    (SSR-safe      (читання chunked-даних  │
│   + debounce batch)  localStorage)   для міграції)          │
└─────────┬───────────────────────────────────────────────────┘
          │ Authorization: tma <Telegram.WebApp.initData>
          ▼
┌─────────────────────────────────────────────────────────────┐
│  Бекенд (server.ts — Express 5)                             │
│    1. Перевірка HMAC-SHA256 підпису initData                │
│    2. Валідація namespace / key / розміру value             │
│    3. Параметризовані запити до SQLite (WAL)                │
│       Таблиця: storage_items (user_id, namespace, key, ...) │
└─────────────────────────────────────────────────────────────┘
```

### Головне правило — ізоморфізм модулів
`mathematics/` і `physics/` — це автономні додатки.
**Не редагуйте** їхні внутрішні типи, аналітику чи бізнес-логіку. Уся інтеграція відбувається через:
- публічні компоненти `NmtMathTrainer` (`mathematics/src/index.ts`) і `NmtPhysicsModule` (`physics/src/index.ts`);
- спільний інтерфейс `NmtStorageAdapter`:
  ```ts
  export interface NmtStorageAdapter {
    getItem: (key: string) => string | null | Promise<string | null>;
    setItem: (key: string, value: string) => void | Promise<void>;
    removeItem?: (key: string) => void | Promise<void>;
  }
  ```

---

## 2. Карта файлів: що можна і варто змінювати

| Задача | Файл(и) | Примітки |
|--------|---------|----------|
| Назва, кольори, шрифти, тема хабу | `src/App.tsx`, `src/index.css`, `index.html` | Палітра: `#F6F7F9`, `#1D4ED8`, `#E2E6EC`, `#0F172A`. Не прибирайте `@import "katex/dist/katex.min.css";`. |
| Порядок / назви вкладок предметів | `src/App.tsx` (`MATH_TABS`, `PHYSICS_TABS`) | `id` має відповідати типам `NmtTabId` та `NmtPhysicsTab`. |
| Кількість тестів у бейджі математики | `src/App.tsx` | Фізика бере `physStats.total` динамічно; математика зараз має захардкоджений `53`. |
| Ініціалізація Telegram SDK (`ready`, `expand`, `BackButton`) | `src/debug.ts`, `src/main.tsx`, `src/App.tsx` | `initTelegramWebApp()` уже реалізована в `src/debug.ts` — викликайте її у `src/main.tsx` перед рендером, якщо потрібне авторозгортання. |
| Режим сховища, debounce, міграція ключів | `src/services/storageService.ts` | `DEFAULT_DEBOUNCE_MS`, `LEGACY_KEYS`, `parseStorageKey`, `formatLogicalKey`. |
| Порт, БД, auth-перевірка, ліміти API | `server.ts`, `.env` | `MAX_VALUE_BYTES` (2 MB), `MAX_BATCH_ITEMS` (50), `INIT_DATA_EXPIRES_IN_SEC` (86400). |
| Статика модулів (`mathematics/public`, `physics/public`) | `vite.config.ts` | Плагін `nmt-hub-multi-public` роздає файли у dev/preview та копіює в `dist/` при `build`. |
| Програма/умови/розв'язання предметів | `mathematics/public/`, `physics/public/` | Використовуйте лише формати модулів; перевіряйте їхні власні `README.md` і тести. |

---

## 3. Як підключити Telegram-бота (крок за кроком)

1. **Створіть бота в `@BotFather`**
   - Надішліть `/newbot`, задайте назву та username (наприклад, `nmt_hub_bot`).
   - Скопіюйте отриманий **HTTP API Token**.

2. **Додайте токен на сервер**
   - У корені проєкту створіть `.env` на основі `.env.example`:
     ```env
     TELEGRAM_BOT_TOKEN=123456789:ABCdef...
     SQLITE_DB_PATH=./data/nmt-hub.db
     PORT=3000
     INIT_DATA_EXPIRES_IN_SEC=86400
     ```
   - **Ніколи** не комітьте `.env` і не передавайте токен у клієнтський код (жодних префіксів `VITE_`!).
   - У хостингу (Railway, Fly.io, Render, VPS) додайте `TELEGRAM_BOT_TOKEN` у Secrets/Environment Variables.

3. **Опублікуйте додаток по HTTPS**
   - Telegram Mini App працює **лише через HTTPS**.
   - Для локального тестування запустіть `npm run dev` (порт `3000`) і створіть тунель (наприклад, `cloudflared tunnel --url http://localhost:3000` або `ngrok http 3000`).
   - Для продакшену виконайте:
     ```bash
     npm run build
     npm run start
     ```
   - Переконайтесь, що `index.html` містить `<script src="https://telegram.org/js/telegram-web-app.js"></script>` (уже додано).

4. **Прив'яжіть URL Mini App у `@BotFather`**
   - Варіант А (кнопка меню біля поля вводу): `/setmenubutton` → оберіть бота → вкажіть HTTPS-URL і текст кнопки (напр. `Відкрити НМТ Хаб`).
   - Варіант Б (коротке посилання `t.me/<bot>/<app>`): `/newapp` → оберіть бота → задайте назву, опис, іконку, HTTPS-URL та `short_name`.

5. **Перевірте авторизацію**
   - Відкрийте Mini App усередині Telegram (у звичайному браузері `initData` порожній, тому спрацює `localStorage`).
   - У консолі браузера (WebView DevTools) має з'явитися:
     `[storageService] initialized mode=api apiAvailable=true ...`
   - Якщо сервер повертає `503` — не задано `TELEGRAM_BOT_TOKEN`.
   - Якщо `401` — невірний токен (токен має належати тому самому боту, який відкрив Mini App) або прострочений `initData`.

---

## 4. Як змінити або замінити базу даних

### Варіант А: Змінити розташування SQLite-файлу (без змін коду)
Задайте змінну `SQLITE_DB_PATH` у `.env` (наприклад, на примонтований volume у контейнері):
```env
SQLITE_DB_PATH=/var/data/nmt-hub.db
```
Батьківська директорія, таблиця `storage_items` та індекс створюються автоматично при старті `server.ts`. Для бекапу копіюйте файл БД (або використовуйте `sqlite3 nmt-hub.db ".backup backup.db"` через режим WAL).

### Варіант Б: Перейти на іншу серверну БД (PostgreSQL, Turso/libSQL, MySQL тощо)
Клієнтська частина (`src/services/storageService.ts`, `mathematics/`, `physics/`) **не знає**, яка БД стоїть за `/api/storage`. Щоб замінити SQLite:

1. **Збережіть контракт таблиці** (еквівалент поточної схеми SQLite):
   ```sql
   CREATE TABLE IF NOT EXISTS storage_items (
     user_id    TEXT    NOT NULL,
     namespace  TEXT    NOT NULL CHECK (namespace IN ('math', 'physics', 'shared')),
     key        TEXT    NOT NULL,
     value      TEXT    NOT NULL,
     updated_at BIGINT  NOT NULL,
     PRIMARY KEY (user_id, namespace, key)
   );
   CREATE INDEX IF NOT EXISTS idx_storage_user_ns ON storage_items (user_id, namespace);
   ```
   *(Для SQLite використовується `INTEGER` замість `BIGINT`, у PostgreSQL `BIGINT` потрібен для `Date.now()` у мілісекундах.)*

2. **У `server.ts` замініть лише шар запитів `db` / `stmts` / `batchWriteTx`**:
   - `getAll(userId)` → `SELECT namespace, key, value, updated_at AS "updatedAt" ...`
   - `getOne(userId, namespace, key)`
   - `upsert(userId, namespace, key, value, updatedAt)` → `ON CONFLICT (user_id, namespace, key) DO UPDATE ...` (у MySQL: `ON DUPLICATE KEY UPDATE`)
   - `insertIfMissing(...)` → `ON CONFLICT DO NOTHING` (для `onlyIfMissing: true` під час міграції)
   - `remove(userId, namespace, key)`
   - `batchWriteTx` → обгорніть пакетні записи в транзакцію обраної БД.
   - Зробіть обробники `api.get/put/delete/post` `async` (якщо новий драйвер асинхронний) і обов'язково збережіть **параметризовані запити** та перевірку `requireTelegramAuth`.

3. **Приклад заміни на Turso (`@libsql/client`)** або **PostgreSQL (`pg`)**:
   - Додайте `DATABASE_URL=` у `.env.example` (без секретів) і в `.env`.
   - Видаліть `better-sqlite3` лише після перевірки `npm run lint`, `npm run build` і тестів.

### Варіант В: Підключити повністю інший клієнтський бекенд (Firebase / Supabase / IndexedDB)
Не змінюйте модулі `mathematics/` і `physics/`. У `src/services/storageService.ts`:
1. Реалізуйте клас із методами `NmtStorageAdapter` (`getItem`, `setItem`, `removeItem`).
2. Додайте нове значення в `export type StorageMode`.
3. Підключіть його в `StorageService.adapter()` та `createStorageAdapter()`.

---

## 5. HTTP API та мапінг ключів

Усі `/api/storage*` маршрути вимагають заголовок:
```http
Authorization: tma <raw Telegram.WebApp.initData>
```

| Метод і шлях | Опис |
|--------------|------|
| `GET /api/storage` | Повертає `{ items: [{ namespace, key, value, updatedAt }] }` для поточного `user_id`. |
| `GET /api/storage/:namespace/:key` | Отримує один ключ або `404`. |
| `PUT /api/storage/:namespace/:key` | Створює/оновлює ключ (`{ value, updatedAt? }`). |
| `DELETE /api/storage/:namespace/:key` | Видаляє ключ поточного `user_id`. |
| `POST /api/storage/batch` | Атомарний upsert до 50 елементів (`{ items, onlyIfMissing? }`). |
| `GET /api/dev/state` | Сирий JSON-стан і баг-репорти розробника (лише для `DEV_TELEGRAM_USER_ID`). |
| `POST /api/dev/bug-report` | Збереження баг-репорту задачі у SQLite (`bug_reports`, лише для `DEV_TELEGRAM_USER_ID`). |

**Ізоляція ключів (`parseStorageKey` / `formatLogicalKey`):**

| Логічний ключ у коді | `namespace` | `key` у БД |
|----------------------|-------------|------------|
| `math_state_v2` | `math` | `state_v2` |
| `nmt_math_lab_progress_v1` | `math` | `legacy_progress_v1` |
| `physics_templates_progress_v1` | `physics` | `templates_progress_v1` |
| `physics_trainer_progress_v1` | `physics` | `trainer_progress_v1` |
| `physics_official_answers_v1` | `physics` | `official_answers_v1` |
| `active_subject_v1` | `shared` | `active_subject_v1` |
| `migrated_from_cloud_v1` | `shared` | `migrated_from_cloud_v1` |

*Валідація на сервері:* `namespace ∈ {'math', 'physics', 'shared'}`, `key` відповідає `/^[a-zA-Z0-9_.-]{1,96}$/`, `value` ≤ 2 MB (UTF-8), запит ≤ 4 MB.

---

## 6. Як додати третій предметний модуль

1. Розмістіть модуль у новій папці (напр., `history/`) із компонентом, що приймає `NmtStorageAdapter`.
2. Додайте його `public/` директорію в масив `publicDirs` у `vite.config.ts`.
3. Розширте `CHECK (namespace IN ('math', 'physics', 'shared', 'history'))` і `ALLOWED_NAMESPACES` у `server.ts` (для існуючої SQLite-БД знадобиться міграція таблиці).
4. Додайте правило префікса `history_` у `parseStorageKey` / `formatLogicalKey` і тип `StorageNamespace` у `src/services/storageService.ts`.
5. Додайте вкладку та компонент у `src/App.tsx` із `storageKeyPrefix="history_"`.
6. Оновіть `tsconfig.json` (`include`) та файли в `memory-bank/`.

---

## 7. Перевірка та часті проблеми

```bash
npm run lint                                         # Перевірка типів (вкл. server.ts)
npm run build                                        # Збірка в dist/
npx tsx --test src/services/storageService.test.ts   # Unit-тести сховища
```

- **Дані не зберігаються в БД під час локальної розробки у браузері** — очікувана поведінка: без Telegram `initData` адаптер працює в режимі `local` (`localStorage`). Тестуйте API через відкриття в Telegram або підписаний `initData` у `curl`.
- **`503 Server auth is not configured`** — не задано `TELEGRAM_BOT_TOKEN` у `.env` або змінних оточення сервера.
- **`401 Invalid Telegram initData`** — токен не відповідає боту, або `initData` старший за `INIT_DATA_EXPIRES_IN_SEC`.
- **`SQLITE_CANTOPEN`** — перевірте права запису на директорію `SQLITE_DB_PATH`.
- **`Express 5` помилка при додаванні нових маршрутів** — не використовуйте `app.get('*')`; для SPA fallback застосовується `app.use(...)` (див. кінець `server.ts`).
