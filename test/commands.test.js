const test = require("node:test");
const assert = require("node:assert/strict");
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
  for (const command of commands) {
    const json = command.data.toJSON();
    assert.match(json.name, /^[a-z0-9_-]{1,32}$/);
    assert.ok(json.description.length > 0);
  }
});
