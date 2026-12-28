# НМТ Хаб

Єдина веб-платформа та Telegram Mini App (TMA) для підготовки до НМТ та ЗНО з **математики** (`/mathematics`) та **фізики** (`/physics`).

> Для покрокового розбору архітектури, підключення Telegram-бота, заміни бази даних та кастомізації коду див. **[docs/DEVELOPER_GUIDE.md](./docs/DEVELOPER_GUIDE.md)**.

## Можливості
- **Математика** (`NmtMathTrainer`): 53 офіційні тести (2007–2026), 1 627 завдань, тренажер, greedy-план, трекер, аудит програми, тренди та прогноз.
- **Фізика** (`NmtPhysicsModule`): 45 офіційних тестів (2007–2026), 1 447 завдань із рисунками та схемами розбору, 99 шаблонів, трекер і аналітика.
- **Серверне сховище SQLite + HTTP API** (`server.ts`): прогрес прив'язаний до криптографічно перевіреного `user_id` із `Telegram.WebApp.initData` та ізольований по `namespace` (`math`, `physics`, `shared`).
- **Автономний fallback**: поза Telegram (або при `401`) автоматично використовується SSR-безпечний `localStorage`.
- **Одноразова міграція**: при першому відкритті в TMA старі дані з `CloudStorage`/`localStorage` переносяться в SQLite без втрат.

## Швидкий старт

```bash
npm install
cp .env.example .env
# Заповніть TELEGRAM_BOT_TOKEN (від @BotFather) у .env для роботи API в TMA
npm run dev
```

Відкрийте `http://localhost:3000`.

## Змінні оточення (`.env`)

| Змінна | За замовчуванням | Опис |
|--------|------------------|------|
| `TELEGRAM_BOT_TOKEN` | *(порожньо)* | Секретний токен бота від `@BotFather` для перевірки підпису `initData` (HMAC-SHA256). |
| `SQLITE_DB_PATH` | `./data/nmt-hub.db` | Шлях до файлу SQLite (батьківська папка створюється автоматично). |
| `PORT` | `3000` | Порт HTTP-сервера Express. |
| `INIT_DATA_EXPIRES_IN_SEC` | `86400` | Максимальний «вік» підписаного `initData` у секундах. |
| `DEV_TELEGRAM_USER_ID` | *(порожньо)* | Telegram `user_id` розробника для доступу до `/api/dev/*`. |
| `VITE_DEV_TELEGRAM_USER_ID` | *(порожньо)* | Telegram `user_id` розробника для розблокування прихованої Dev-панелі в UI. |

## Команди

| Команда | Призначення |
|---------|-------------|
| `npm run dev` | Express + Vite middleware на порту `PORT` (`tsx server.ts`). |
| `npm run build` | Production-збірка клієнта у `dist/` (із копіюванням ресурсів предметів). |
| `npm run start` | Запуск production-сервера (`NODE_ENV=production tsx server.ts`). |
| `npm run lint` | Перевірка типів TypeScript (`tsc --noEmit`, включно з `server.ts`). |
| `npx tsx --test src/services/storageService.test.ts` | Unit-тести адаптера сховища, ізоляції `namespace` і міграції. |

## Структура проєкту

```text
.
├── server.ts                       # Express 5 + SQLite (better-sqlite3) + HMAC-SHA256 auth
├── src/
│   ├── App.tsx                     # Оболонка хабу, перемикач предметів і вкладок
│   ├── main.tsx                    # Точка входу React
│   ├── debug.ts                    # Допоміжна ініціалізація Telegram.WebApp
│   ├── index.css                   # Tailwind v4, тема, KaTeX-стилі
│   └── services/
│       ├── storageService.ts       # Ізоморфний адаптер (api / local / legacy telegram)
│       └── storageService.test.ts  # Unit-тести сховища
├── mathematics/                    # Автономний модуль Математики (не чіпати внутрішню логіку!)
├── physics/                        # Автономний модуль Фізики (не чіпати внутрішню логіку!)
├── memory-bank/                    # Короткий контекст і архітектурні обмеження для AI/команди
├── docs/DEVELOPER_GUIDE.md         # Детальний гайд: бот, БД, API, кастомізація
├── vite.config.ts                  # Плагін nmt-hub-multi-public (ресурси обох предметів)
└── .env.example                    # Шаблон змінних оточення (без секретів)
```
## Документація модулів
- [`docs/DEVELOPER_GUIDE.md`](./docs/DEVELOPER_GUIDE.md) — повний довідник розробника.
- [`mathematics/README.md`](./mathematics/README.md) — контракт і інтеграція `NmtMathTrainer`.
- [`physics/README.md`](./physics/README.md) — контракт і інтеграція `NmtPhysicsModule`.
- [`AGENTS.MD`](./AGENTS.MD) — правила роботи з репозиторієм і `memory-bank/`.
