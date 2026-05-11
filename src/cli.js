import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import path from "node:path";
import readline from "node:readline";
import { confirm, input, search } from "@inquirer/prompts";
import { parseCommands, renderCommand } from "./parser.js";

const DEFAULT_FILE = "COMMANDS.md";
const VERSION = "0.1.0";
const CUSTOM_PARAM_VALUE = Symbol("custom param value");
const DEFAULT_COMMANDS_TEMPLATE = `# Commands

Add project commands here. Run \`cmdmark list\` to see them, \`cmdmark print <id>\`
to render one, and \`cmdmark run <id>\` to preview and execute one.

<!-- cmd:hello -->
<!-- param:name world|team|<custom> -->
\`\`\`
echo "Hello, {{name}}!"
\`\`\`
<!-- /cmd -->

<!-- cmd:show-directory -->
\`\`\`
pwd
ls -la
\`\`\`
<!-- /cmd -->
`;
const { highlight, supportsLanguage } = createRequire(import.meta.url)("cli-highlight");
const PREVIEW_THEME = {
  built_in: color(36),
  comment: color(90),
  keyword: color(35),
  literal: color(33),
  meta: color(90),
  number: color(33),
  params: color(36),
  string: color(32),
  subst: color(36),
  symbol: color(36),
  title: color(36),
  variable: color(36),
};

export async function main(args) {
  const explicitFile = readFileFlag(args);
  const file = explicitFile ?? DEFAULT_FILE;
  const skipPreview = readBooleanFlag(args, ["--yes", "-y"]);
  if (args.includes("help") || args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }
  if (args.includes("version") || args.includes("--version") || args.includes("-v")) {
    console.log(VERSION);
    return;
  }

  const commandName = args.find((arg) => !arg.startsWith("-")) ?? "pick";
  const rest = args.slice(args.indexOf(commandName) + 1);

  if (commandName === "init") {
    await createDefaultCommandFile(file);
    return;
  }

  const { commands, diagnostics, context } = await loadCommands(file, {
    offerInit: explicitFile === null && file === DEFAULT_FILE,
  });

  if (commandName === "lint") {
    printDiagnostics(diagnostics);
    if (diagnostics.some((item) => item.level === "error")) process.exitCode = 1;
    return;
  }

  if (diagnostics.some((item) => item.level === "error")) {
    printDiagnostics(diagnostics);
    process.exitCode = 1;
    return;
  }

  if (commandName === "list") {
    for (const command of commands) console.log(command.id);
    return;
  }

  if (commandName === "print") {
    const command = getCommand(commands, rest[0]);
    const values = readValueAssignments(rest.slice(1), command);
    console.log(await prepareCommand(command, values));
    return;
  }

  if (commandName === "run") {
    const command = getCommand(commands, rest[0]);
    const values = readValueAssignments(rest.slice(1), command);
    const renderedCommand = await prepareCommand(command, values);
    if (skipPreview) await runCommand(renderedCommand, context);
    else await previewAndMaybeRun(renderedCommand, context, command.language);
    return;
  }

  if (commandName === "pick") {
    const command = await pickCommand(commands);
    await previewAndMaybeRun(await prepareCommand(command), context, command.language);
    return;
  }

  throw new Error(`Unknown command: ${commandName}`);
}

async function loadCommands(file, options = {}) {
  let markdown;
  const context = await commandContext(file);
  try {
    markdown = await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      if (options.offerInit && (await offerDefaultCommandFile(context.file))) {
        markdown = await fs.readFile(file, "utf8");
      } else {
        throw missingCommandFileError(file, options.offerInit);
      }
    } else {
      throw error;
    }
  }

  return {
    ...parseCommands(markdown, file),
    context,
  };
}

async function offerDefaultCommandFile(file) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false;

  console.log(`No ${DEFAULT_FILE} found in ${path.dirname(file)}.`);
  const shouldCreate = await confirm({
    message: `Create a starter ${DEFAULT_FILE}?`,
    default: true,
  });

  if (!shouldCreate) return false;

  await createDefaultCommandFile(file);
  return true;
}

async function createDefaultCommandFile(file) {
  const commandFile = path.resolve(file);
  await fs.mkdir(path.dirname(commandFile), { recursive: true });

  try {
    await fs.writeFile(commandFile, DEFAULT_COMMANDS_TEMPLATE, {
      encoding: "utf8",
      flag: "wx",
    });
  } catch (error) {
    if (error.code === "EEXIST") {
      console.log(`${file} already exists.`);
      return;
    }
    throw error;
  }

  console.log(`Created ${file}.`);
}

function missingCommandFileError(file, canInit) {
  if (canInit) {
    return new Error(`No ${DEFAULT_FILE} found here. Run "cmdmark init" to create one.`);
  }

  return new Error(`Could not find ${file}. Create one or pass --file <path>.`);
}

async function commandContext(file) {
  const commandFile = path.resolve(file);
  const dir = path.dirname(commandFile);

  return {
    file: commandFile,
    dir,
    env: await readEnvFile(path.join(dir, ".env")),
  };
}

async function readEnvFile(file) {
  let contents;
  try {
    contents = await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }

  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;

    const name = trimmed.slice(0, separator).trim();
    const value = stripEnvQuotes(trimmed.slice(separator + 1).trim());
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue;

    values[name] = value;
  }

  return values;
}

function stripEnvQuotes(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

async function pickCommand(commands) {
  if (commands.length === 0) throw new Error("No commands found.");

  return search({
    message: "Search commands",
    pageSize: 10,
    source: async (term) => commandChoices(commands, term),
  });
}

function commandChoices(commands, term) {
  const query = (term ?? "").trim().toLowerCase();

  return commands
    .filter((command) => query === "" || command.id.toLowerCase().includes(query))
    .map((command) => ({
      name: command.id,
      value: command,
    }));
}

function getCommand(commands, id) {
  if (!id) throw new Error("Missing command id.");

  const command = commands.find((item) => item.id === id);
  if (!command) throw new Error(`Unknown command: ${id}`);

  return command;
}

async function prepareCommand(command, initialValues = {}) {
  const values = { ...initialValues };

  for (const name of command.placeholders) {
    if (Object.hasOwn(values, name)) continue;
    values[name] = await promptForPlaceholder(command, name);
  }

  return renderCommand(command.command, values);
}

async function promptForPlaceholder(command, name) {
  const param = command.params?.[name];
  if (!param || param.options.length === 0) {
    return input({ message: `${name}:`, required: true });
  }

  const choices = [
    ...param.options.map((option) => ({
      name: option,
      value: option,
    })),
  ];

  if (param.allowCustom) {
    choices.push({
      name: "<custom> type another value",
      value: CUSTOM_PARAM_VALUE,
    });
  }

  const selected = await search({
    message: param.allowCustom
      ? `Select ${name} (type to filter, choose <custom> to enter another value)`
      : `Select ${name} (type to filter)`,
    source: async (term) => filterChoices(choices, term),
  });

  if (selected === CUSTOM_PARAM_VALUE) {
    return input({ message: `${name}:`, required: true });
  }

  return selected;
}

function filterChoices(choices, term) {
  const query = (term ?? "").trim().toLowerCase();
  if (query === "") return choices;

  return choices.filter(
    (choice) => choice.value === CUSTOM_PARAM_VALUE || choice.name.toLowerCase().includes(query),
  );
}

function readValueAssignments(args, command) {
  const values = {};
  const placeholders = new Set(command.placeholders);

  for (const arg of args) {
    const separator = arg.indexOf("=");
    if (separator === -1) {
      throw new Error(`Expected placeholder assignment like name=value, got "${arg}".`);
    }

    const name = arg.slice(0, separator);
    const value = arg.slice(separator + 1);
    if (!placeholders.has(name)) {
      throw new Error(`Unknown placeholder "${name}" for command "${command.id}".`);
    }
    if (Object.hasOwn(values, name)) {
      throw new Error(`Duplicate placeholder value for "${name}".`);
    }

    values[name] = value;
  }

  return values;
}

async function runCommand(command, context) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, {
      env: {
        ...context.env,
        ...process.env,
        CMDMARK_FILE: context.file,
        CMDMARK_DIR: context.dir,
      },
      shell: process.env.SHELL ?? true,
      stdio: "inherit",
    });

    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (signal) reject(new Error(`Command exited with signal ${signal}`));
      else if (code === 0) resolve();
      else reject(new Error(`Command exited with code ${code}`));
    });
  });
}

async function previewAndMaybeRun(command, context, language) {
  let currentCommand = command;

  while (true) {
    console.log("\nPreview:\n");
    console.log(formatPreviewCommand(currentCommand, language));
    const action = await runActionPrompt();

    if (action === "run") {
      await runCommand(currentCommand, context);
      return;
    }

    if (action === "cancel") return;

    currentCommand = await editCommand(currentCommand);
  }
}

function formatPreviewCommand(command, language) {
  if (!shouldColorPreview()) return command;

  try {
    if (!language || !supportsLanguage(language)) return command;
    return highlight(command, {
      language,
      ignoreIllegals: true,
      theme: PREVIEW_THEME,
    });
  } catch {
    return command;
  }
}

function shouldColorPreview() {
  if (process.env.NO_COLOR) return false;
  return process.stdout.isTTY || Boolean(process.env.FORCE_COLOR);
}

function color(code) {
  return (value) => `\u001b[${code}m${value}\u001b[39m`;
}

function runActionPrompt() {
  return input({
    message: "Run this command? [y/n/e]",
    default: "y",
    validate: (value) => {
      const answer = value.trim().toLowerCase();
      return ["y", "n", "e"].includes(answer) || "Enter y, n, or e.";
    },
  }).then((value) => {
    const answer = value.trim().toLowerCase();
    if (answer === "y") return "run";
    if (answer === "e") return "edit";
    return "cancel";
  });
}

async function editCommand(command) {
  const editableCommand = toEditableCommand(command);

  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question("Edit command: ", (answer) => {
      rl.close();
      resolve(answer.trim());
    });
    rl.write(editableCommand);
  });
}

function toEditableCommand(command) {
  return command
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.endsWith("\\") ? line.slice(0, -1).trimEnd() : line))
    .join(" ");
}

function readFileFlag(args) {
  const index = args.findIndex((arg) => arg === "--file" || arg === "-f");
  if (index === -1) return null;

  const file = args[index + 1];
  if (!file) throw new Error("Missing value for --file.");

  args.splice(index, 2);
  return file;
}

function readBooleanFlag(args, names) {
  const index = args.findIndex((arg) => names.includes(arg));
  if (index === -1) return false;

  args.splice(index, 1);
  return true;
}

function printDiagnostics(diagnostics) {
  if (diagnostics.length === 0) {
    console.log("No issues found.");
    return;
  }

  for (const diagnostic of diagnostics) {
    console.log(`${diagnostic.level}: ${diagnostic.message}`);
  }
}

function printHelp() {
  console.log(`cmdmark

Usage:
  cmdmark --version       Print the current version
  cmdmark                 Pick a command from COMMANDS.md
  cmdmark list            List command ids
  cmdmark print <id>      Prompt for placeholders and print the rendered command
  cmdmark print <id> key=value
  cmdmark run <id>        Prompt for placeholders and execute the rendered command
  cmdmark run <id> key=value
  cmdmark run --yes <id>  Execute without preview or confirmation
  cmdmark lint            Validate COMMANDS.md
  cmdmark init            Create a starter COMMANDS.md

Options:
  -f, --file <path>    Read commands from another markdown file
  -y, --yes            Skip preview and confirmation for run
`);
}
