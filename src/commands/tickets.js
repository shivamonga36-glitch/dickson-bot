const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, ChannelType, PermissionFlagsBits
} = require("discord.js");
const db = require("../lib/database");

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName("ticketpanel")
      .setDescription("Post a support ticket panel in a channel.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(option => option.setName("channel").setDescription("Where the ticket panel should appear").addChannelTypes(ChannelType.GuildText).setRequired(true)),
    async execute(interaction) {
      const channel = interaction.options.getChannel("channel", true);
      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle("🎫 Need help?")
        .setDescription("Press the button below to create a private support ticket. Please describe your issue once the channel opens.");
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("dickson:ticket:create").setLabel("Create ticket").setStyle(ButtonStyle.Primary).setEmoji("🎫")
      );
      await channel.send({ embeds: [embed], components: [row] });
      await interaction.reply({ content: "Ticket panel posted in " + channel + ".", ephemeral: true });
    }
  }
  ,
  {
    data: new SlashCommandBuilder()
      .setName("setticketrole")
      .setDescription("Choose the staff role that can view and close tickets.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addRoleOption(option => option.setName("role").setDescription("Support staff role").setRequired(true)),
    async execute(interaction) {
      const role=interaction.options.getRole("role",true);
      const actor=await interaction.guild.members.fetch(interaction.user.id);
      if(role.id === interaction.guild.id || role.managed || role.position >= interaction.guild.members.me.roles.highest.position || (interaction.user.id !== interaction.guild.ownerId && role.position >= actor.roles.highest.position)) return interaction.reply({content:"I cannot grant this role access. Choose a normal role below both your highest role and my bot role.",ephemeral:true});
      db.setTicketSupportRole(interaction.guildId,role.id);
      await interaction.reply({content:"Ticket support staff role set to "+role+". New tickets will be visible to this role.",ephemeral:true});
    }
  }

];
