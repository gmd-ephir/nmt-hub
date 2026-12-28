/**
 * Ініціалізує Telegram WebApp SDK (якщо застосунок відкрито всередині Telegram).
 * Повертає `true`, коли `window.Telegram.WebApp` доступний.
 */
export function initTelegramWebApp(): boolean {
  if (typeof window === 'undefined') return false;
  const tg = (
    window as {
      Telegram?: {
        WebApp?: {
          ready?: () => void;
          expand?: () => void;
        };
      };
    }
  ).Telegram?.WebApp;

  if (!tg) return false;

  try {
    tg.ready?.();
    tg.expand?.();
    return true;
  } catch {
    return false;
  }
}
