const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require("discord.js");
const db = require("../lib/database");

async function canModerateVoiceMember(interaction, member) {
  if (member.id === interaction.guild.ownerId) return false;
  const actor = await interaction.guild.members.fetch(interaction.user.id);
  const bot = interaction.guild.members.me;
  if (!bot || member.roles.highest.comparePositionTo(bot.roles.highest) >= 0) return false;
  if (interaction.user.id !== interaction.guild.ownerId && member.roles.highest.comparePositionTo(actor.roles.highest) >= 0) return false;
  return true;
}
module.exports = [
  { data: new SlashCommandBuilder().setName("setvoicehub").setDescription("Set the join-to-create voice channel.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(o=>o.setName("channel").setDescription("Voice channel members will join to create rooms").addChannelTypes(ChannelType.GuildVoice).setRequired(true)),
    async execute(i) { const channel=i.options.getChannel("channel",true); db.setVoiceHub(i.guildId,channel.id); await i.reply({content:"Join-to-create is enabled for "+channel+".",ephemeral:true}); }
  },
  { data: new SlashCommandBuilder().setName("voice-mute").setDescription("Server-mute a member in voice chat.")
      .setDefaultMemberPermissions(PermissionFlagsBits.MuteMembers)
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)),
    async execute(i) { const user=i.options.getUser("user",true), member=await i.guild.members.fetch(user.id).catch(()=>null); if(!member?.voice.channel)return i.reply({content:"That member is not in a voice channel.",ephemeral:true}); if(!await canModerateVoiceMember(i,member))return i.reply({content:"I cannot moderate that member because of role hierarchy.",ephemeral:true}); await member.voice.setMute(true,"Voice mute by "+i.user.tag); await i.reply({content:"🔇 Server-muted **"+user.tag+"**."}); }
  },
  { data: new SlashCommandBuilder().setName("voice-deafen").setDescription("Server-deafen a member in voice chat.")
      .setDefaultMemberPermissions(PermissionFlagsBits.DeafenMembers)
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)),
    async execute(i) { const user=i.options.getUser("user",true), member=await i.guild.members.fetch(user.id).catch(()=>null); if(!member?.voice.channel)return i.reply({content:"That member is not in a voice channel.",ephemeral:true}); if(member.id===i.guild.ownerId || member.roles.highest.comparePositionTo(i.guild.members.me.roles.highest)>=0)return i.reply({content:"I cannot moderate that member because of role hierarchy.",ephemeral:true}); await member.voice.setDeaf(true,"Voice deafen by "+i.user.tag); await i.reply({content:"🔕 Server-deafened **"+user.tag+"**."}); }
  },
  { data: new SlashCommandBuilder().setName("voice-move").setDescription("Move a member to another voice channel.")
      .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true))
      .addChannelOption(o=>o.setName("channel").setDescription("Destination voice channel").addChannelTypes(ChannelType.GuildVoice,ChannelType.GuildStageVoice).setRequired(true)),
    async execute(i) { const user=i.options.getUser("user",true), member=await i.guild.members.fetch(user.id).catch(()=>null), channel=i.options.getChannel("channel",true); if(!member?.voice.channel)return i.reply({content:"That member is not in voice chat.",ephemeral:true}); if(!await canModerateVoiceMember(i,member))return i.reply({content:"You cannot move that member because of role hierarchy.",ephemeral:true}); await member.voice.setChannel(channel,"Moved by "+i.user.tag); await i.reply({content:"Moved **"+user.tag+"** to "+channel+"."}); }
  },
  { data: new SlashCommandBuilder().setName("voice-disconnect").setDescription("Disconnect a member from voice chat.")
      .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)),
    async execute(i) { const user=i.options.getUser("user",true), member=await i.guild.members.fetch(user.id).catch(()=>null); if(!member?.voice.channel)return i.reply({content:"That member is not in voice chat.",ephemeral:true}); if(!await canModerateVoiceMember(i,member))return i.reply({content:"You cannot disconnect that member because of role hierarchy.",ephemeral:true}); await member.voice.disconnect("Disconnected by "+i.user.tag); await i.reply({content:"Disconnected **"+user.tag+"** from voice chat."}); }
  }
];