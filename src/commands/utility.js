const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, version: discordJsVersion } = require("discord.js");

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
    data: new SlashCommandBuilder().setName("serverstats").setDescription("Show detailed channel, role, and boost statistics."),
    async execute(interaction) {
      const guild = interaction.guild;
      await Promise.all([guild.channels.fetch().catch(() => {}), guild.roles.fetch().catch(() => {}), guild.emojis.fetch().catch(() => {}), guild.stickers.fetch().catch(() => {})]);
      const channels = [...guild.channels.cache.values()];
      const textCount = channels.filter(channel => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)).length;
      const voiceCount = channels.filter(channel => [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(channel.type)).length;
      const categoryCount = channels.filter(channel => channel.type === ChannelType.GuildCategory).length;
      const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("📊 " + guild.name + " · Server statistics");
      const icon = guild.iconURL({ size: 256 });
      if (icon) embed.setThumbnail(icon);
      embed.addFields(
          { name: "Members", value: String(guild.memberCount), inline: true },
          { name: "Roles", value: String(Math.max(0, guild.roles.cache.size - 1)), inline: true },
          { name: "Boosts", value: String(guild.premiumSubscriptionCount || 0), inline: true },
          { name: "Text channels", value: String(textCount), inline: true },
          { name: "Voice channels", value: String(voiceCount), inline: true },
          { name: "Categories", value: String(categoryCount), inline: true },
          { name: "Emojis", value: String(guild.emojis.cache.size), inline: true },
          { name: "Stickers", value: String(guild.stickers.cache.size), inline: true },
          { name: "Boost level", value: String(guild.premiumTier), inline: true }
        ).setFooter({ text: "Server ID: " + guild.id }).setTimestamp();
      await interaction.reply({ embeds: [embed] });
    }
  },
  {
    data: new SlashCommandBuilder().setName("botinfo").setDescription("Show Dickson Bot version and runtime information."),
    async execute(interaction) {
      const seconds = Math.floor(process.uptime());
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const uptime = [days ? days + "d" : null, hours ? hours + "h" : null, minutes ? minutes + "m" : null, (seconds % 60) + "s"].filter(Boolean).join(" ");
      const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("🤖 Dickson Bot")
        .setThumbnail(interaction.client.user.displayAvatarURL({ size: 256 }))
        .setDescription("An all-in-one Discord community assistant.")
        .addFields(
          { name: "Commands loaded", value: String(interaction.client.commands.size), inline: true },
          { name: "WebSocket ping", value: Math.round(interaction.client.ws.ping) + " ms", inline: true },
          { name: "Uptime", value: uptime, inline: true },
          { name: "Node.js", value: process.version, inline: true },
          { name: "Discord.js", value: discordJsVersion, inline: true }
        ).setTimestamp();
      await interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
  {
    data: new SlashCommandBuilder().setName("serverinfo").setDescription("Show information about this server."),
    async execute(interaction) {
      const guild = interaction.guild;
      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle(guild.name);
      const icon = guild.iconURL({ size: 256 });
      if (icon) embed.setThumbnail(icon);
      embed.addFields(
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
  ,
  {
    data: new SlashCommandBuilder().setName("avatar").setDescription("Show a member's profile picture.")
      .addUserOption(o=>o.setName("user").setDescription("Member").setRequired(false)),
    async execute(i) {
      const user=i.options.getUser("user")||i.user;
      const url=user.displayAvatarURL({size:1024,extension:"png"});
      await i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle(user.username+"’s avatar").setImage(url)]});
    }
  },
  {
    data: new SlashCommandBuilder().setName("roleinfo").setDescription("Show details about a server role.")
      .addRoleOption(o=>o.setName("role").setDescription("Role to inspect").setRequired(true)),
    async execute(i) {
      const role=i.options.getRole("role",true);
      const embed=new EmbedBuilder().setColor(role.color||0x5865F2).setTitle(role.name)
        .addFields(
          {name:"Role ID",value:role.id,inline:true},
          {name:"Position",value:String(role.position),inline:true},
          {name:"Members",value:String(role.members.size),inline:true},
          {name:"Mentionable",value:role.mentionable?"Yes":"No",inline:true},
          {name:"Managed",value:role.managed?"Yes":"No",inline:true},
          {name:"Created",value:"<t:"+Math.floor(role.createdTimestamp/1000)+":D>",inline:true}
        );
      await i.reply({embeds:[embed]});
    }
  },
  {
    data: new SlashCommandBuilder().setName("channelinfo").setDescription("Show details about a server channel.")
      .addChannelOption(o=>o.setName("channel").setDescription("Channel to inspect").setRequired(false)),
    async execute(i) {
      const channel=i.options.getChannel("channel")||i.channel;
      const embed=new EmbedBuilder().setColor(0x5865F2).setTitle("#"+channel.name)
        .addFields(
          {name:"Channel ID",value:channel.id,inline:true},
          {name:"Type",value:String(channel.type),inline:true},
          {name:"Created",value:"<t:"+Math.floor(channel.createdTimestamp/1000)+":D>",inline:true}
        );
      if(channel.topic)embed.addFields({name:"Topic",value:channel.topic.slice(0,1000)});
      if(typeof channel.rateLimitPerUser==="number")embed.addFields({name:"Slowmode",value:channel.rateLimitPerUser+" seconds",inline:true});
      await i.reply({embeds:[embed]});
    }
  },
  {
    data: new SlashCommandBuilder().setName("help").setDescription("Show Dickson Bot commands and feature groups.")
      .addStringOption(o=>o.setName("category").setDescription("Optional command group")
        .addChoices({name:"Moderation",value:"moderation"},{name:"Security",value:"security"},{name:"Server tools",value:"server"},{name:"Community & economy",value:"community"},{name:"Utilities",value:"utility"},{name:"Voice",value:"voice"},{name:"Music",value:"music"})),
    async execute(i) {
      const groups={
        moderation:["warn","warnings","clearwarnings","role-add","role-remove","timeout","kick","ban","unban","purge"],
        security:["setmodlog","antispam","antiraid","antinuke","security-status","automod"],
        server:["setwelcome","setgoodbye","setautorole","setverification","verificationpanel","announce","slowmode","lock","unlock","ticketpanel","setticketrole","remindme","giveaway","custom-add","custom-remove","custom-list","custom"],
        community:["level","leaderboard","coinleaderboard","daily","balance","work","pay","shop","buy","inventory"],
        utility:["ping","botinfo","serverinfo","serverstats","userinfo","poll","coinflip","roll","8ball","rps","avatar","roleinfo","channelinfo","embed","joke","quiz","help","ask"],
        voice:["setvoicehub","voice-mute","voice-deafen","voice-move","voice-disconnect"],
        music:["play","music-library","skip","pause","resume","queue","stop"]
      };
      const selected=i.options.getString("category");
      const keys=selected?[selected]:Object.keys(groups);
      const fields=keys.map(key=>({name:key[0].toUpperCase()+key.slice(1),value:groups[key].map(name=>{const command=i.client.commands.get(name);return command?"/"+name+" — "+command.data.description:"/"+name;}).join("\n").slice(0,1024)}));
      const embed=new EmbedBuilder().setColor(0x5865F2).setTitle("Dickson Bot Help").setDescription("Choose a command from the list below. Some features require server permissions and setup.").addFields(fields).setFooter({text:i.client.commands.size+" commands loaded"});
      await i.reply({embeds:[embed],ephemeral:true});
    }
  }

  ,
  {
    data: new SlashCommandBuilder().setName("embed").setDescription("Create a custom embed announcement.")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
      .addStringOption(o=>o.setName("title").setDescription("Embed title").setMaxLength(256).setRequired(true))
      .addStringOption(o=>o.setName("description").setDescription("Embed description").setMaxLength(3500).setRequired(true))
      .addStringOption(o=>o.setName("color").setDescription("Hex color such as #5865F2").setMaxLength(7))
      .addChannelOption(o=>o.setName("channel").setDescription("Destination text channel")),
    async execute(i) {
      const title=i.options.getString("title",true), description=i.options.getString("description",true);
      const colorText=i.options.getString("color")||"5865F2";
      const normalized=colorText.replace(/^#/,"");
      if(!/^[0-9a-fA-F]{6}$/.test(normalized))return i.reply({content:"Enter a valid six-digit hex color, such as #5865F2.",ephemeral:true});
      const channel=i.options.getChannel("channel")||i.channel;
      if(!channel.isTextBased()||!channel.guild)return i.reply({content:"Choose a server text channel.",ephemeral:true});
      const embed=new EmbedBuilder().setColor(parseInt(normalized,16)).setTitle(title).setDescription(description).setFooter({text:"Posted by "+i.user.tag}).setTimestamp();
      await channel.send({embeds:[embed],allowedMentions:{parse:[]}});
      await i.reply({content:"Custom embed posted in "+channel+".",ephemeral:true});
    }
  }

  ,
  {
    data: new SlashCommandBuilder().setName("joke").setDescription("Tell a clean, family-friendly joke."),
    async execute(i) {
      const jokes=[
        "Why did the computer go to the doctor? It had a virus.",
        "Why was the math book sad? It had too many problems.",
        "What do you call a sleeping dinosaur? A dino-snore.",
        "Why did the developer go broke? They used up all their cache.",
        "What do clouds wear under their clothes? Thunderwear.",
        "Why did the bicycle fall over? It was two-tired.",
        "What do you call cheese that is not yours? Nacho cheese.",
        "Why was the JavaScript developer calm? They knew how to handle promises."
      ];
      await i.reply({content:"😄 "+jokes[Math.floor(Math.random()*jokes.length)]});
    }
  },
  {
    data: new SlashCommandBuilder().setName("quiz").setDescription("Play a quick multiple-choice trivia question."),
    async execute(i) {
      const questions=[
        {q:"Which planet is known as the Red Planet?",a:["Venus","Mars","Jupiter","Mercury"],correct:1},
        {q:"What is the largest ocean on Earth?",a:["Atlantic","Indian","Pacific","Arctic"],correct:2},
        {q:"How many sides does a hexagon have?",a:["Five","Six","Seven","Eight"],correct:1},
        {q:"Which gas do plants absorb from the atmosphere?",a:["Oxygen","Nitrogen","Carbon dioxide","Helium"],correct:2},
        {q:"What is the capital city of Japan?",a:["Kyoto","Tokyo","Osaka","Sapporo"],correct:1},
        {q:"Which animal is the largest mammal?",a:["African elephant","Blue whale","Giraffe","Polar bear"],correct:1},
        {q:"How many bits are in one byte?",a:["4","8","16","32"],correct:1},
        {q:"Which instrument measures temperature?",a:["Barometer","Thermometer","Hygrometer","Compass"],correct:1}
      ];
      const question=questions[Math.floor(Math.random()*questions.length)];
      const row=new ActionRowBuilder().addComponents(question.a.map((answer,index)=>new ButtonBuilder().setCustomId("dickson:quiz:"+question.correct+":"+index).setLabel(answer).setStyle(ButtonStyle.Secondary)));
      await i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("🧠 Quick Quiz").setDescription(question.q)],components:[row]});
    }
  }

];