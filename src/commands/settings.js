const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require("discord.js");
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
];
