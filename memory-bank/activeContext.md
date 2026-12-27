# Active Context

## 1. Поточний фокус
Ініціалізовано систему Memory Bank у корені проєкту «НМТ Хаб» для збереження контексту між різними ШІ-моделями та сесіями; паралельно продовжується адаптація додатку під Telegram Mini App (TMA) та інтеграція Telegram CloudStorage як окремого режиму збереження прогресу за патерном «Стратегія», без порушення ізоморфізму предметних модулів.

## 2. Нещодавно завершені кроки
- Ініціалізовано кореневий проєкт хабу з єдиною збіркою на базі Vite 8 + React 19 + Tailwind CSS v4.
- Об'єднано додатки `mathematics` та `physics` у єдиний інтерфейс з перемиканням вкладок предметів (`#math` / `#physics`).
- Уніфіковано дизайн-систему обох модулів (шрифти, KaTeX, колірні схеми `#1D4ED8`, `#F6F7F9`, `#E2E6EC`, `#0F172A`).
- Видалено дубльовані верхні хедери всередині модулів у режимі `embedded={true}`, винесено навігацію розділів у єдину шапку хабу.
- Створено систему Memory Bank: `memory-bank/projectbrief.md`, `memory-bank/systemPatterns.md`, `memory-bank/activeContext.md`, **`memory-bank/progress.md`**.
- Створено `.clinerules` з обов'язковими правилами для кожної моделі: на початку кожної нової сесії читати всі файли `memory-bank/`, після задачі оновлювати `activeContext.md` та `progress.md`, ніколи не порушувати `systemPatterns.md`.
- Додано скрипт Telegram WebApp SDK у `index.html` (https://telegram.org/js/telegram-web-app.js).
- Створено сервіс `src/services/storageService.ts`: патерн «Стратегія» (`'local'` / `'telegram'`), Promise-обгортки для `Telegram.WebApp.CloudStorage`, ліміт ≤ 4096 байт на значення, методи `getStorageMode()`, `setStorageMode()`, `isTelegramAvailable()`, автоматичний fallback, логи в консоль.

## 3. Активні завдання та наступні кроки
1. **Ініціалізація TMA у `main.tsx`**:
   - Викликати `WebApp.ready()` та `WebApp.expand()` під час старту.
   - Підтримати змінні теми Telegram (з безпечним фолбеком на `#F6F7F9` та `#0F172A`).
2. **Підключення сервісу до `src/App.tsx`**:
   - Передавати адаптери з `storageService` (`createStorageAdapter(storageService.getStorageMode())`) замість `createBrowserStorageAdapter()` / `createLocalStorageAdapter()`.
   - Стежити за лімітом 1024 ключів у CloudStorage та шардувати прогрес по ключах (`nmt_math_state_v2`, `nmt_math_progress_v1`, `nmt_phy_progress_v1`, `nmt_phy_trainer_v1`).
3. **UI перемикача режимів сховища**:
   - Додати в хедер хабу перемикач «Локально» / «Telegram Cloud» з індикацією активного сховища та попередженням, якщо Telegram недоступний.
4. **Навігація (Telegram `BackButton`)**:
   - Підключити `WebApp.BackButton` для повернення з дочірніх розділів/тестів на головний екран хабу.
5. **Валідація**:
   - Перевірка типізації `npm run lint` (`tsc --noEmit`) та фінальна збірка `npm run build` (`vite build`).
   - Юніт-тести для `storageService` (режим `local`, fallback `telegram` → `local`).
