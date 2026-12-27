/**
 * src/debug.ts — тиха відладка для НМТ Хаб.
 *
 * Збирає в собі:
 *  - лог статусу Telegram Mini-App (TMA),
 *  - лог стану сховища (localStorage / Telegram CloudStorage),
 *  - допоміжні функції для безпечного виведену в консоль,
 *  - експортований об'єкт `debug` для підключення у будь-який модуль.
 *
 * Усі виклики безпечні: якщо консоль відсутня або не в браузері — нічого не робить.
 */

import { storageService, type StorageMode } from './services/storageService';

/* ============================================================================
   1. Типи
   ============================================================================ */

export interface DebugTelegramStatus {
  available: boolean;
  initData?: string | null;
  platform?: string | null;
  version?: string | null;
  colorScheme?: string | null;
  themeParams?: Record<string, string> | null;
  expanded: boolean;
  ready: boolean;
  backButtonVisible: boolean;
  mainButtonVisible: boolean;
}

export interface DebugStorageStatus {
  mode: StorageMode;
  prefix: string;
  keyCount: number;
  telegramAvailable: boolean;
  cloudStorageAvailable: boolean;
}

export interface DebugAppStatus {
  subject: 'math' | 'physics';
  hash: string;
  userAgent: string;
  url: string;
  timestamp: string;
}

/* ============================================================================
   2. Допоміжні функції (хелпери)
   ============================================================================ */

const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

const safeLog = (level: 'log' | 'warn' | 'error' | 'info' | 'debug', ...args: unknown[]): void => {
  if (!isBrowser || typeof console === 'undefined') return;
  console[level](...args);
};

const safeGroup = (label: string, fn: () => void): void => {
  if (!isBrowser || typeof console === 'undefined') {
    fn();
    return;
  }
  console.groupCollapsed(`[debug] ${label}`);
  fn();
  console.groupEnd();
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const truncate = (str: string | null | undefined, max = 200): string => {
  if (str == null) return 'null';
  if (str.length <= max) return str;
  return str.slice(0, max) + `… (${str.length - max} more chars)`;
};

/* ============================================================================
   3. Telegram Mini-App статус
   ============================================================================ */

export function getTelegramStatus(): DebugTelegramStatus {
  const status: DebugTelegramStatus = {
    available: false,
    initData: null,
    platform: null,
    version: null,
    colorScheme: null,
    themeParams: null,
    expanded: false,
    ready: false,
    backButtonVisible: false,
    mainButtonVisible: false,
  };

  if (!isBrowser) return status;

  const tg = (window as any).Telegram?.WebApp;
  if (!tg) return status;

  status.available = true;
  status.initData = tg.initData ?? null;
  status.platform = tg.platform ?? null;
  status.version = tg.version ?? null;
  status.colorScheme = tg.colorScheme ?? null;
  status.themeParams = tg.themeParams ?? null;
  status.expanded = tg.isExpanded ?? false;
  status.ready = tg.isReady ?? false;
  status.backButtonVisible = tg.BackButton?.isVisible ?? false;
  status.mainButtonVisible = tg.MainButton?.isVisible ?? false;

  return status;
}

export function logTelegramStatus(): void {
  const status = getTelegramStatus();

  safeGroup('Telegram Mini-App статус', () => {
    safeLog('info', 'available:', status.available);
    safeLog('info', 'platform:', status.platform);
    safeLog('info', 'version:', status.version);
    safeLog('info', 'colorScheme:', status.colorScheme);
    safeLog('info', 'initData:', truncate(status.initData));
    safeLog('info', 'themeParams:', status.themeParams);
    safeLog('info', 'expanded:', status.expanded);
    safeLog('info', 'ready:', status.ready);
    safeLog('info', 'backButtonVisible:', status.backButtonVisible);
    safeLog('info', 'mainButtonVisible:', status.mainButtonVisible);

    if (!status.available) {
      safeLog('warn', 'Telegram WebApp SDK не знайдено — працюємо в звичайному браузері');
    }
  });
}

/* ============================================================================
   4. Статус сховища
   ============================================================================ */

export function getStorageStatus(): DebugStorageStatus {
  return {
    mode: storageService.getStorageMode(),
    prefix: 'nmt_hub_',
    keyCount: storageService.keyCount(),
    telegramAvailable: storageService.isTelegramAvailable(),
    cloudStorageAvailable: Boolean((window as any).Telegram?.WebApp?.CloudStorage),
  };
}

export function logStorageStatus(): void {
  const status = getStorageStatus();

  safeGroup('Сховище (StorageService)', () => {
    safeLog('info', 'mode:', status.mode);
    safeLog('info', 'prefix:', status.prefix);
    safeLog('info', 'keyCount:', status.keyCount);
    safeLog('info', 'telegramAvailable:', status.telegramAvailable);
    safeLog('info', 'cloudStorageAvailable:', status.cloudStorageAvailable);

    if (status.mode === 'telegram' && !status.telegramAvailable) {
      safeLog('warn', 'Режим telegram запитаний, але Telegram недоступний — fallback на local');
    }
  });
}

/* ============================================================================
   5. Загальний статус додатка
   ============================================================================ */

export function getAppStatus(subject: 'math' | 'physics'): DebugAppStatus {
  return {
    subject,
    hash: isBrowser ? window.location.hash : '',
    userAgent: isBrowser ? navigator.userAgent : 'ssr',
    url: isBrowser ? window.location.href : '',
    timestamp: new Date().toISOString(),
  };
}

export function logAppStatus(subject: 'math' | 'physics'): void {
  const status = getAppStatus(subject);

  safeGroup('Статус додатка', () => {
    safeLog('info', 'subject:', status.subject);
    safeLog('info', 'hash:', status.hash);
    safeLog('info', 'url:', status.url);
    safeLog('info', 'userAgent:', status.userAgent);
    safeLog('info', 'timestamp:', status.timestamp);
  });
}

/* ============================================================================
   6. Експортований об'єкт debug
   ============================================================================ */

export const debug = {
  logTelegramStatus,
  logStorageStatus,
  logAppStatus,
  getTelegramStatus,
  getStorageStatus,
  getAppStatus,
  safeLog,
  safeGroup,
  formatBytes,
  truncate,
};

/* ============================================================================
   7. Ініціалізація Telegram WebApp (викликати один раз у main.tsx)
   ============================================================================ */

export function initTelegramWebApp(): void {
  if (!isBrowser) return;

  const tg = (window as any).Telegram?.WebApp;
  if (!tg) {
    safeLog('warn', '[debug] Telegram WebApp SDK не знайдено — пропускаємо ініціалізацію TMA');
    return;
  }

  try {
    tg.ready();
    safeLog('info', '[debug] WebApp.ready() викликано');
  } catch (err) {
    safeLog('error', '[debug] WebApp.ready() помилка:', err);
  }

  try {
    tg.expand();
    safeLog('info', '[debug] WebApp.expand() викликано');
  } catch (err) {
    safeLog('error', '[debug] WebApp.expand() помилка:', err);
  }

  // Адаптація теми Telegram (з фолбеком на кольори хабу)
  try {
    const root = document.documentElement;
    const theme = tg.themeParams ?? {};
    const bgColor = theme.bg_color || '#F6F7F9';
    const textColor = theme.text_color || '#0F172A';
    root.style.setProperty('--tma-bg', bgColor);
    root.style.setProperty('--tma-text', textColor);
    safeLog('info', '[debug] TMA тема застосована:', { bgColor, textColor });
  } catch (err) {
    safeLog('error', '[debug] Помилка застосування теми TMA:', err);
  }

  logTelegramStatus();
  logStorageStatus();
}
