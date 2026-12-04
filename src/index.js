const { Client, Collection, GatewayIntentBits, Events } = require("discord.js");
const config = require("./config");
const utility = require("./commands/utility");
const moderation = require("./commands/moderation");
const community = require("./commands/community");
const welcome = require("./commands/welcome");
const serverManagement = require("./commands/server-management");
const settingsCommands = require("./commands/settings");
const db = require("./lib/database");

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages] });
client.commands = new Collection();
for (const command of [...utility, ...moderation, ...community, ...welcome, ...serverManagement, ...settingsCommands]) client.commands.set(command.data.name, command);
const xpCooldown = new Map();
const spamHistory = new Map();
const spamTimeouts = new Map();

client.once(Events.ClientReady, readyClient => {
  console.log("Logged in as " + readyClient.user.tag);
  console.log("Loaded " + client.commands.size + " slash commands");
});

client.on(Events.GuildMemberAdd, async member => {
  try {
    const settings = db.getSettings(member.guild.id);
    if (settings && settings.autorole_id) {
      const role = await member.guild.roles.fetch(settings.autorole_id).catch(() => null);
      const botMember = member.guild.members.me;
      if (role && botMember && role.position < botMember.roles.highest.position) {
        await member.roles.add(role, "Configured Dickson Bot autorole");
      }
    }
    if (settings && settings.welcome_channel_id) {
      const channel = await member.guild.channels.fetch(settings.welcome_channel_id).catch(() => null);
      if (channel && channel.isTextBased()) {
        await channel.send({ content: "Welcome " + member + "! We're glad you're here. You are member **#" + member.guild.memberCount + "**." });
      }
    }
  } catch (error) {
    console.error("New-member automation failed:", error);
  }
});

client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;
  const key = message.guild.id + ":" + message.author.id;
  const now = Date.now();
  const settings = db.getSettings(message.guild.id);

  // Burst protection uses message event timing and does not need message-content access.
  if (settings?.anti_spam_enabled) {
    const member = message.member;
    const recent = (spamHistory.get(key) || []).filter(timestamp => now - timestamp <= 8000);
    recent.push(now);
    spamHistory.set(key, recent);
    if (recent.length >= 6 && member?.moderatable && now - (spamTimeouts.get(key) || 0) > 60000) {
      spamTimeouts.set(key, now);
      try {
        await member.timeout(60000, "Automatic anti-spam: message burst");
        const logChannel = settings.mod_log_channel_id
          ? await message.guild.channels.fetch(settings.mod_log_channel_id).catch(() => null)
          : null;
        if (logChannel?.isTextBased()) {
          await logChannel.send({
            content: "🛡️ Anti-spam timed out <@" + member.id + "> for 60 seconds after a message burst.",
            allowedMentions: { parse: [] }
          }).catch(() => {});
        }
      } catch (error) {
        console.error("Anti-spam action failed:", error);
      }
      spamHistory.delete(key);
    }
  }

  if (now - (xpCooldown.get(key) || 0) >= 60000) {
    xpCooldown.set(key, now);
    const gained = 15 + Math.floor(Math.random() * 11);
    const result = db.addXp(message.guild.id, message.author.id, gained);
    if (result.level > result.previousLevel) {
      message.channel.send("🎉 " + message.author + ", you reached **level " + result.level + "**!").catch(() => {});
    }
  }

  if (xpCooldown.size > 5000) {
    for (const [entry, timestamp] of xpCooldown) if (now - timestamp > 3600000) xpCooldown.delete(entry);
  }
  if (spamHistory.size > 5000) {
    for (const [entry, timestamps] of spamHistory) {
      if (!timestamps.length || now - timestamps[timestamps.length - 1] > 60000) spamHistory.delete(entry);
    }
  }
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return;
  try {
    await command.execute(interaction);
  } catch (error) {
    console.error("Command /" + interaction.commandName + " failed:", error);
    const payload = { content: "Something went wrong while running that command. Please check the bot logs.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});

function shutdown() {
  try { db.close(); } finally { client.destroy(); process.exit(0); }
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

client.login(config.token()).catch(error => {
  console.error("Unable to log in. Check DISCORD_TOKEN and bot configuration.", error);
  process.exit(1);
});
