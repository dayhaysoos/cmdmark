const START_RE = /^\s*<!--\s*cmd:([A-Za-z0-9_.-]+)(?:\s+.*?)?\s*-->\s*$/;
const END_RE = /^\s*<!--\s*\/cmd\s*-->\s*$/;
const PARAM_RE = /^\s*<!--\s*param:([A-Za-z0-9_.-]+)\s+(.+?)\s*-->\s*$/;
const FENCE_RE = /^\s*```([A-Za-z0-9_-]*)?.*$/;
const FENCE_END_RE = /^\s*```\s*$/;
const PLACEHOLDER_RE = /{{\s*([A-Za-z0-9_.-]+)\s*}}/g;
const CUSTOM_OPTION = "<custom>";
const SHELL_LANGS = new Set(["", "sh", "bash", "shell", "zsh"]);

export function parseCommands(markdown, source = "COMMANDS.md") {
  const lines = markdown.split(/\r?\n/);
  const commands = [];
  const diagnostics = [];
  const seen = new Set();

  for (let index = 0; index < lines.length; index += 1) {
    const start = lines[index].match(START_RE);
    if (!start) continue;

    const id = start[1];
    const startLine = index + 1;
    const bodyLines = [];
    let endLine = null;

    index += 1;
    for (; index < lines.length; index += 1) {
      if (END_RE.test(lines[index])) {
        endLine = index + 1;
        break;
      }
      bodyLines.push(lines[index]);
    }

    if (endLine === null) {
      diagnostics.push({
        level: "error",
        message: `${source}:${startLine} command "${id}" is missing <!-- /cmd -->`,
      });
      break;
    }

    if (seen.has(id)) {
      diagnostics.push({
        level: "error",
        message: `${source}:${startLine} duplicate command id "${id}"`,
      });
      continue;
    }
    seen.add(id);

    const shellFence = extractShellCommand(bodyLines);
    if (!shellFence) {
      diagnostics.push({
        level: "error",
        message: `${source}:${startLine} command "${id}" has no shell code fence`,
      });
      continue;
    }

    const { command, language } = shellFence;
    const placeholders = findPlaceholders(command);

    commands.push({
      id,
      command,
      language,
      placeholders,
      params: extractParams(bodyLines, placeholders),
      startLine,
      endLine,
    });
  }

  return { commands, diagnostics };
}

function extractParams(lines, placeholders) {
  const placeholderSet = new Set(placeholders);
  const params = {};

  for (const line of lines) {
    const match = line.match(PARAM_RE);
    if (!match) continue;

    const name = match[1];
    if (!placeholderSet.has(name)) continue;

    const values = match[2]
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean);

    params[name] = {
      options: values.filter((value) => value !== CUSTOM_OPTION),
      allowCustom: values.includes(CUSTOM_OPTION),
    };
  }

  return params;
}

export function findPlaceholders(command) {
  const names = [];
  const seen = new Set();

  for (const match of command.matchAll(PLACEHOLDER_RE)) {
    const name = match[1];
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }

  return names;
}

export function renderCommand(command, values) {
  return command.replace(PLACEHOLDER_RE, (_, name) => {
    if (!Object.hasOwn(values, name)) return `{{${name}}}`;
    return values[name];
  });
}

function extractShellCommand(lines) {
  for (let index = 0; index < lines.length; index += 1) {
    const fence = lines[index].match(FENCE_RE);
    if (!fence) continue;

    const lang = (fence[1] ?? "").toLowerCase();
    if (!SHELL_LANGS.has(lang)) continue;
    const language = lang || "sh";

    const commandLines = [];
    index += 1;
    for (; index < lines.length; index += 1) {
      if (FENCE_END_RE.test(lines[index])) {
        return {
          command: commandLines.join("\n").trim(),
          language,
        };
      }
      commandLines.push(lines[index]);
    }

    return null;
  }

  return null;
}
