const { EmbedBuilder } = require("discord.js");
const db = require("./database");

async function logModeration(interaction, action, target, reason) {
  try {
    const settings = db.getSettings(interaction.guildId);
    if (!settings?.mod_log_channel_id) return;
    const channel = await interaction.guild.channels.fetch(settings.mod_log_channel_id).catch(() => null);
    if (!channel?.isTextBased()) return;
    const embed = new EmbedBuilder()
      .setColor(0xE67E22)
      .setTitle("Moderation action: " + action)
      .addFields(
        { name: "Target", value: String(target).slice(0, 100), inline: true },
        { name: "Moderator", value: interaction.user.tag, inline: true },
        { name: "Reason", value: String(reason || "No reason provided").slice(0, 1000) }
      )
      .setTimestamp();
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    console.error("Moderation logging failed:", error);
  }
}

module.exports = { logModeration };
