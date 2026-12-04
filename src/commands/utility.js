const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require("discord.js");

module.exports = [
  {
    data: new SlashCommandBuilder().setName("ping").setDescription("Check Dickson Bot's response time."),
    async execute(interaction) {
      const sent = await interaction.reply({ content: "Checking…", fetchReply: true });
      const latency = sent.createdTimestamp - interaction.createdTimestamp;
      await interaction.editReply(`Pong! Round-trip: ${latency}ms · WebSocket: ${Math.round(interaction.client.ws.ping)}ms`);
    }
  },
  {
    data: new SlashCommandBuilder().setName("serverinfo").setDescription("Show information about this server."),
    async execute(interaction) {
      const guild = interaction.guild;
      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle(guild.name)
        .setThumbnail(guild.iconURL({ size: 256 }))
        .addFields(
          { name: "Members", value: String(guild.memberCount), inline: true },
          { name: "Created", value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true },
          { name: "Owner", value: `<@${guild.ownerId}>`, inline: true },
          { name: "Server ID", value: guild.id }
        )
        .setTimestamp();
      await interaction.reply({ embeds: [embed] });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("userinfo")
      .setDescription("Show information about a server member.")
      .addUserOption(option => option.setName("user").setDescription("Member to inspect").setRequired(false)),
    async execute(interaction) {
      const user = interaction.options.getUser("user") || interaction.user;
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle(user.tag)
        .setThumbnail(user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: "User ID", value: user.id },
          { name: "Created", value: `<t:${Math.floor(user.createdTimestamp / 1000)}:F>` },
          { name: "Joined", value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F>` : "Not in this server" }
        );
      await interaction.reply({ embeds: [embed] });
    }
  },
  {
    data: new SlashCommandBuilder()
      .setName("poll").setDescription("Create a simple yes/no poll.")
      .addStringOption(option => option.setName("question").setDescription("Poll question").setMaxLength(250).setRequired(true)),
    async execute(interaction) {
      const question = interaction.options.getString("question", true);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0x57F287).setTitle("📊 Community Poll").setDescription(question).setFooter({ text: `Started by ${interaction.user.tag}` })]
      });
      const message = await interaction.fetchReply();
      await message.react("👍");
      await message.react("👎");
    }
  }
  ,
  {
    data: new SlashCommandBuilder().setName("coinflip").setDescription("Flip a coin."),
    async execute(interaction) {
      const result = Math.random() < 0.5 ? "Heads" : "Tails";
      await interaction.reply({ content: "🪙 **" + result + "**!" });
    }
  },
  {
    data: new SlashCommandBuilder().setName("roll").setDescription("Roll a dice with a chosen number of sides.")
      .addIntegerOption(option => option.setName("sides").setDescription("Number of sides (2–100)").setMinValue(2).setMaxValue(100)),
    async execute(interaction) {
      const sides = interaction.options.getInteger("sides") || 6;
      const result = Math.floor(Math.random() * sides) + 1;
      await interaction.reply({ content: "🎲 You rolled **" + result + "** on a d" + sides + "." });
    }
  },
  {
    data: new SlashCommandBuilder().setName("8ball").setDescription("Ask the magic 8-ball a question.")
      .addStringOption(option => option.setName("question").setDescription("Your question").setMaxLength(250).setRequired(true)),
    async execute(interaction) {
      const answers = ["It is certain.", "Signs point to yes.", "Most likely.", "Ask again later.", "Cannot predict that right now.", "Don't count on it.", "Very unlikely.", "The outlook is good."];
      const answer = answers[Math.floor(Math.random() * answers.length)];
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle("🎱 Magic 8-Ball").setDescription("**Question:** " + interaction.options.getString("question", true) + "\n**Answer:** " + answer)] });
    }
  },
  {
    data: new SlashCommandBuilder().setName("rps").setDescription("Play rock-paper-scissors.")
      .addStringOption(option => option.setName("choice").setDescription("Your move").setRequired(true)
        .addChoices({ name: "Rock", value: "rock" }, { name: "Paper", value: "paper" }, { name: "Scissors", value: "scissors" })),
    async execute(interaction) {
      const player = interaction.options.getString("choice", true);
      const choices = ["rock", "paper", "scissors"];
      const bot = choices[Math.floor(Math.random() * choices.length)];
      const outcome = player === bot ? "It's a draw!" :
        ((player === "rock" && bot === "scissors") || (player === "paper" && bot === "rock") || (player === "scissors" && bot === "paper")) ? "You win!" : "I win!";
      await interaction.reply({ content: "You chose **" + player + "**. I chose **" + bot + "**. " + outcome });
    }
  }
];