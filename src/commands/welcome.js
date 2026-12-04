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
   if(role.id===i.guild.id||role.managed||role.position>=i.guild.members.me.roles.highest.position) return i.reply({content:"I cannot assign that role. Move my bot role above it and choose a normal role.",ephemeral:true});
   db.setAutorole(i.guildId,role.id);
   await i.reply({content:"New members will receive <@&"+role.id+"> when they join.",ephemeral:true});
 }}
];
