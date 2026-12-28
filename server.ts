import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import express, { type NextFunction, type Request, type Response } from 'express';
import { parse, validate } from '@telegram-apps/init-data-node';

type StorageNamespace = 'math' | 'physics' | 'shared';

const PORT = Number(process.env.PORT) || 3000;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
const DB_PATH = path.resolve(process.env.SQLITE_DB_PATH || './data/nmt-hub.db');
const INIT_DATA_EXPIRES_IN_SEC = Number(process.env.INIT_DATA_EXPIRES_IN_SEC) || 86_400;
const DEV_TELEGRAM_USER_ID = process.env.DEV_TELEGRAM_USER_ID?.trim() || '';

const ALLOWED_NAMESPACES = new Set<string>(['math', 'physics', 'shared']);
const KEY_RE = /^[a-zA-Z0-9_.-]{1,96}$/;
const MAX_VALUE_BYTES = 2 * 1024 * 1024;
const MAX_BATCH_ITEMS = 50;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

db.exec(`
  CREATE TABLE IF NOT EXISTS storage_items (
    user_id    TEXT    NOT NULL,
    namespace  TEXT    NOT NULL CHECK (namespace IN ('math', 'physics', 'shared')),
    key        TEXT    NOT NULL,
    value      TEXT    NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, namespace, key)
  );
  CREATE INDEX IF NOT EXISTS idx_storage_user_ns ON storage_items (user_id, namespace);
  CREATE TABLE IF NOT EXISTS bug_reports (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    TEXT    NOT NULL,
    subject    TEXT    NOT NULL CHECK (subject IN ('math', 'physics')),
    task_id    TEXT    NOT NULL,
    note       TEXT    NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_bug_reports_user ON bug_reports (user_id, created_at DESC);
`);

const stmts = {
  getAll: db.prepare(
    'SELECT namespace, key, value, updated_at AS updatedAt FROM storage_items WHERE user_id = ?'
  ),
  getOne: db.prepare(
    'SELECT namespace, key, value, updated_at AS updatedAt FROM storage_items WHERE user_id = ? AND namespace = ? AND key = ?'
  ),
  upsert: db.prepare(
    `INSERT INTO storage_items (user_id, namespace, key, value, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, namespace, key) DO UPDATE SET
       value = excluded.value,
       updated_at = excluded.updated_at`
  ),
  insertIfMissing: db.prepare(
    `INSERT OR IGNORE INTO storage_items (user_id, namespace, key, value, updated_at)
     VALUES (?, ?, ?, ?, ?)`
  ),
  remove: db.prepare(
    'DELETE FROM storage_items WHERE user_id = ? AND namespace = ? AND key = ?'
  ),
  insertBug: db.prepare(
    'INSERT INTO bug_reports (user_id, subject, task_id, note, created_at) VALUES (?, ?, ?, ?, ?)'
  ),
  getBugs: db.prepare(
    'SELECT id, subject, task_id AS taskId, note, created_at AS createdAt FROM bug_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
  ),
};

const batchWriteTx = db.transaction(
  (
    userId: string,
    items: Array<{ namespace: StorageNamespace; key: string; value: string; updatedAt: number }>,
    onlyIfMissing: boolean
  ) => {
    const stmt = onlyIfMissing ? stmts.insertIfMissing : stmts.upsert;
    let applied = 0;
    for (const item of items) {
      applied += stmt.run(userId, item.namespace, item.key, item.value, item.updatedAt).changes;
    }
    return applied;
  }
);

interface AuthedRequest extends Request {
  userId?: string;
}

function isValidNamespace(ns: unknown): ns is StorageNamespace {
  return typeof ns === 'string' && ALLOWED_NAMESPACES.has(ns);
}

function isValidKey(key: unknown): key is string {
  return typeof key === 'string' && KEY_RE.test(key);
}

function isValidValue(value: unknown): value is string {
  return typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= MAX_VALUE_BYTES;
}

function normalizeUpdatedAt(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : Date.now();
}

function requireTelegramAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!BOT_TOKEN) {
    res.status(503).json({ error: 'Server auth is not configured' });
    return;
  }
  const header = req.headers.authorization;
  if (!header || !header.startsWith('tma ')) {
    res.status(401).json({ error: 'Missing Telegram initData' });
    return;
  }
  const initDataRaw = header.slice(4).trim();
  if (!initDataRaw) {
    res.status(401).json({ error: 'Empty Telegram initData' });
    return;
  }
  try {
    validate(initDataRaw, BOT_TOKEN, { expiresIn: INIT_DATA_EXPIRES_IN_SEC });
    const parsed = parse(initDataRaw);
    const id = parsed.user?.id;
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      res.status(401).json({ error: 'Missing Telegram user id' });
      return;
    }
    req.userId = String(id);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid Telegram initData' });
  }
}

function requireDevUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!DEV_TELEGRAM_USER_ID || req.userId !== DEV_TELEGRAM_USER_ID) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  next();
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

const api = express.Router();
api.use(requireTelegramAuth);

api.get('/storage', (req: AuthedRequest, res: Response) => {
  const rows = stmts.getAll.all(req.userId!);
  res.json({ items: rows });
});

api.get('/storage/:namespace/:key', (req: AuthedRequest, res: Response) => {
  const { namespace, key } = req.params;
  if (!isValidNamespace(namespace) || !isValidKey(key)) {
    res.status(400).json({ error: 'Invalid namespace or key' });
    return;
  }
  const row = stmts.getOne.get(req.userId!, namespace, key);
  if (!row) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.json(row);
});

api.put('/storage/:namespace/:key', (req: AuthedRequest, res: Response) => {
  const { namespace, key } = req.params;
  if (!isValidNamespace(namespace) || !isValidKey(key)) {
    res.status(400).json({ error: 'Invalid namespace or key' });
    return;
  }
  const { value, updatedAt } = req.body ?? {};
  if (!isValidValue(value)) {
    res.status(400).json({ error: 'Invalid value or payload too large' });
    return;
  }
  const ts = normalizeUpdatedAt(updatedAt);
  stmts.upsert.run(req.userId!, namespace, key, value, ts);
  res.json({ ok: true, namespace, key, updatedAt: ts });
});

api.delete('/storage/:namespace/:key', (req: AuthedRequest, res: Response) => {
  const { namespace, key } = req.params;
  if (!isValidNamespace(namespace) || !isValidKey(key)) {
    res.status(400).json({ error: 'Invalid namespace or key' });
    return;
  }
  const info = stmts.remove.run(req.userId!, namespace, key);
  res.json({ ok: true, deleted: info.changes > 0 });
});

api.post('/storage/batch', (req: AuthedRequest, res: Response) => {
  const body = req.body ?? {};
  if (!Array.isArray(body.items) || body.items.length > MAX_BATCH_ITEMS) {
    res.status(400).json({ error: 'Invalid items batch' });
    return;
  }
  const normalized: Array<{
    namespace: StorageNamespace;
    key: string;
    value: string;
    updatedAt: number;
  }> = [];
  for (const raw of body.items) {
    if (!raw || !isValidNamespace(raw.namespace) || !isValidKey(raw.key) || !isValidValue(raw.value)) {
      res.status(400).json({ error: 'Invalid item in batch' });
      return;
    }
    normalized.push({
      namespace: raw.namespace,
      key: raw.key,
      value: raw.value,
      updatedAt: normalizeUpdatedAt(raw.updatedAt),
    });
  }
  const applied = batchWriteTx(req.userId!, normalized, Boolean(body.onlyIfMissing));
  res.json({ ok: true, applied });
});

api.get('/dev/state', requireDevUser, (req: AuthedRequest, res: Response) => {
  const items = stmts.getAll.all(req.userId!);
  const bugReports = stmts.getBugs.all(req.userId!);
  res.json({ userId: req.userId, items, bugReports });
});

api.post('/dev/bug-report', requireDevUser, (req: AuthedRequest, res: Response) => {
  const { subject, taskId, note } = req.body ?? {};
  if (
    (subject !== 'math' && subject !== 'physics') ||
    typeof taskId !== 'string' ||
    !taskId.trim() ||
    typeof note !== 'string' ||
    note.length > 2000
  ) {
    res.status(400).json({ error: 'Invalid bug report payload' });
    return;
  }
  const ts = Date.now();
  const info = stmts.insertBug.run(req.userId!, subject, taskId.trim().slice(0, 128), note.trim(), ts);
  res.json({ ok: true, id: info.lastInsertRowid, createdAt: ts });
});

app.use('/api', api);

async function start(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[nmt-hub] listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[nmt-hub] fatal startup error', err);
  db.close();
  process.exit(1);
});
