---
name: cmdmark-command-authoring
description: Use when creating or editing cmdmark COMMANDS.md files, adding runnable Markdown command blocks, defining placeholder options, wiring .env examples, or turning LLM-generated shell/curl/sqlite workflows into commands consumable by the cmdmark CLI.
---

# cmdmark Command Authoring

Use this skill to create Markdown command blocks for `cmdmark`, a CLI that selects,
parameterizes, previews, optionally edits, and runs shell commands from Markdown.

## Command Shape

Write one command per block:

````md
<!-- cmd:github-issues -->
<!-- param:state open|closed|all -->
<!-- param:limit 5|10|25|50|<custom> -->
```sh
curl -sS "https://api.github.com/repos/{{owner}}/{{repo}}/issues?state={{state}}&per_page={{limit}}"
```
<!-- /cmd -->
````

Rules:
- Use `<!-- cmd:id -->` and `<!-- /cmd -->`.
- Keep IDs stable, lowercase, and shell-friendly: `github-issues`, `sqlite-get-user`.
- Put the runnable shell command in the first shell fence: `sh`, `bash`, `shell`, `zsh`, or unlabeled.
- Use `{{placeholder}}` for values the user should provide at runtime.
- Use `$ENV_VAR` for shell environment variables; do not wrap env vars in `{{ }}`.

## Placeholder Options

Use `param:` comments for known values:

```md
<!-- param:state open|closed|all -->
<!-- param:limit 5|10|25|50|<custom> -->
```

Behavior:
- Without `<custom>`, the prompt is locked to the listed options.
- With `<custom>`, the user can pick an option or type another value.
- CLI assignments like `state=draft` bypass prompts and are accepted as explicit user input.
- Only add `param:` comments for placeholders that appear in the command.

## Files And Env

Commands run with:

```sh
CMDMARK_FILE=/absolute/path/to/COMMANDS.md
CMDMARK_DIR=/absolute/path/to/the/command/file/directory
```

Use `$CMDMARK_DIR` for files beside the command file:

```sh
sqlite3 "$CMDMARK_DIR/demo.db" "SELECT * FROM users;"
```

If a `.env` file exists beside the loaded command file, `cmdmark` loads it for
executed commands. Shell environment values override `.env` values. Use committed
fake `.env` values only for demos; never invent or expose real secrets.

## Authoring Checklist

Before handing off a command file:
- Ensure every command has a unique ID.
- Ensure every command has a shell fence.
- Prefer working public or local examples over placeholder-only fake APIs.
- Add `param:` options for values users may not know, such as status, role, state, limit, or known IDs.
- Use `<custom>` only when arbitrary values are plausible.
- Keep commands copy-pasteable and readable after `cmdmark print`.
- Validate with `cmdmark --file <path> lint`.
- Smoke test representative commands with `cmdmark --file <path> print ...` and safe commands with `run --yes`.
