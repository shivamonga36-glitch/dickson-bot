const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const db = require("../lib/database");
module.exports = [
 { data:new SlashCommandBuilder().setName("setwelcome").setDescription("Set the channel for welcome messages").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName("channel").setDescription("Welcome channel").setRequired(true)), async execute(i) {
   const channel=i.options.getChannel("channel",true);
   if(!channel.isTextBased()||!channel.guild) return i.reply({content:"Choose a text channel in this server.",ephemeral:true});
   db.setWelcomeChannel(i.guildId,channel.id);
   await i.reply({content:"Welcome messages will be sent in <#"+channel.id+">.",ephemeral:true});
 }},
 { data:new SlashCommandBuilder().setName("setgoodbye").setDescription("Set the channel for member departure messages").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName("channel").setDescription("Goodbye channel").setRequired(true)), async execute(i) {
   const channel=i.options.getChannel("channel",true);
   if(!channel.isTextBased()||!channel.guild) return i.reply({content:"Choose a text channel in this server.",ephemeral:true});
   db.setGoodbyeChannel(i.guildId,channel.id);
   await i.reply({content:"Goodbye messages will be sent in <#"+channel.id+">.",ephemeral:true});
 }},
 { data:new SlashCommandBuilder().setName("setautorole").setDescription("Set the role automatically given to new members").setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles).addRoleOption(o=>o.setName("role").setDescription("Role to assign").setRequired(true)), async execute(i) {
   const role=i.options.getRole("role",true);
   const actor=await i.guild.members.fetch(i.user.id);\n   const unsafe=[PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageGuild,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.BanMembers,PermissionFlagsBits.KickMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.ManageWebhooks,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageEvents,PermissionFlagsBits.MuteMembers,PermissionFlagsBits.DeafenMembers,PermissionFlagsBits.MoveMembers,PermissionFlagsBits.MentionEveryone];\n   if(role.id===i.guild.id||role.managed||role.position>=i.guild.members.me.roles.highest.position||role.permissions.any(unsafe)||(i.user.id!==i.guild.ownerId&&role.position>=actor.roles.highest.position)) return i.reply({content:"I cannot assign that role. Choose a safe member role below both your highest role and my bot role.",ephemeral:true});
   db.setAutorole(i.guildId,role.id);
   await i.reply({content:"New members will receive <@&"+role.id+"> when they join.",ephemeral:true});
 }}
];
