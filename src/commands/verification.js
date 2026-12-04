const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const db = require("../lib/database");
module.exports = [
  { data: new SlashCommandBuilder().setName("setverification").setDescription("Choose the role members receive after verification.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .addRoleOption(o=>o.setName("role").setDescription("Verified member role").setRequired(true)),
    async execute(i) { const role=i.options.getRole("role",true), actor=await i.guild.members.fetch(i.user.id); const unsafe=[PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageEvents,PermissionFlagsBits.MuteMembers,PermissionFlagsBits.DeafenMembers,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.MentionEveryone]; if(role.id===i.guild.id||role.managed||role.position>=i.guild.members.me.roles.highest.position||role.permissions.any(unsafe)||(i.user.id!==i.guild.ownerId&&role.position>=actor.roles.highest.position))return i.reply({content:"I cannot assign that role. Choose a safe member role below both your highest role and my bot role.",ephemeral:true}); db.setVerificationRole(i.guildId,role.id); await i.reply({content:"Verified members will receive "+role+".",ephemeral:true}); }
  },
  { data: new SlashCommandBuilder().setName("verificationpanel").setDescription("Post a verification button panel.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(o=>o.setName("channel").setDescription("Panel channel").addChannelTypes(ChannelType.GuildText).setRequired(true)),
    async execute(i) { const channel=i.options.getChannel("channel",true); const embed=new EmbedBuilder().setColor(0x57F287).setTitle("🛡️ Server verification").setDescription("Press the button below to receive the verified member role and access the server."); const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("dickson:verify").setLabel("Verify me").setStyle(ButtonStyle.Success)); await channel.send({embeds:[embed],components:[row]}); await i.reply({content:"Verification panel posted in "+channel+".",ephemeral:true}); }
  }
];