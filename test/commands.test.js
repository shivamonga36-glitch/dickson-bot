const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dickson-command-test-"));
process.env.DATABASE_PATH = path.join(directory, "commands.sqlite");
const modules = [
  require("../src/commands/utility"), require("../src/commands/moderation"),
  require("../src/commands/community"), require("../src/commands/welcome"),
  require("../src/commands/server-management"), require("../src/commands/settings"),
  require("../src/commands/tickets"), require("../src/commands/reminders"),
  require("../src/commands/custom-replies"), require("../src/commands/economy"),
  require("../src/commands/voice"), require("../src/commands/music").commands, require("../src/commands/automod"), require("../src/commands/ai"), require("../src/commands/verification"),
  require("../src/commands/giveaways").commands
];
test("all slash command names are unique and serialize", () => {
  const commands = modules.flat();
  const names = commands.map(command => command.data.toJSON().name);
  assert.equal(new Set(names).size, names.length, "duplicate slash command name found");
  assert.ok(names.length <= 100, "Discord application command limit exceeded");
  const validateOptions = options => {
    assert.ok(options.length <= 25, "a command has more than 25 options");
    for (const option of options) {
      assert.match(option.name, /^[a-z0-9_-]{1,32}$/);
      assert.ok(option.description.length > 0 && option.description.length <= 100);
      assert.ok((option.choices || []).length <= 25);
      if (option.options) validateOptions(option.options);
    }
  };
  for (const command of commands) {
    const json = command.data.toJSON();
    assert.match(json.name, /^[a-z0-9_-]{1,32}$/);
    assert.ok(json.description.length > 0 && json.description.length <= 100);
    validateOptions(json.options || []);
  }
});

test("security monitor counts events inside a rolling window and isolates actors", () => {
  const SecurityMonitor = require("../src/lib/security-monitor");
  const monitor = new SecurityMonitor({ windowMs: 10000, accountAgeMs: 7 * 86400000 });
  assert.deepEqual(monitor.recordJoin("g1", 89000, 0), { count: 1, newAccounts: 1 });
  assert.deepEqual(monitor.recordJoin("g1", 100000, 0), { count: 1, newAccounts: 1 });
  assert.deepEqual(monitor.recordJoin("g1", 105000, 0), { count: 2, newAccounts: 2 });
  assert.deepEqual(monitor.recordSensitiveAction("g1", "admin", 100000), { count: 1 });
  assert.deepEqual(monitor.recordSensitiveAction("g1", "admin", 101000), { count: 2 });
  assert.deepEqual(monitor.recordSensitiveAction("g1", "other", 101000), { count: 1 });
  monitor.prune(116000);
  assert.equal(monitor.joins.size, 0);
  assert.equal(monitor.actions.size, 0);
});
test("security monitor bounds retained guild and actor state", () => {
  const SecurityMonitor = require("../src/lib/security-monitor");
  const monitor = new SecurityMonitor({ maxGuilds: 2, maxActors: 2 });
  for (let i = 0; i < 4; i++) {
    monitor.recordJoin("g" + i, 1000, 0);
    monitor.recordSensitiveAction("g", "u" + i, 1000);
  }
  assert.ok(monitor.joins.size <= 2);
  assert.ok(monitor.actions.size <= 2);
});

test.after(() => {
  require("../src/lib/database").close();
  fs.rmSync(directory, { recursive: true, force: true });
});
