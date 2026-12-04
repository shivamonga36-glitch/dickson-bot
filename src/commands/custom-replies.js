const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const db = require("../lib/database");
module.exports = [
  { data: new SlashCommandBuilder().setName("custom-add").setDescription("Create or update a server custom reply.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addStringOption(o => o.setName("trigger").setDescription("Letters, numbers, hyphens").setMinLength(2).setMaxLength(32).setRequired(true))
      .addStringOption(o => o.setName("response").setDescription("Reply text").setMaxLength(1800).setRequired(true)),
    async execute(i) {
      const trigger = i.options.getString("trigger", true).toLowerCase();
      if (!/^[a-z0-9-]+$/.test(trigger)) return i.reply({ content: "Use only letters, numbers, and hyphens.", ephemeral: true });
      db.addCustomReply(i.guildId, trigger, i.options.getString("response", true), i.user.id);
      await i.reply({ content: "Custom reply " + trigger + " saved. Use /custom to call it.", ephemeral: true });
    }
  },
  { data: new SlashCommandBuilder().setName("custom-remove").setDescription("Remove a server custom reply.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addStringOption(o => o.setName("trigger").setDescription("Trigger").setMinLength(2).setMaxLength(32).setRequired(true)),
    async execute(i) { const ok = db.removeCustomReply(i.guildId, i.options.getString("trigger", true)); await i.reply({ content: ok ? "Custom reply removed." : "No matching custom reply.", ephemeral: true }); }
  },
  { data: new SlashCommandBuilder().setName("custom-list").setDescription("List this server custom replies.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
    async execute(i) {
      const list = db.listCustomReplies(i.guildId);
      const visible = list.slice(0, 60);
      const body = visible.map(trigger => "- " + trigger).join("\n");
      const suffix = list.length > visible.length ? "\n…and " + (list.length - visible.length) + " more." : "";
      await i.reply({ content: list.length ? "**Custom replies**\n" + body + suffix : "No custom replies created.", ephemeral: true });
    }
  },
  { data: new SlashCommandBuilder().setName("custom").setDescription("Run a server custom reply.")
      .addStringOption(o => o.setName("trigger").setDescription("Custom reply name").setMinLength(2).setMaxLength(32).setRequired(true)),
    async execute(i) { const trigger = i.options.getString("trigger", true).toLowerCase(), response = db.getCustomReply(i.guildId, trigger); if (!response) return i.reply({ content: "No custom reply found for " + trigger + ".", ephemeral: true }); await i.reply({ content: response, allowedMentions: { parse: [] } }); }
  }
];
