import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(fileURLToPath(import.meta.url), "../..");
const bin = path.join(root, "bin/cmdmark.js");

test("print accepts placeholder values as name=value arguments", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cmdmark-test-"));
  const commandsFile = path.join(dir, "COMMANDS.md");
  await writeFile(
    commandsFile,
    `<!-- cmd:get-user -->
\`\`\`sh
curl "$API_BASE_URL/api/users/{{user_id}}"
\`\`\`
<!-- /cmd -->
`,
  );

  const { stdout } = await execCmds(["--file", commandsFile, "print", "get-user", "user_id=123"]);

  assert.equal(stdout.trim(), 'curl "$API_BASE_URL/api/users/123"');
});

test("version prints package version without requiring a command file", async () => {
  const { stdout } = await execCmds(["--version"], { cwd: os.tmpdir() });

  assert.equal(stdout.trim(), "0.1.0");
});

test("init creates a starter COMMANDS.md", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cmdmark-test-"));

  const { stdout } = await execCmds(["init"], { cwd: dir });
  const commandsFile = path.join(dir, "COMMANDS.md");
  const contents = await readFile(commandsFile, "utf8");
  const list = await execCmds(["list"], { cwd: dir });

  assert.match(stdout, /Created COMMANDS\.md/);
  assert.match(contents, /<!-- cmd:hello -->/);
  assert.match(contents, /<!-- param:name world\|team\|<custom> -->/);
  assert.doesNotMatch(contents, /```sh/);
  assert.deepEqual(list.stdout.trim().split(/\r?\n/), ["hello", "show-directory"]);
});

test("missing default COMMANDS.md suggests init in non-interactive use", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cmdmark-test-"));

  await assert.rejects(
    execCmds(["list"], { cwd: dir }),
    (error) => {
      assert.match(error.stderr, /No COMMANDS\.md found here/);
      assert.match(error.stderr, /cmdmark init/);
      return true;
    },
  );
});

test("run --yes loads command-file .env and CMDMARK_DIR", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cmdmark-test-"));
  const commandsFile = path.join(dir, "COMMANDS.md");
  await writeFile(path.join(dir, ".env"), "API_TOKEN=from-env-file\n");
  await writeFile(path.join(dir, "fixture.txt"), "ok\n");
  await writeFile(
    commandsFile,
    `<!-- cmd:check-env -->
\`\`\`sh
node -e 'const fs = require("node:fs"); console.log(JSON.stringify({ token: process.env.API_TOKEN, hasFixture: fs.existsSync(process.env.CMDMARK_DIR + "/fixture.txt") }));'
\`\`\`
<!-- /cmd -->
`,
  );

  const { stdout } = await execCmds(["--file", commandsFile, "run", "--yes", "check-env"]);

  assert.deepEqual(JSON.parse(stdout.trim()), {
    token: "from-env-file",
    hasFixture: true,
  });
});

test("shell environment overrides command-file .env", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "cmdmark-test-"));
  const commandsFile = path.join(dir, "COMMANDS.md");
  await writeFile(path.join(dir, ".env"), "API_TOKEN=from-env-file\n");
  await writeFile(
    commandsFile,
    `<!-- cmd:check-env -->
\`\`\`sh
node -e 'console.log(process.env.API_TOKEN)'
\`\`\`
<!-- /cmd -->
`,
  );

  const { stdout } = await execCmds(["--file", commandsFile, "run", "--yes", "check-env"], {
    env: {
      ...process.env,
      API_TOKEN: "from-shell",
    },
  });

  assert.equal(stdout.trim(), "from-shell");
});

function execCmds(args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [bin, ...args], options, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
        return;
      }

      resolve({ stdout, stderr });
    });
  });
}
