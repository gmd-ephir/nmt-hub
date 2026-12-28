# Active Context

## 1. Поточний фокус
Міграція шару збереження «НМТ Хаб» із Telegram CloudStorage на SQLite + HTTP API (`server.ts`) зі збереженням ізоморфізму модулів `mathematics` та `physics`.

## 2. Нещодавно завершені кроки
- Ініціалізовано кореневий проєкт хабу з єдиною збіркою на базі Vite 8 + React 19 + Tailwind CSS v4.
- Об'єднано додатки `mathematics` та `physics` у єдиний інтерфейс з перемиканням вкладок предметів (`#math` / `#physics`).
- Уніфіковано дизайн-систему обох модулів (шрифти, KaTeX, колірні схеми `#1D4ED8`, `#F6F7F9`, `#E2E6EC`).
- Видалено дубльовані верхні хедери всередині модулів у режимі `embedded={true}`, винесено навігацію розділів у єдину шапку хабу.
- Створено систему Memory Bank (`projectbrief.md`, `systemPatterns.md`).

## 3. Активні завдання та наступні кроки
1. **Підключення Telegram WebApp SDK**:
   - Додати скрипт `https://telegram.org/js/telegram-web-app.js` у `index.html`.
   - Викликати `WebApp.ready()` та `WebApp.expand()` під час старту.
   - Підтримати змінні теми Telegram (з безпечним фолбеком на `#F6F7F9` та `#0F172A`).
2. **Створення сервісу `src/services/storageService.ts`**:
   - Реалізувати патерн «Стратегія» з режимами `'local'` та `'telegram'`.
   - Забезпечити повну сумісність з `NmtStorageAdapter` для обох предметів без зміни їхніх інтерфейсів.
   - Реалізувати типізовані Promise-обгортки для `Telegram.WebApp.CloudStorage` з дотриманням ліміту <= 4096 байт на значення.
   - Додати методи `getStorageMode()`, `setStorageMode()`, `isTelegramAvailable()`.
   - Додати логи в консоль при ініціалізації та зміні режиму.
3. **UI перемикача режимів сховища**:
   - Додати в хедер хабу перемикач «Локально» / «Telegram Cloud» з індикацією активного сховища та попередженням, якщо Telegram недоступний.
4. **Навігація (Telegram `BackButton`)**:
   - Підключити `WebApp.BackButton` для повернення з дочірніх розділів/тестів на головний екран хабу.
5. **Валідація**:
   - Задати `TELEGRAM_BOT_TOKEN` у `.env` (не в репозиторії).
   - Запустити `npm run lint`, `npm run build` та `npx tsx --test src/services/storageService.test.ts`.
   - Перевірити одноразову міграцію з `CloudStorage` на реальному Telegram акаунті.
