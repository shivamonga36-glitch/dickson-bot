const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder } = require("discord.js");
const db = require("../lib/database");

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName("setmodlog")
      .setDescription("Choose where moderation actions are logged.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(option => option.setName("channel").setDescription("Moderation log channel").addChannelTypes(ChannelType.GuildText).setRequired(true)),
    async execute(interaction) {
      const channel = interaction.options.getChannel("channel", true);
      db.setModLogChannel(interaction.guildId, channel.id);
      await interaction.reply({ content: "Moderation logs will be sent to " + channel + ".", ephemeral: true });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("antispam")
      .setDescription("Enable or disable automatic burst-spam protection.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addBooleanOption(option => option.setName("enabled").setDescription("Whether anti-spam should be enabled").setRequired(true)),
    async execute(interaction) {
      const enabled = interaction.options.getBoolean("enabled", true);
      db.setAntiSpam(interaction.guildId, enabled);
      await interaction.reply({
        content: enabled
          ? "Anti-spam is enabled. Members sending 6 messages within 8 seconds may receive a 60-second timeout."
          : "Anti-spam is disabled.",
        ephemeral: true
      });
    }
  }
  ,
  {
    data: new SlashCommandBuilder()
      .setName("antiraid")
      .setDescription("Enable or disable join-burst raid alerts.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addBooleanOption(option => option.setName("enabled").setDescription("Whether raid alerts should be enabled").setRequired(true)),
    async execute(interaction) {
      const enabled=interaction.options.getBoolean("enabled",true);
      db.setAntiRaid(interaction.guildId,enabled);
      await interaction.reply({content:enabled?"Anti-raid alerts are enabled. I will notify the moderation log when many members join quickly.":"Anti-raid alerts are disabled.",ephemeral:true});
    }
  }

  ,
  {
    data: new SlashCommandBuilder()
      .setName("antinuke")
      .setDescription("Enable or disable destructive-action audit alerts.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addBooleanOption(option => option.setName("enabled").setDescription("Whether anti-nuke alerts should be enabled").setRequired(true)),
    async execute(interaction) {
      const enabled=interaction.options.getBoolean("enabled",true);
      db.setAntiNuke(interaction.guildId,enabled);
      await interaction.reply({content:enabled?"Anti-nuke alerts are enabled. I will alert moderators when one account performs several destructive actions quickly.":"Anti-nuke alerts are disabled.",ephemeral:true});
    }
  }
  ,
  {
    data: new SlashCommandBuilder()
      .setName("security-status")
      .setDescription("Show the server's configured security protections.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
    async execute(interaction) {
      const settings = db.getSettings(interaction.guildId) || {};
      const enabled = value => value ? "🟢 Enabled" : "⚪ Disabled";
      const logChannel = settings.mod_log_channel_id ? "<#" + settings.mod_log_channel_id + ">" : "Not configured";
      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle("🛡️ Dickson Bot security status")
        .setDescription([
          "**Burst anti-spam:** " + enabled(settings.anti_spam_enabled) + " — 6 messages in 8 seconds can trigger a 60-second timeout.",
          "**Anti-raid alerts:** " + enabled(settings.anti_raid_enabled) + " — alerts at 8 joins in 10 seconds; no automatic punishment.",
          "**Anti-nuke alerts:** " + enabled(settings.anti_nuke_enabled) + " — alerts at 3 sensitive audit actions in 10 seconds; no automatic punishment.",
          "**Moderation log:** " + logChannel,
          "",
          "Use /antispam, /antiraid, /antinuke, and /setmodlog to change these settings. Discord AutoMod is managed separately with /automod."
        ].join("\\n"));
      await interaction.reply({ embeds: [embed], ephemeral: true });
    }
  }


];
