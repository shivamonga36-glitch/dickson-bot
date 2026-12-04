const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const db = require("../lib/database");
const { logModeration } = require("../lib/logging");

async function canModerateTarget(interaction, target) {
  if (interaction.user.id === interaction.guild.ownerId) return true;
  const actor = await interaction.guild.members.fetch(interaction.user.id);
  return actor.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

const commands = [
  {
    data: new SlashCommandBuilder()
      .setName("warn").setDescription("Record a warning for a member.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption(o => o.setName("user").setDescription("Member to warn").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500).setRequired(true)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const reason = i.options.getString("reason", true);
      if (user.bot) return i.reply({ content: "Bots cannot be warned.", ephemeral: true });
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (member && !await canModerateTarget(i, member)) return i.reply({ content: "You cannot warn a member with an equal or higher role than yours.", ephemeral: true });
      const id = db.addWarning(i.guildId, user.id, i.user.id, reason);
      await logModeration(i, "Warning", user.tag, reason);
      await i.reply({ content: `⚠️ Warned **${user.tag}**. Warning #${id} recorded. Reason: ${reason}`, ephemeral: true });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("warnings").setDescription("View a member's recent warnings.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption(o => o.setName("user").setDescription("Member to check").setRequired(true)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const rows = db.getWarnings(i.guildId, user.id);
      const body = rows.length
        ? rows.slice(0, 10).map(w => {
            const reason = w.reason.length > 120 ? w.reason.slice(0, 117) + "..." : w.reason;
            return `**#${w.id}** — ${reason} · by <@${w.moderator_id}> · <t:${Math.floor(new Date(w.created_at + " UTC").getTime() / 1000)}:R>`;
          }).join("\n")
        : "No warnings found.";
      await i.reply({ content: `Warnings for **${user.tag}**:\n${body}`, ephemeral: true });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("timeout").setDescription("Temporarily timeout a member.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption(o => o.setName("user").setDescription("Member").setRequired(true))
      .addIntegerOption(o => o.setName("minutes").setDescription("Duration in minutes (1–40320)").setMinValue(1).setMaxValue(40320).setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (!member) return i.reply({ content: "That member is not in this server.", ephemeral: true });
      if (!await canModerateTarget(i, member)) return i.reply({ content: "You cannot moderate a member with an equal or higher role than yours.", ephemeral: true });
      if (!member.moderatable) return i.reply({ content: "I cannot timeout that member. Check my role position and permissions.", ephemeral: true });
      const minutes = i.options.getInteger("minutes", true);
      const reason = i.options.getString("reason") || `Timeout by ${i.user.tag}`;
      await member.timeout(minutes * 60 * 1000, reason);
      await logModeration(i, "Timeout (" + minutes + " minutes)", user.tag, reason);
      await i.reply({ content: `Timed out **${user.tag}** for ${minutes} minute(s). Reason: ${reason}` });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("kick").setDescription("Kick a member from this server.")
      .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
      .addUserOption(o => o.setName("user").setDescription("Member").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (!member) return i.reply({ content: "That member is not in this server.", ephemeral: true });
      if (!await canModerateTarget(i, member)) return i.reply({ content: "You cannot moderate a member with an equal or higher role than yours.", ephemeral: true });
      if (!member.kickable) return i.reply({ content: "I cannot kick that member. Check my role position and permissions.", ephemeral: true });
      const reason = i.options.getString("reason") || `Kick by ${i.user.tag}`;
      await member.kick(reason);
      await logModeration(i, "Kick", user.tag, reason);
      await i.reply({ content: `Kicked **${user.tag}**. Reason: ${reason}` });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("ban").setDescription("Ban a member from this server.")
      .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
      .addUserOption(o => o.setName("user").setDescription("Member").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (member && !await canModerateTarget(i, member)) return i.reply({ content: "You cannot moderate a member with an equal or higher role than yours.", ephemeral: true });
      if (member && !member.bannable) return i.reply({ content: "I cannot ban that member. Check my role position and permissions.", ephemeral: true });
      const reason = i.options.getString("reason") || `Ban by ${i.user.tag}`;
      await i.guild.members.ban(user.id, { reason });
      await logModeration(i, "Ban", user.tag, reason);
      await i.reply({ content: `Banned **${user.tag}**. Reason: ${reason}` });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("purge").setDescription("Delete recent messages in this channel.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
      .addIntegerOption(o => o.setName("amount").setDescription("Number of messages (1–100)").setMinValue(1).setMaxValue(100).setRequired(true)),
    async execute(i) {
      const amount = i.options.getInteger("amount", true);
      const deleted = await i.channel.bulkDelete(amount, true);
      await logModeration(i, "Purge (" + deleted.size + " messages)", "#" + i.channel.name, "Bulk message cleanup");
      await i.reply({ content: `Deleted ${deleted.size} recent message(s). Older messages may be skipped by Discord.`, ephemeral: true });
    }
  }
  ,
  {
    data: new SlashCommandBuilder()
      .setName("clearwarnings").setDescription("Clear all recorded warnings for a member.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addUserOption(o => o.setName("user").setDescription("Member").setRequired(true)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const member = await i.guild.members.fetch(user.id).catch(() => null);
      if (member && !await canModerateTarget(i, member)) return i.reply({ content: "You cannot clear warnings for a member with an equal or higher role than yours.", ephemeral: true });
      const count = db.clearWarnings(i.guildId, user.id);
      await logModeration(i, "Clear warnings (" + count + ")", user.tag, "Warnings cleared by moderator");
      await i.reply({ content: "Cleared " + count + " warning(s) for **" + user.tag + "**.", ephemeral: true });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("unban").setDescription("Remove a user's ban from this server.")
      .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
      .addUserOption(o => o.setName("user").setDescription("User to unban").setRequired(true))
      .addStringOption(o => o.setName("reason").setDescription("Reason").setMaxLength(500)),
    async execute(i) {
      const user = i.options.getUser("user", true);
      const reason = i.options.getString("reason") || "Unban by " + i.user.tag;
      const ban = await i.guild.bans.fetch(user.id).catch(() => null);
      if (!ban) return i.reply({ content: "That user is not banned from this server.", ephemeral: true });
      await i.guild.members.unban(user.id, reason);
      await logModeration(i, "Unban", user.tag, reason);
      await i.reply({ content: "Unbanned **" + user.tag + "**." });
    }
  }

  ,
  {
    data: new SlashCommandBuilder().setName("role-add").setDescription("Give a role to a server member.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true))
      .addRoleOption(o=>o.setName("role").setDescription("Role to add").setRequired(true)),
    async execute(i) {
      const user=i.options.getUser("user",true), role=i.options.getRole("role",true);
      const member=await i.guild.members.fetch(user.id).catch(()=>null), actor=await i.guild.members.fetch(i.user.id);
      const bot=i.guild.members.me;
      if(!member)return i.reply({content:"That member is not in this server.",ephemeral:true});
      if(role.id===i.guild.id||role.managed||role.position>=bot.roles.highest.position)return i.reply({content:"I cannot assign that role. Check that it is a normal role below my bot role.",ephemeral:true});
      if(i.user.id!==i.guild.ownerId && (actor.roles.highest.comparePositionTo(role)<=0 || member.roles.highest.comparePositionTo(actor.roles.highest)>=0))return i.reply({content:"You cannot manage that role or member because of role hierarchy.",ephemeral:true});
      if(!member.manageable)return i.reply({content:"I cannot manage that member because of role hierarchy.",ephemeral:true});
      if(member.roles.cache.has(role.id))return i.reply({content:"That member already has this role.",ephemeral:true});
      await member.roles.add(role,"Role added by "+i.user.tag);
      await logModeration(i,"Role added",user.tag,"Added role "+role.name);
      await i.reply({content:"Added "+role+" to **"+user.tag+"**."});
    }
  },
  {
    data: new SlashCommandBuilder().setName("role-remove").setDescription("Remove a role from a server member.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true))
      .addRoleOption(o=>o.setName("role").setDescription("Role to remove").setRequired(true)),
    async execute(i) {
      const user=i.options.getUser("user",true), role=i.options.getRole("role",true);
      const member=await i.guild.members.fetch(user.id).catch(()=>null), actor=await i.guild.members.fetch(i.user.id);
      const bot=i.guild.members.me;
      if(!member)return i.reply({content:"That member is not in this server.",ephemeral:true});
      if(role.id===i.guild.id||role.managed||role.position>=bot.roles.highest.position)return i.reply({content:"I cannot remove that role. Check that it is a normal role below my bot role.",ephemeral:true});
      if(i.user.id!==i.guild.ownerId && (actor.roles.highest.comparePositionTo(role)<=0 || member.roles.highest.comparePositionTo(actor.roles.highest)>=0))return i.reply({content:"You cannot manage that role or member because of role hierarchy.",ephemeral:true});
      if(!member.manageable)return i.reply({content:"I cannot manage that member because of role hierarchy.",ephemeral:true});
      if(!member.roles.cache.has(role.id))return i.reply({content:"That member does not have this role.",ephemeral:true});
      await member.roles.remove(role,"Role removed by "+i.user.tag);
      await logModeration(i,"Role removed",user.tag,"Removed role "+role.name);
      await i.reply({content:"Removed "+role+" from **"+user.tag+"**."});
    }
  }

];

module.exports = commands;
