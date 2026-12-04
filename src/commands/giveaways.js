const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require("discord.js");
const db = require("../lib/database");

function giveawayEmbed(g, entrants, ended = false, winners = []) {
  return new EmbedBuilder().setColor(ended ? 0x95A5A6 : 0x57F287)
    .setTitle(ended ? "🎉 Giveaway ended" : "🎉 Giveaway")
    .setDescription("**Prize:** " + g.prize + "\n**Winners:** " + g.winners + "\n**Entries:** " + entrants +
      "\n**Hosted by:** <@" + g.host_id + ">" + (ended ? "\n\n**Selected:** " + (winners.length ? winners.map(id => "<@" + id + ">").join(", ") : "No valid entries.") : "\n**Ends:** <t:" + Math.floor(g.ends_at / 1000) + ":R>"))
    .setFooter({ text: "Giveaway #" + g.id });
}
async function finishGiveaway(client, g) {
  const channel = await client.channels.fetch(g.channel_id).catch(() => null);
  if (!channel?.isTextBased() || typeof channel.send !== "function") {
    throw new Error("Giveaway channel is unavailable; the giveaway remains active for retry.");
  }
  if (!db.claimGiveawayFinish(g.id)) return false;
  try {
    const entries = db.getGiveawayEntries(g.id);
    let winners = db.getGiveawayWinners(g.id);
    if (!winners.length && entries.length) {
      const pool = [...entries], selected = [];
      while (pool.length && selected.length < g.winners) {
        selected.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      }
      // Persist the draw before contacting Discord so a restart cannot silently redraw winners.
      winners = db.saveGiveawayWinners(g.id, selected);
    }
    const message = g.message_id ? await channel.messages.fetch(g.message_id).catch(() => null) : null;
    if (message) {
      await message.edit({ embeds: [giveawayEmbed(g, entries.length, true, winners)], components: [] });
    }
    const announcement = winners.length
      ? "🎉 Congratulations " + winners.map(id => "<@" + id + ">").join(", ") + "! You won **" + g.prize + "**."
      : "The giveaway for **" + g.prize + "** ended with no entries.";
    await channel.send({ content: announcement, allowedMentions: { users: winners } });
    if (!db.finishGiveaway(g.id)) throw new Error("Could not mark giveaway as ended after announcing winners.");
    return true;
  } catch (error) {
    db.restoreGiveaway(g.id);
    throw error;
  }
}
module.exports = {
  commands: [{
    data: new SlashCommandBuilder().setName("giveaway").setDescription("Manage server giveaways.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand(s => s.setName("start").setDescription("Start a giveaway.")
        .addStringOption(o => o.setName("prize").setDescription("Prize").setMaxLength(200).setRequired(true))
        .addIntegerOption(o => o.setName("minutes").setDescription("Duration in minutes").setMinValue(1).setMaxValue(10080).setRequired(true))
        .addIntegerOption(o => o.setName("winners").setDescription("Number of winners").setMinValue(1).setMaxValue(10)))
      .addSubcommand(s => s.setName("end").setDescription("End a giveaway early.").addIntegerOption(o => o.setName("id").setDescription("Giveaway ID").setMinValue(1).setRequired(true)))
      .addSubcommand(s => s.setName("reroll").setDescription("Pick a new winner.").addIntegerOption(o => o.setName("id").setDescription("Giveaway ID").setMinValue(1).setRequired(true))),
    async execute(i) {
      const action = i.options.getSubcommand();
      if (action === "start") {
        const prize = i.options.getString("prize", true), minutes = i.options.getInteger("minutes", true), winners = i.options.getInteger("winners") || 1;
        const endsAt = Date.now() + minutes * 60000, id = db.createGiveaway(i.guildId, i.channelId, prize, i.user.id, winners, endsAt), g = db.getGiveaway(id);
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("dickson:giveaway:" + id).setLabel("Enter giveaway").setStyle(ButtonStyle.Success).setEmoji("🎉"));
        try {
          const message = await i.channel.send({ embeds: [giveawayEmbed(g, 0)], components: [row] });
          db.setGiveawayMessage(id, message.id);
        } catch (error) {
          db.deleteGiveaway(id);
          throw error;
        }
        return i.reply({ content: "Giveaway #" + id + " started in this channel.", ephemeral: true });
      }
      const id = i.options.getInteger("id", true), g = db.getGiveaway(id);
      if (!g || g.guild_id !== i.guildId) return i.reply({ content: "Giveaway not found in this server.", ephemeral: true });
      if (action === "end") {
        if (g.status !== "active") return i.reply({ content: "That giveaway has already ended.", ephemeral: true });
        await i.reply({ content: "Ending giveaway #" + id + ".", ephemeral: true });
        await finishGiveaway(i.client, g); return;
      }
      if (g.status !== "ended") return i.reply({ content: "You can reroll only a completed giveaway.", ephemeral: true });
      const previousWinners = new Set(db.getGiveawayWinners(id));
      const entries = db.getGiveawayEntries(id).filter(userId => !previousWinners.has(userId));
      if (!entries.length) return i.reply({ content: "There are no eligible entrants left to reroll; previous winners are excluded.", ephemeral: true });
      const candidates = [...entries];
      let winner = null;
      while (candidates.length && !winner) {
        const index = Math.floor(Math.random() * candidates.length);
        const [candidate] = candidates.splice(index, 1);
        if (db.addGiveawayWinner(id, candidate)) winner = candidate;
      }
      if (!winner) return i.reply({ content: "There are no eligible entrants left to reroll; previous winners are excluded.", ephemeral: true });
      await i.reply({ content: "🎉 New winner for **" + g.prize + "**: <@" + winner + ">!", allowedMentions: { users: [winner] } });
    }
  }],
  finishGiveaway, giveawayEmbed
}
