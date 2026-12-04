const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, PermissionsBitField } = require("discord.js");
module.exports = [
 { data:new SlashCommandBuilder().setName("announce").setDescription("Post an announcement in a channel").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addChannelOption(o=>o.setName("channel").setDescription("Destination text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)).addStringOption(o=>o.setName("message").setDescription("Announcement text").setMaxLength(1900).setRequired(true)), async execute(i) {
   const channel=i.options.getChannel("channel",true);
   await channel.send({content:i.options.getString("message",true),allowedMentions:{parse:[]}});
   await i.reply({content:"Announcement posted in <#"+channel.id+">.",ephemeral:true});
 }},
 { data:new SlashCommandBuilder().setName("slowmode").setDescription("Set this channel's slowmode").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addIntegerOption(o=>o.setName("seconds").setDescription("Delay from 0 to 21600 seconds").setMinValue(0).setMaxValue(21600).setRequired(true)), async execute(i) {
   await i.channel.setRateLimitPerUser(i.options.getInteger("seconds",true),"Slowmode configured by "+i.user.tag);
   await i.reply({content:"Slowmode updated to "+i.options.getInteger("seconds")+" seconds.",ephemeral:true});
 }},
 { data:new SlashCommandBuilder().setName("lock").setDescription("Prevent @everyone from sending messages here").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels), async execute(i) {
   const everyone=i.guild.roles.everyone;
   await i.channel.permissionOverwrites.edit(everyone,{SendMessages:false},"Channel locked by "+i.user.tag);
   await i.reply({content:"🔒 This channel is locked for @everyone.",allowedMentions:{parse:[]}});
 }},
 { data:new SlashCommandBuilder().setName("unlock").setDescription("Restore @everyone's channel send permission").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels), async execute(i) {
   const everyone=i.guild.roles.everyone;
   await i.channel.permissionOverwrites.edit(everyone,{SendMessages:null},"Channel unlocked by "+i.user.tag);
   await i.reply({content:"🔓 This channel has been unlocked.",allowedMentions:{parse:[]}});
 }}
];
