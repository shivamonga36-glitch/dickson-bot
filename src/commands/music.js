const fs = require("node:fs");
const path = require("node:path");
const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const {
  createAudioPlayer, createAudioResource, joinVoiceChannel, entersState,
  VoiceConnectionStatus, AudioPlayerStatus, NoSubscriberBehavior, StreamType
} = require("@discordjs/voice");

const audioDirectory = path.resolve(process.cwd(), "audio");
const queues = new Map();
const pendingQueues = new Map();

function listTracks() {
  if (!fs.existsSync(audioDirectory)) return [];
  return fs.readdirSync(audioDirectory, { withFileTypes: true })
    .filter(entry => entry.isFile() && /\.(ogg|webm)$/i.test(entry.name))
    .map(entry => {
      const extension = path.extname(entry.name).toLowerCase();
      return {
        name: path.basename(entry.name, extension),
        filename: entry.name,
        path: path.join(audioDirectory, entry.name),
        inputType: extension === ".ogg" ? StreamType.OggOpus : StreamType.WebmOpus
      };
    });
}

function findTrack(query) {
  const normalized = query.trim().toLowerCase();
  const tracks = listTracks();
  return tracks.find(track => track.name.toLowerCase() === normalized || track.filename.toLowerCase() === normalized)
    || tracks.find(track => track.name.toLowerCase().includes(normalized))
    || null;
}

async function playNext(guildId) {
  const queue = queues.get(guildId);
  if (!queue || queue.loading) return;
  const track = queue.songs.shift();
  if (!track) {
    queue.current = null;
    queue.connection.destroy();
    queues.delete(guildId);
    return;
  }
  queue.loading = true;
  try {
    const resource = createAudioResource(fs.createReadStream(track.path), { inputType: track.inputType });
    queue.current = track;
    queue.player.play(resource);
  } catch (error) {
    queue.current = null;
    console.error("Music track failed:", error);
    await queue.textChannel.send({ content: "I could not play **" + track.name + "**. Check that it is a valid Opus audio file.", allowedMentions: { parse: [] } }).catch(() => {});
    queue.loading = false;
    return playNext(guildId);
  }
  queue.loading = false;
}

async function getOrCreateQueue(interaction) {
  const guild = interaction.guild;
  const member = await guild.members.fetch(interaction.user.id);
  const voiceChannel = member.voice.channel;
  if (!voiceChannel) throw new Error("Join a voice channel before using music commands.");
  const existing = queues.get(guild.id);
  if (existing) {
    if (existing.connection.joinConfig.channelId !== voiceChannel.id) throw new Error("Join the same voice channel as the bot to control its music.");
    existing.textChannel = interaction.channel;
    return existing;
  }
  let pending = pendingQueues.get(guild.id);
  if (!pending) {
    pending = (async () => {
      const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
      const connection = joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: guild.id,
        adapterCreator: guild.voiceAdapterCreator,
        selfDeaf: true
      });
      try {
        await entersState(connection, VoiceConnectionStatus.Ready, 20000);
      } catch (error) {
        connection.destroy();
        throw new Error("I could not connect to that voice channel. Check my Connect and Speak permissions.");
      }
      connection.subscribe(player);
      const queue = { player, connection, songs: [], current: null, textChannel: interaction.channel, loading: false };
      queues.set(guild.id, queue);
      player.on(AudioPlayerStatus.Idle, () => {
        if (queues.get(guild.id) !== queue) return;
        queue.current = null;
        if (queue.songs.length) void playNext(guild.id);
        else {
          queue.connection.destroy();
          queues.delete(guild.id);
        }
      });
      player.on("error", error => {
        if (queues.get(guild.id) !== queue) return;
        console.error("Music player error:", error);
        void queue.textChannel.send("A music track could not be decoded. Skipping it.").catch(() => {});
        queue.player.stop(true);
      });
      connection.on("error", error => console.error("Music voice connection error:", error));
      return queue;
    })();
    pendingQueues.set(guild.id, pending);
  }
  try {
    const queue = await pending;
    if (queue.connection.joinConfig.channelId !== voiceChannel.id) throw new Error("The bot is connecting to another voice channel. Join that channel and try again.");
    queue.textChannel = interaction.channel;
    return queue;
  } finally {
    if (pendingQueues.get(guild.id) === pending) pendingQueues.delete(guild.id);
  }
}

async function requireQueueVoiceChannel(interaction, queue) {
  const member = await interaction.guild.members.fetch(interaction.user.id);
  return queue.connection.joinConfig.channelId === member.voice.channelId;
}

function stopAll() {
  for (const queue of queues.values()) {
    queue.songs.length = 0;
    queue.player.stop(true);
    queue.connection.destroy();
  }
  queues.clear();
  pendingQueues.clear();
}

const commands = [
  {
    data: new SlashCommandBuilder().setName("play").setDescription("Play a track from the server's local audio library.")
      .addStringOption(o => o.setName("track").setDescription("Track name from the audio library").setMinLength(1).setMaxLength(100).setRequired(true)),
    async execute(i) {
      const track = findTrack(i.options.getString("track", true));
      if (!track) return i.reply({ content: "Track not found. Use /music-library to see the available local tracks.", ephemeral: true });
      try {
        const queue = await getOrCreateQueue(i);
        if (queue.songs.length >= 50) return i.reply({ content: "The queue is full (50 upcoming tracks).", ephemeral: true });
        queue.songs.push(track);
        if (!queue.current && queue.player.state.status === AudioPlayerStatus.Idle && !queue.loading) await playNext(i.guildId);
        await i.reply({ content: "🎵 Added **" + track.name + "** to the music queue.", allowedMentions: { parse: [] } });
      } catch (error) {
        await i.reply({ content: error.message || "I could not start music playback.", ephemeral: true });
      }
    }
  },
  {
    data: new SlashCommandBuilder().setName("music-library").setDescription("List tracks available in the local audio library."),
    async execute(i) {
      const tracks = listTracks();
      const list = tracks.slice(0, 20).map((track, index) => (index + 1) + ". " + track.name.slice(0, 70)).join("\n");
      await i.reply({ content: tracks.length ? "**Local music library**\n" + list + (tracks.length > 20 ? "\n…and " + (tracks.length - 20) + " more." : "") : "The audio library is empty. Add authorized .ogg Opus or .webm Opus files to the audio folder.", ephemeral: true, allowedMentions: { parse: [] } });
    }
  },
  {
    data: new SlashCommandBuilder().setName("skip").setDescription("Skip the currently playing track."),
    async execute(i) {
      const queue = queues.get(i.guildId);
      if (!queue || !queue.current) return i.reply({ content: "Nothing is playing right now.", ephemeral: true });
      if (!await requireQueueVoiceChannel(i, queue)) return i.reply({ content: "Join the bot's voice channel first.", ephemeral: true });
      await i.reply({ content: "⏭️ Skipped **" + queue.current.name + "**.", allowedMentions: { parse: [] } });
      queue.player.stop(true);
    }
  },
  {
    data: new SlashCommandBuilder().setName("pause").setDescription("Pause the current music track."),
    async execute(i) {
      const queue = queues.get(i.guildId);
      if (!queue || !queue.current) return i.reply({ content: "Nothing is playing right now.", ephemeral: true });
      if (!await requireQueueVoiceChannel(i, queue)) return i.reply({ content: "Join the bot's voice channel first.", ephemeral: true });
      if (!queue.player.pause()) return i.reply({ content: "Playback is already paused.", ephemeral: true });
      await i.reply({ content: "⏸️ Music paused." });
    }
  },
  {
    data: new SlashCommandBuilder().setName("resume").setDescription("Resume paused music."),
    async execute(i) {
      const queue = queues.get(i.guildId);
      if (!queue || !queue.current) return i.reply({ content: "Nothing is playing right now.", ephemeral: true });
      if (!await requireQueueVoiceChannel(i, queue)) return i.reply({ content: "Join the bot's voice channel first.", ephemeral: true });
      if (!queue.player.unpause()) return i.reply({ content: "Playback is not paused.", ephemeral: true });
      await i.reply({ content: "▶️ Music resumed." });
    }
  },
  {
    data: new SlashCommandBuilder().setName("queue").setDescription("Show the current track and upcoming music queue."),
    async execute(i) {
      const queue = queues.get(i.guildId);
      if (!queue || (!queue.current && !queue.songs.length)) return i.reply({ content: "The music queue is empty.", ephemeral: true });
      const upcoming = queue.songs.slice(0, 15).map((track, index) => (index + 1) + ". " + track.name).join("\n");
      const embed = new EmbedBuilder().setColor(0x5865F2).setTitle("🎶 Music queue")
        .setDescription("**Now playing:** " + (queue.current?.name || "Starting…") + (upcoming ? "\n\n**Up next**\n" + upcoming : "\n\nNo more tracks queued."));
      await i.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
    }
  },
  {
    data: new SlashCommandBuilder().setName("stop").setDescription("Clear the music queue and leave voice."),
    async execute(i) {
      const queue = queues.get(i.guildId);
      if (!queue) return i.reply({ content: "The music player is not active.", ephemeral: true });
      if (!await requireQueueVoiceChannel(i, queue)) return i.reply({ content: "Join the bot's voice channel first.", ephemeral: true });
      queue.songs.length = 0;
      queue.player.stop(true);
      queue.connection.destroy();
      queues.delete(i.guildId);
      await i.reply({ content: "⏹️ Music stopped and the queue was cleared." });
    }
  }
];

module.exports = { commands, stopAll, listTracks };
