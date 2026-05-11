import test from "node:test";
import assert from "node:assert/strict";
import { parseCommands, renderCommand } from "../src/parser.js";

test("parses multiline command blocks and placeholders", () => {
  const markdown = `# Commands

<!-- cmd:create-user -->
\`\`\`sh
curl -X POST "$API_BASE_URL/api/users" \\
  -d '{
    "name": "{{name}}",
    "email": "{{email}}"
  }'
\`\`\`
<!-- /cmd -->
`;

  const { commands, diagnostics } = parseCommands(markdown);

  assert.deepEqual(diagnostics, []);
  assert.equal(commands.length, 1);
  assert.equal(commands[0].id, "create-user");
  assert.equal(commands[0].language, "sh");
  assert.deepEqual(commands[0].placeholders, ["name", "email"]);
  assert.deepEqual(commands[0].params, {});
  assert.match(commands[0].command, /curl -X POST/);
  assert.match(commands[0].command, /"email": "{{email}}"/);
});

test("parses placeholder option metadata", () => {
  const markdown = `<!-- cmd:list-issues -->
<!-- param:state open|closed|all -->
<!-- param:limit 5|10|25|<custom> -->
<!-- param:unused ignored|values -->
\`\`\`sh
curl "/issues?state={{state}}&limit={{limit}}"
\`\`\`
<!-- /cmd -->`;

  const { commands, diagnostics } = parseCommands(markdown);

  assert.deepEqual(diagnostics, []);
  assert.deepEqual(commands[0].params, {
    state: {
      options: ["open", "closed", "all"],
      allowCustom: false,
    },
    limit: {
      options: ["5", "10", "25"],
      allowCustom: true,
    },
  });
});

test("renders placeholders", () => {
  assert.equal(
    renderCommand("curl /users/{{user_id}}?team={{ team_id }}", {
      user_id: "123",
      team_id: "abc",
    }),
    "curl /users/123?team=abc",
  );
});

test("reports duplicate ids", () => {
  const markdown = `<!-- cmd:get-user -->
\`\`\`sh
echo one
\`\`\`
<!-- /cmd -->
<!-- cmd:get-user -->
\`\`\`sh
echo two
\`\`\`
<!-- /cmd -->`;

  const { diagnostics } = parseCommands(markdown);

  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0].message, /duplicate command id "get-user"/);
});

test("reports unclosed command blocks", () => {
  const markdown = `<!-- cmd:get-user -->
\`\`\`sh
echo one
\`\`\``;

  const { commands, diagnostics } = parseCommands(markdown);

  assert.equal(commands.length, 0);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0].message, /missing <!-- \/cmd -->/);
});

test("reports commands with no shell fence", () => {
  const markdown = `<!-- cmd:get-user -->
\`\`\`json
{"ok": true}
\`\`\`
<!-- /cmd -->`;

  const { commands, diagnostics } = parseCommands(markdown);

  assert.equal(commands.length, 0);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0].message, /has no shell code fence/);
});
