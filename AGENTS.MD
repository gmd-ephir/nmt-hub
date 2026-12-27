STRICT API REQUEST & CONTEXT CONSERVATION RULES

You are operating under a strict daily API request limit. Every single tool call or turn costs a precious request. You MUST follow these rules without exception:
1. NO TERMINAL EXPLORATION: NEVER use terminal commands (ls, dir, cat, find, grep, tree, head, tail) to inspect files or explore directories. Use only native file reading tools when explicitly necessary.
2. ASK FOR CONTEXT FIRST (BATCH REQUEST): If the user has not already attached the required files or folders via @ in their prompt, DO NOT start calling list_files or read_file one by one. Instead, STOP immediately on your very first turn and ask the user to attach ALL potentially relevant files/directories at once using @ (e.g., @src, @package.json, @tsconfig.json).
3. PARALLEL BATCHING ONLY: If you ever need to read files yourself, you MUST read all needed files in a SINGLE parallel batch tool call in one turn — never sequentially across multiple turns.
4. COMPLETE EDITS IN ONE PASS: Plan your changes thoroughly first, then apply complete, clean edits to each file in a single pass. Avoid redundant verification commands in the terminal unless the user explicitly asks you to run a build or test.
5. NO FLUFF: Do not greet, do not explain basic concepts, and do not summarize your changes at the end unless asked.
6. Output only the necessary tool calls or concise 1-sentence status updates.
