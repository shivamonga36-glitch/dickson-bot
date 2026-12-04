const { REST, Routes } = require("discord.js");
const config = require("./config");
const commands = [
  ...require("./commands/utility"),
  ...require("./commands/moderation"),
  ...require("./commands/community"),
  ...require("./commands/welcome"),
  ...require("./commands/server-management"),
  ...require("./commands/settings"),
  ...require("./commands/tickets"),
  ...require("./commands/reminders"),
  ...require("./commands/custom-replies"),
  ...require("./commands/economy"),
  ...require("./commands/voice"),
  ...require("./commands/automod"),
  ...require("./commands/ai"),
  ...require("./commands/verification"),
  ...require("./commands/music").commands,
  ...require("./commands/giveaways").commands
].map(command => command.data.toJSON());

async function main() {
  const rest = new REST({ version: "10" }).setToken(config.token());
  const route = config.guildId
    ? Routes.applicationGuildCommands(config.clientId(), config.guildId)
    : Routes.applicationCommands(config.clientId());
  await rest.put(route, { body: commands });
  console.log("Registered " + commands.length + " slash commands.");
}
main().catch(error => {
  console.error("Command registration failed:", error);
  process.exit(1);
});
