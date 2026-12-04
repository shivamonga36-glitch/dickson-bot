const { Client, Collection, GatewayIntentBits, Events } = require("discord.js");
const config = require("./config");
const utility = require("./commands/utility");
const moderation = require("./commands/moderation");
const db = require("./lib/database");

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });
client.commands = new Collection();
for (const command of [...utility, ...moderation]) client.commands.set(command.data.name, command);

client.once(Events.ClientReady, readyClient => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  console.log(`Loaded ${client.commands.size} slash commands`);
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return;
  try {
    await command.execute(interaction);
  } catch (error) {
    console.error(`Command /${interaction.commandName} failed:`, error);
    const payload = { content: "Something went wrong while running that command. Please check the bot logs.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});

process.on("SIGINT", () => {
  try { db.close(); } finally { client.destroy(); process.exit(0); }
});
process.on("SIGTERM", () => {
  try { db.close(); } finally { client.destroy(); process.exit(0); }
});

client.login(config.token()).catch(error => {
  console.error("Unable to log in. Check DISCORD_TOKEN and bot configuration.", error);
  process.exit(1);
});
