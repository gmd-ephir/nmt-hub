# Progress

## ✅ Done

- **Project brief** (`memory-bank/projectbrief.md`) — meta: NMT Hub platform for NMT/ZNO prep via TypeScript + Telegram Mini App. Two modules: mathematics (53 sessions, 1627 tasks) and physics (45 tests, 1447 tasks + 1316 diagrams).
- **System patterns** (`memory-bank/systemPatterns.md`) — architectural constraints: isomorphic modules of physics/math with integration via `NmtStorageAdapter`. Strategy pattern for `localStorage` ↔ `Telegram CloudStorage`. 4KB limit per key. 1024-key total limit.
- **Active context** (`memory-bank/activeContext.md`) — current focus, completed steps, open tasks.
- **Unified design system** — Tailwind CSS v4, Palette `#F6F7F9`, `#1D4ED8`, `#E2E6EC`, `#0F172A`, fonts (Plus Jakarta Sans, Manrope, Inter, JetBrains Mono).
- **UI header** — subject switcher (`math`/`physics`), tab navigator per subject, progress cards.
- **Hash‑based subject routing** (`#math` / `#physics`) persisted via `localStorage`.
- **Multi‑subject public plugin** (`vite.config.ts`) — `nmt-hub-multi-public` loads `mathematics/public` & `physics/public` on‑demand.
- **Memory Bank skeleton** — `projectbrief.md`, `systemPatterns.md`, `activeContext.md` created.
- **SQLite + HTTP API storage layer** — `server.ts` (`better-sqlite3`, HMAC-SHA256 `initData` auth, `user_id` + `namespace` isolation), ізоморфний `ApiSqliteStorageAdapter` з кешем, дедуплікацією записів і міграцією з `CloudStorage`/`localStorage`; `src/App.tsx` переведено на `storageService`; додано `src/services/storageService.test.ts`.
- **Physics UI unified 1:1 with Mathematics (styles + layout)** — CSS-токени в `src/index.css` + `physics/src/index.css`, порядок і назви вкладок у `src/App.tsx` (`Тренажер`, `Шаблони`, `Трекер`, `Аудит`, `Тренди`, `Огляд`, дефолт `trainer`), приховано дубльований `<h1>`-блок у `NmtPhysicsModule.tsx` при `embedded={true}` та перебудовано макети `TrainerView`, `OverviewView`, `ProgramAuditView`, `TemplatesView`, `TrackerView`, `TrendsView` 1-в-1 під `mathematics/` без змін логіки й без редагування `mathematics/`.
- **Teen-friendly UX Copy & Glossary (2026-12-28)** — оновлено заголовки, вкладки та описи в хабі, математиці та фізиці під живу українську мову без штучного сленгу (маршрут найлегших балів, пошук прогалин, готові схеми задач, реальний прогноз балу).
- **Hidden Dev Mode / God Mode (2026-12-28)** — реалізовано 5-кліковий тригер із перевіркою Telegram `user_id`, панель скидання/міграції `localStorage` ↔ `SQLite`, симуляцію 3 профілів учня, підсвічування правильних відповідей і ID задач, кнопку «Позначити баг у задачі» (таблиця `bug_reports` у `server.ts`), перемикач ролей (`standard` / `pro`) і переглядач сирого JSON-стану.
- **Intermediate Per-Task Test Progress Persistence (2026-12-28)** — реалізовано миттєве збереження відповідей і статусу перевірки по кожному завданню тесту (`math_variant_progress_v1`, `physics_official_answers_v1`), автопропуск вирішених завдань зі збереженням балів при перезаході та очищення проміжного прогресу після завершення тесту чи натискання «Пройти тест заново».
- **Gen-Z Intro Tab & Progress-Based Auto-Redirect (2026-12-28)** — додано вкладку «Старт» (`IntroView.tsx`), утиліту визначення активності `introGate.ts` (+ unit-тести `introGate.test.ts`) та умовний редірект на предмет при повторному вході в `src/App.tsx`.
- **Open-Ended ZNO Question Notice (2026-12-28)** — у картках завдань з відкритою відповіддю з математики (`TrainerView.tsx`, `kind === 'open'`) та фізики (`OfficialTaskCard.tsx`, `kind === 'info'`) додано червоне вікно-попередження про те, що запитання є відкритим, не оцінюється в поточному форматі НМТ і його можна пропустити.

## 🔄 In Progress
TODO

## ⏳ Next Steps

- Запустити `npm run lint`, `npm run build` і тести адаптера після застосування патчів у репозиторії.
- Write unit tests for `storageService` (`npm run lint` + `tsc --noEmit` compatibility).
- Run `npm run build` to verify no type errors.
- Add Telegram `BackButton` handler.
- Implement UI storage‑mode switcher in the header.
- Add stored‑key count monitoring with warning when approaching 1024 limit.

## ⏳ Pending / Future

- Progressive enhancement: persistent cloud sync for multi‑session users.
- Add analytics telemetry for storage mode usage.
- Support export/import of progress JSON for backup.