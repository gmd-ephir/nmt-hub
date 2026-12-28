
This project uses a Memory Bank located in `memory-bank/`. These rules apply to any AI model (Claude, Cursor, etc.) working in this repository.

## Rules

### 1. New Task — Always read Memory Bank first

At the very start of each new session, read **all** files in the `memory-bank/` directory:

```
memory-bank/projectbrief.md
memory-bank/systemPatterns.md
memory-bank/activeContext.md
memory-bank/progress.md
```

If any file is missing, create it before proceeding.

### 2. After each task — Update Memory Bank

After finishing a task or before passing context to another model:

1. Update `memory-bank/activeContext.md`:
   - Reflect the current focus (what was done, what's next).
   - Note any new open tasks or blockers.

2. Update `memory-bank/progress.md`:
   - Mark completed items.
   - Add new pending items.
   - Keep the "Done", "In Progress", and "Next Steps" sections current.

### 3. Never violate system patterns

Respect all constraints documented in `memory-bank/systemPatterns.md`:

- **Isomorphism of modules** — Do not modify the internal interfaces, types, data calculations, or business logic of the `mathematics` (`/mathematics`) or `physics` (`/physics`) modules. Integration happens only through their public entry points (`NmtMathTrainer`, `NmtPhysicsModule`) and the `NmtStorageAdapter` contract.
- **Strategy pattern for storage** — Any persistence implementation must go through `src/services/storageService.ts` (`'api'` SQLite backend as default in Telegram TMA, `'local'` SSR-safe fallback, legacy `'telegram'` for chunk-aware migration). Do not bypass the adapter or store data directly in `localStorage` / `CloudStorage` / SQLite from UI code.
- **Auth & namespace isolation** — Every `/api/storage*` request validates `Telegram.WebApp.initData` (HMAC-SHA256) server-side in `server.ts`; rows are scoped by `(user_id, namespace, key)` where `namespace ∈ {'math', 'physics', 'shared'}`.
- **Legacy CloudStorage limits** — The 4 KB/value and 1024-key limits apply only to legacy `Telegram.WebApp.CloudStorage` reads/writes; SQLite API allows values up to 2 MB (UTF-8) per key.
- **Developer onboarding docs** — Keep `README.md` and `docs/DEVELOPER_GUIDE.md` in sync when changing env vars, DB schema, API routes, or npm scripts.

### 4. Typical workflow

1. **Read** all `memory-bank/` files.
2. **Work** on the task (code, UI, tests, etc.).
3. **Update** `activeContext.md` with current focus and next steps.
4. **Update** `progress.md` with completed / pending status.
5. **Commit** changes, ensuring `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass.

---

Example entry for a new task:

```
## Active Context (as of YYYY‑MM‑DD)

### Current focus
- Implement Telegram WebApp SDK init in main.tsx.
- Create src/services/storageService.ts with Strategy pattern.

### Next steps
- Add storage mode switcher to the header.
- Test CloudStorage fallback to localStorage.
```
STRICT API REQUEST & CONTEXT CONSERVATION RULES

You are operating under a strict daily API request limit. Every single tool call or turn costs a precious request. You MUST follow these rules without exception:
1. NO TERMINAL EXPLORATION: NEVER use terminal commands (ls, dir, cat, find, grep, tree, head, tail) to inspect files or explore directories. Use only native file reading tools when explicitly necessary.
2. ASK FOR CONTEXT FIRST (BATCH REQUEST): If the user has not already attached the required files or folders via @ in their prompt, DO NOT start calling list_files or read_file one by one. Instead, STOP immediately on your very first turn and ask the user to attach ALL potentially relevant files/directories at once using @ (e.g., @src, @package.json, @tsconfig.json).
3. PARALLEL BATCHING ONLY: If you ever need to read files yourself, you MUST read all needed files in a SINGLE parallel batch tool call in one turn — never sequentially across multiple turns.
4. COMPLETE EDITS IN ONE PASS: Plan your changes thoroughly first, then apply complete, clean edits to each file in a single pass. Avoid redundant verification commands in the terminal unless the user explicitly asks you to run a build or test.

- NO FLUFF: Do not greet, do not explain basic concepts, and do not summarize your changes at the end unless asked.
- Output only the necessary tool calls or concise 1-sentence status updates.
