# Dickson Bot

A modular, all-in-one Discord bot built with Discord.js v14 and SQLite. Features are added in stages; this README distinguishes the current foundation from planned work.

## Implemented

### Moderation
- `/warn`, `/warnings`, and `/clearwarnings` with persistent SQLite records
- `/unban`, `/timeout`, `/kick`, and `/ban`
- `/role-add` and `/role-remove` with role-hierarchy safeguards
- `/purge` for recent messages
- Configurable burst anti-spam with `/antispam` (six messages in eight seconds can trigger a 60-second timeout)
- Join-burst raid alerts with `/antiraid` (alerts moderators; does not automatically punish new members)
- Destructive audit-log burst alerts with `/antinuke` (detection and notification only)
- `/security-status` to review configured protections and the moderation log destination

### Community and economy
- XP earned from server messages with a per-member cooldown
- `/level`, `/leaderboard`, and `/coinleaderboard`
- `/daily`, `/work`, `/balance`, and `/pay` for a coin wallet and transfers
- `/shop`, `/buy`, and `/inventory` for collectible items

### Server tools
- `/setwelcome` for join messages
- `/setgoodbye` for departure messages
- Button-based member verification with `/setverification` and `/verificationpanel`
- Private support tickets with configurable staff access via `/setticketrole`, one-open-ticket-per-member protection, and stale-channel cleanup
- Join-to-create voice rooms with `/setvoicehub`
- Voice moderation: `/voice-mute`, `/voice-deafen`, `/voice-move`, and `/voice-disconnect`, with actor and bot role-hierarchy checks
- Native Discord AutoMod setup with `/automod setup`, `/automod status`, and `/automod disable`
- `/setautorole` for new-member roles
- `/announce`, `/slowmode`, `/lock`, and `/unlock`
- `/setmodlog` to choose the moderation log channel

### Utilities
- `/ping`, `/botinfo`, `/serverinfo`, `/serverstats`, `/userinfo`, `/avatar`, `/roleinfo`, `/channelinfo`, and `/poll`
- `/embed` for custom announcement embeds
- `/joke` and `/quiz` for clean jokes and trivia
- `/remindme` with persistent scheduled delivery
- `/giveaway start`, `/giveaway end`, and `/giveaway reroll` with persistent entries, saved winner draws, previous-winner exclusion, failed-post cleanup, and restart recovery
- `/custom-add`, `/custom-remove`, `/custom-list`, and `/custom` for server-defined slash replies
- `/coinflip`, `/roll`, `/8ball`, and `/rps`
- `/ask` for optional AI-powered answers when `OPENAI_API_KEY` is configured; questions are sent to the configured OpenAI API
- Local music library commands: `/music-library`, `/play`, `/queue`, `/skip`, `/pause`, `/resume`, and `/stop`
- Optional OAuth-protected web dashboard for welcome, moderation-log, voice-room, verification-role, ticket-role, anti-spam, anti-raid, and anti-nuke settings

## Requirements
- Node.js 22.12.0 or newer
- A Discord application and bot token
- SQLite-compatible persistent storage

## Local setup
1. Copy `.env.example` to `.env`.
2. Set `DISCORD_TOKEN` and `CLIENT_ID`. Optionally set `GUILD_ID` for fast test-server command registration.
3. Run `npm install`.
4. Run `npm run deploy:commands`.
5. Run `npm start`.

Never commit `.env` or share your bot token. Store secrets only in your hosting provider's environment-variable settings.

## Discord permissions and intents
Invite the bot with only the permissions needed for enabled features: View Channels, Send Messages, Embed Links, Read Message History, Add Reactions, Manage Messages, Moderate Members, Kick Members, Ban Members, Manage Roles, Manage Channels, Manage Server, View Audit Log, Mute Members, Deafen Members, Move Members, Connect, and Speak. Give it only the permissions it needs.

Enable the **Server Members Intent** in the Discord Developer Portal for autoroles, verification and welcome events. Voice State events are enabled by the bot in code. Grant **View Audit Log** if you enable `/antinuke`. Message Content intent is not currently required; XP and burst anti-spam count message events without reading message text.

## Checks
Run `npm run check` for JavaScript syntax validation and `npm test` for database migration, persistence, and slash-command registration tests.

## Hosting notes
Use a persistent Node.js worker for a continuously online bot. SQLite data must be stored on a persistent disk. Configure `DISCORD_TOKEN`, `CLIENT_ID`, and optional `GUILD_ID` as environment variables. Do not place secrets in source code. A continuously running worker may require a paid hosting plan; do not deploy paid resources without reviewing the cost first.

## Important configuration notes
- Music playback uses a local audio library only. Add audio you own or are licensed to use as `.ogg` Opus or `.webm` Opus files in the `audio/` folder. No external music streaming or downloading is included.
- To enable the dashboard, set `DASHBOARD_ENABLED=true`, `DASHBOARD_BASE_URL`, `DISCORD_CLIENT_SECRET`, and a random `SESSION_SECRET` (at least 32 characters). Add the exact callback URL `https://your-domain/auth/callback` to the Discord application OAuth2 redirect list.
- Set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` to enable `/ask`.
- Anti-raid and anti-nuke currently detect suspicious bursts and alert moderators; they do not automatically ban, kick, or strip permissions. Advanced response automation remains planned.
