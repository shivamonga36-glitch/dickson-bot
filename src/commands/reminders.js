const { SlashCommandBuilder } = require("discord.js");
const db = require("../lib/database");

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName("remindme")
      .setDescription("Set a reminder in this channel (up to 7 days).")
      .addIntegerOption(option => option.setName("minutes").setDescription("How many minutes from now (1–10080)").setMinValue(1).setMaxValue(10080).setRequired(true))
      .addStringOption(option => option.setName("message").setDescription("What should I remind you about?").setMaxLength(500).setRequired(true)),
    async execute(interaction) {
      const minutes = interaction.options.getInteger("minutes", true);
      const message = interaction.options.getString("message", true);
      const dueAt = Date.now() + minutes * 60000;
      const id = db.createReminder(interaction.guildId, interaction.channelId, interaction.user.id, message, dueAt);
      await interaction.reply({
        content: "⏰ Reminder #" + id + " set for <t:" + Math.floor(dueAt / 1000) + ":R> in this channel.",
        ephemeral: true
      });
    }
  }
];
