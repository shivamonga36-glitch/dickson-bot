const { Client, Collection, GatewayIntentBits, Events, ChannelType, PermissionFlagsBits, AuditLogEvent, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");
const config = require("./config");
const utility = require("./commands/utility");
const moderation = require("./commands/moderation");
const community = require("./commands/community");
const welcome = require("./commands/welcome");
const serverManagement = require("./commands/server-management");
const settingsCommands = require("./commands/settings");
const ticketCommands = require("./commands/tickets");
const reminderCommands = require("./commands/reminders");
const voiceCommands = require("./commands/voice");
const automodCommands = require("./commands/automod");
const aiCommands = require("./commands/ai");
const verificationCommands = require("./commands/verification");
const musicModule = require("./commands/music");
const customReplyCommands = require("./commands/custom-replies");
const economyCommands = require("./commands/economy");
const giveawayModule = require("./commands/giveaways");
const db = require("./lib/database");
const { startDashboard } = require("./dashboard");

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildModeration] });
client.commands = new Collection();
for (const command of [...utility, ...moderation, ...community, ...welcome, ...serverManagement, ...settingsCommands, ...ticketCommands, ...reminderCommands, ...customReplyCommands, ...economyCommands, ...voiceCommands, ...automodCommands, ...aiCommands, ...verificationCommands, ...musicModule.commands, ...giveawayModule.commands]) client.commands.set(command.data.name, command);
const xpCooldown = new Map();
const spamHistory = new Map();
const spamTimeouts = new Map();
const raidAlertCooldown = new Map();
const SecurityMonitor = require("./lib/security-monitor");
const securityMonitor = new SecurityMonitor();
const nukeAlertCooldown = new Map();
let schedulerTimer = null;
let schedulerRunning = false;
let dashboardServer = null;

function pruneTimestampMap(map, now, maxAgeMs, maxEntries) {
  for (const [key, timestamp] of map) if (now - timestamp > maxAgeMs) map.delete(key);
  while (map.size > maxEntries) map.delete(map.keys().next().value);
}

client.once(Events.ClientReady, async readyClient => {
  console.log("Logged in as " + readyClient.user.tag);
  console.log("Loaded " + client.commands.size + " slash commands");
  const recoveredGiveaways = db.recoverFinishingGiveaways();
  if (recoveredGiveaways) console.warn("Recovered " + recoveredGiveaways + " giveaway(s) interrupted during finalization.");
  if (process.env.DASHBOARD_ENABLED === "true") dashboardServer = startDashboard(client);
  for (const guild of readyClient.guilds.cache.values()) {
    for (const channelId of db.listTemporaryVoiceRooms(guild.id)) {
      const channel = await guild.channels.fetch(channelId).catch(() => null);
      if (!channel || channel.members.size === 0) {
        db.removeTemporaryVoiceRoom(channelId);
        if (channel) await channel.delete("Cleaning up an empty temporary voice room").catch(() => {});
      }
    }
  }
  schedulerTimer = setInterval(async () => {
    if (schedulerRunning) return;
    schedulerRunning = true;
    try {
      for (const giveaway of db.getDueGiveaways(Date.now())) {
        try { await giveawayModule.finishGiveaway(client, giveaway); }
        catch (error) { console.error("Giveaway finalization failed:", error); }
      }
      for (const reminder of db.getDueReminders(Date.now())) {
        try {
          const channel = await client.channels.fetch(reminder.channel_id).catch(() => null);
          if (!channel?.isTextBased()) {
            const abandoned = db.failReminder(reminder.id);
            console.warn("Reminder #" + reminder.id + " could not be delivered because its channel is unavailable." + (abandoned ? " It was removed after five failed attempts." : ""));
            continue;
          }
          await channel.send({ content: "⏰ <@" + reminder.user_id + "> Reminder: " + reminder.message, allowedMentions: { users: [reminder.user_id] } });
          db.deleteReminder(reminder.id);
        } catch (error) {
          const abandoned = db.failReminder(reminder.id);
          console.error("Reminder delivery failed." + (abandoned ? " It was removed after five failed attempts." : " It will be retried."), error);
        }
      }
    } catch (error) { console.error("Background scheduler failed:", error); }
    finally { schedulerRunning = false; }
  }, 15000);
  schedulerTimer.unref?.();
});

client.on(Events.GuildMemberAdd, async member => {
  try {
    const settings = db.getSettings(member.guild.id);
    if (settings?.anti_raid_enabled) {
      const now = Date.now();
      const raid = securityMonitor.recordJoin(member.guild.id, now, member.user.createdTimestamp);
      pruneTimestampMap(raidAlertCooldown, now, 120000, 2000);
      if (raid.count >= 8 && now - (raidAlertCooldown.get(member.guild.id) || 0) > 60000) {
        raidAlertCooldown.set(member.guild.id, now);
        const logChannel = settings.mod_log_channel_id ? await member.guild.channels.fetch(settings.mod_log_channel_id).catch(() => null) : null;
        if (logChannel?.isTextBased()) await logChannel.send({
          content: "🚨 **Possible raid detected:** " + raid.count + " members joined within 10 seconds; " + raid.newAccounts + " joined from accounts created within the last 7 days. Review the join list and consider enabling stricter verification.",
          allowedMentions: { parse: [] }
        }).catch(() => {});
      }
    }
    if (settings?.autorole_id) {
      const role = await member.guild.roles.fetch(settings.autorole_id).catch(() => null);
      const botMember = member.guild.members.me;
      const unsafeRolePermissions = [PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageEvents,PermissionFlagsBits.MuteMembers,PermissionFlagsBits.DeafenMembers,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.MentionEveryone];
      if (role && botMember && role.id !== member.guild.id && !role.managed && !role.permissions.any(unsafeRolePermissions) && role.position < botMember.roles.highest.position) await member.roles.add(role, "Configured Dickson Bot autorole");
    }
    if (settings?.welcome_channel_id) {
      const channel = await member.guild.channels.fetch(settings.welcome_channel_id).catch(() => null);
      if (channel?.isTextBased()) await channel.send({ content: "Welcome " + member + "! We are glad you are here. You are member **#" + member.guild.memberCount + "**.", allowedMentions: { users: [member.id] } });
    }
  } catch (error) { console.error("New-member automation failed:", error); }
});

client.on(Events.GuildAuditLogEntryCreate, async (entry, guild) => {
  try {
    const settings = db.getSettings(guild.id);
    if (!settings?.anti_nuke_enabled) return;
    const destructive = [
      AuditLogEvent.MemberBanAdd, AuditLogEvent.MemberKick, AuditLogEvent.MemberPrune,
      AuditLogEvent.MemberRoleUpdate, AuditLogEvent.ChannelCreate, AuditLogEvent.ChannelUpdate,
      AuditLogEvent.ChannelDelete, AuditLogEvent.RoleCreate, AuditLogEvent.RoleUpdate,
      AuditLogEvent.RoleDelete, AuditLogEvent.WebhookCreate, AuditLogEvent.WebhookUpdate,
      AuditLogEvent.WebhookDelete, AuditLogEvent.BotAdd, AuditLogEvent.EmojiDelete,
      AuditLogEvent.StickerDelete, AuditLogEvent.GuildUpdate
    ];
    if (!destructive.includes(entry.action) || !entry.executorId || entry.executorId === client.user.id) return;
    const key = guild.id + ":" + entry.executorId;
    const now = Date.now();
    const activity = securityMonitor.recordSensitiveAction(guild.id, entry.executorId, now);
    pruneTimestampMap(nukeAlertCooldown, now, 120000, 10000);
    if (activity.count >= 3 && now - (nukeAlertCooldown.get(key) || 0) > 60000) {
      nukeAlertCooldown.set(key, now);
      const channel = settings.mod_log_channel_id ? await guild.channels.fetch(settings.mod_log_channel_id).catch(() => null) : null;
      if (channel?.isTextBased()) await channel.send({ content: "🚨 **Possible anti-nuke incident:** <@" + entry.executorId + "> performed " + activity.count + " sensitive server actions within 10 seconds. Review the audit log immediately.", allowedMentions: { parse: [] } });
    }
  } catch (error) { console.error("Anti-nuke audit monitor failed:", error); }
});

client.on(Events.GuildMemberRemove, async member => {
  try {
    const settings = db.getSettings(member.guild.id);
    if (!settings?.goodbye_channel_id) return;
    const channel = await member.guild.channels.fetch(settings.goodbye_channel_id).catch(() => null);
    if (channel?.isTextBased()) await channel.send({ content: "👋 **" + member.user.tag + "** has left the server." });
  } catch (error) { console.error("Goodbye automation failed:", error); }
});

client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
  try {
    const guild = newState.guild;
    const settings = db.getSettings(guild.id);
    if (newState.member && !newState.member.user.bot && newState.channelId && settings?.voice_hub_channel_id && newState.channelId === settings.voice_hub_channel_id && oldState.channelId !== newState.channelId) {
      const hub = newState.channel;
      const safeName = newState.member.user.username.replace(/[^a-zA-Z0-9 -]/g, "").trim().slice(0, 70) || "Member";
      const room = await guild.channels.create({ name: safeName + " room", type: ChannelType.GuildVoice, parent: hub.parentId || undefined, bitrate: Math.min(hub.bitrate || 64000, guild.maximumBitrate), userLimit: 0, reason: "Join-to-create room for " + newState.member.user.tag });
      try { db.addTemporaryVoiceRoom(guild.id, room.id, newState.id); await newState.member.voice.setChannel(room, "Join-to-create voice room"); }
      catch (error) { db.removeTemporaryVoiceRoom(room.id); await room.delete("Unable to finish voice room setup").catch(() => {}); throw error; }
    }
    if (oldState.channelId) {
      const temporary = db.getTemporaryVoiceRoom(oldState.channelId);
      if (temporary && oldState.channel && oldState.channel.members.size === 0) {
        db.removeTemporaryVoiceRoom(oldState.channelId);
        await oldState.channel.delete("Temporary voice room is empty").catch(() => {});
      }
    }
  } catch (error) { console.error("Join-to-create voice handler failed:", error); }
});

client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;
  const key = message.guild.id + ":" + message.author.id;
  const now = Date.now();
  const settings = db.getSettings(message.guild.id);
  if (settings?.anti_spam_enabled && !message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
    const recent = (spamHistory.get(key) || []).filter(timestamp => now - timestamp <= 8000);
    recent.push(now);
    spamHistory.set(key, recent);
    if (recent.length >= 6 && message.member?.moderatable && now - (spamTimeouts.get(key) || 0) > 60000) {
      spamTimeouts.set(key, now);
      try {
        await message.member.timeout(60000, "Automatic anti-spam: message burst");
        const logChannel = settings.mod_log_channel_id ? await message.guild.channels.fetch(settings.mod_log_channel_id).catch(() => null) : null;
        if (logChannel?.isTextBased()) await logChannel.send({ content: "🛡️ Anti-spam timed out <@" + message.author.id + "> for 60 seconds after a message burst.", allowedMentions: { parse: [] } });
      } catch (error) { console.error("Anti-spam action failed:", error); }
      spamHistory.delete(key);
    }
  }
  if (now - (xpCooldown.get(key) || 0) >= 60000) {
    xpCooldown.set(key, now);
    const gained = 15 + Math.floor(Math.random() * 11);
    const result = db.addXp(message.guild.id, message.author.id, gained);
    if (result.level > result.previousLevel) await message.channel.send("🎉 " + message.author + ", you reached **level " + result.level + "**!").catch(() => {});
  }
  if (xpCooldown.size > 5000) for (const [entry, timestamp] of xpCooldown) if (now - timestamp > 3600000) xpCooldown.delete(entry);
  if (spamHistory.size > 5000) for (const [entry, timestamps] of spamHistory) if (!timestamps.length || now - timestamps[timestamps.length - 1] > 60000) spamHistory.delete(entry);
  if (spamTimeouts.size > 5000) pruneTimestampMap(spamTimeouts, now, 120000, 5000);
});

client.on(Events.InteractionCreate, async interaction => {
  if (interaction.isButton()) {
    try {
      if (interaction.customId.startsWith("dickson:quiz:")) {
        const [, , correct, chosen] = interaction.customId.split(":").map((value,index)=>index<2?value:Number(value));
        return interaction.reply({content:correct===chosen?"✅ Correct answer! Well done.":"Not quite! Try another quiz question with /quiz.",ephemeral:true});
      }
      if (interaction.customId === "dickson:verify") {
        const settings = db.getSettings(interaction.guildId);
        if (!settings?.verification_role_id) return interaction.reply({ content: "Verification is not configured yet. Please contact a server moderator.", ephemeral: true });
        const role = await interaction.guild.roles.fetch(settings.verification_role_id).catch(() => null);
        const member = await interaction.guild.members.fetch(interaction.user.id);
        const unsafeRolePermissions = [PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageEvents,PermissionFlagsBits.MuteMembers,PermissionFlagsBits.DeafenMembers,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.MentionEveryone];
        if (!role || role.id === interaction.guild.id || role.managed || role.permissions.any(unsafeRolePermissions) || role.position >= interaction.guild.members.me.roles.highest.position) return interaction.reply({ content: "The verification role is unavailable or has unsafe permissions. Please contact a server moderator.", ephemeral: true });
        if (member.roles.cache.has(role.id)) return interaction.reply({ content: "You are already verified.", ephemeral: true });
        await member.roles.add(role, "Member completed server verification");
        return interaction.reply({ content: "✅ You are verified and have received the member role.", ephemeral: true });
      }
      if (interaction.customId.startsWith("dickson:giveaway:")) {
        const id = Number(interaction.customId.split(":")[2]);
        const giveaway = db.getGiveaway(id);
        if (!giveaway || giveaway.status !== "active" || giveaway.ends_at <= Date.now() || giveaway.guild_id !== interaction.guildId) return interaction.reply({ content: "This giveaway is no longer accepting entries.", ephemeral: true });
        const entered = db.enterGiveaway(id, interaction.user.id);
        const count = db.getGiveawayEntries(id).length;
        const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
        const message = channel?.isTextBased() ? await channel.messages.fetch(giveaway.message_id).catch(() => null) : null;
        if (message) await message.edit({ embeds: [giveawayModule.giveawayEmbed(giveaway, count)] }).catch(() => {});
        return interaction.reply({ content: entered ? "You have entered giveaway #" + id + "!" : "You are already entered in giveaway #" + id + ".", ephemeral: true });
      }
      if (interaction.customId === "dickson:ticket:create") {
        await interaction.deferReply({ ephemeral: true });
        const existing = db.getOpenTicket(interaction.guildId, interaction.user.id);
        if (existing) {
          const existingChannel = await interaction.guild.channels.fetch(existing.channel_id).catch(() => null);
          if (existingChannel) return interaction.editReply({ content: "You already have an open ticket: " + existingChannel });
          db.closeTicket(existing.channel_id); // Clean up stale records when a ticket channel was deleted.
        }
        const safeName = interaction.user.username.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 16) || "member";
        const ticketSettings = db.getSettings(interaction.guildId);
        const overwrites = [
          { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
        ];
        if (ticketSettings?.ticket_support_role_id) overwrites.push({ id: ticketSettings.ticket_support_role_id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] });
        const ticketChannel = await interaction.guild.channels.create({
          name: "ticket-" + safeName, type: ChannelType.GuildText, topic: "Dickson Bot support ticket for " + interaction.user.id,
          permissionOverwrites: overwrites, reason: "Support ticket opened by " + interaction.user.tag
        });
        try { db.createTicket(interaction.guildId, ticketChannel.id, interaction.user.id); }
        catch (error) { await ticketChannel.delete("Ticket database registration failed").catch(() => {}); throw error; }
        const closeRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("dickson:ticket:close").setLabel("Close ticket").setStyle(ButtonStyle.Danger).setEmoji("🔒"));
        try {
          await ticketChannel.send({ content: "<@" + interaction.user.id + ">", embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle("Support ticket opened").setDescription("Tell the support team what you need help with. Do not share passwords or private account credentials.")], components: [closeRow], allowedMentions: { users: [interaction.user.id] } });
        } catch (error) {
          db.closeTicket(ticketChannel.id);
          await ticketChannel.delete("Ticket welcome message could not be delivered").catch(() => {});
          throw error;
        }
        return interaction.editReply({ content: "Your private ticket is ready: " + ticketChannel });
      }
      if (interaction.customId === "dickson:ticket:close") {
        const ticket = db.getTicket(interaction.channelId);
        if (!ticket || ticket.status !== "open") return interaction.reply({ content: "This ticket is already closed or is not registered.", ephemeral: true });
        const isOwner = ticket.owner_id === interaction.user.id;
        const settings = db.getSettings(interaction.guildId);
        const actor = await interaction.guild.members.fetch(interaction.user.id);
        const isStaff = actor.permissions.has(PermissionFlagsBits.Administrator) || actor.permissions.has(PermissionFlagsBits.ManageChannels) || Boolean(settings?.ticket_support_role_id && actor.roles.cache.has(settings.ticket_support_role_id));
        if (!isOwner && !isStaff) return interaction.reply({ content: "Only the ticket owner or a channel manager can close this ticket.", ephemeral: true });
        await interaction.channel.permissionOverwrites.edit(ticket.owner_id, { SendMessages: false }, "Ticket closed");
        if (!db.closeTicket(interaction.channelId)) return interaction.reply({ content: "This ticket has already been closed.", ephemeral: true });
        await interaction.reply({ content: "🔒 Ticket closed. Staff can still review the conversation." });
        return;
      }
    } catch (error) {
      console.error("Button interaction failed:", error);
      const payload = { content: "I could not complete that action. Check the bot permissions and logs.", ephemeral: true };
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
      else await interaction.reply(payload).catch(() => {});
    }
    return;
  }
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return;
  try { await command.execute(interaction); }
  catch (error) {
    console.error("Command /" + interaction.commandName + " failed:", error);
    const payload = { content: "Something went wrong while running that command. Please check the bot logs.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});

function shutdown() {
  if (schedulerTimer) clearInterval(schedulerTimer);
  if (dashboardServer) dashboardServer.close();
  musicModule.stopAll();
  try { db.close(); } finally { client.destroy(); process.exit(0); }
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

client.login(config.token()).catch(error => {
  console.error("Unable to log in. Check DISCORD_TOKEN and bot configuration.", error);
  process.exit(1);
});
