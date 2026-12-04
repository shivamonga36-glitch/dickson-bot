# Dickson Bot

A modular, all-in-one Discord bot built with Discord.js v14 and SQLite. Features are added in stages; this README distinguishes the current foundation from planned work.

## Implemented

### Moderation
- `/warn` and `/warnings` with persistent SQLite records
- `/timeout`, `/kick`, and `/ban`
- `/purge` for recent messages
- Configurable burst anti-spam with `/antispam` (six messages in eight seconds can trigger a 60-second timeout)

### Community and economy
- XP earned from server messages with a per-member cooldown
- `/level` and `/leaderboard`
- `/daily`, `/work`, `/balance`, and `/pay` for a coin wallet and transfers
- `/shop`, `/buy`, and `/inventory` for collectible items

### Server tools
- `/setwelcome` for join messages
- `/setgoodbye` for departure messages
- `/setautorole` for new-member roles
- `/announce`, `/slowmode`, `/lock`, and `/unlock`
- `/setmodlog` to choose the moderation log channel

### Utilities
- `/ping`, `/serverinfo`, `/userinfo`, and `/poll`
- `/remindme` with persistent scheduled delivery
- `/giveaway start`, `/giveaway end`, and `/giveaway reroll` with persistent entries and scheduled endings
- `/custom-add`, `/custom-remove`, `/custom-list`, and `/custom` for server-defined slash replies
- `/coinflip`, `/roll`, `/8ball`, and `/rps`

## Requirements
- Node.js 20.11.0 or newer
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
Invite the bot with the permissions needed for the features you enable: View Channels, Send Messages, Embed Links, Read Message History, Manage Messages, Moderate Members, Kick Members, Ban Members, Manage Roles, and Manage Channels. Give it only the permissions it needs.

Enable the **Server Members Intent** in the Discord Developer Portal for autoroles and welcome events. Message Content intent is not currently required; XP counts message events without reading message text.

## Hosting notes
Use a persistent Node.js worker for a continuously online bot. SQLite data must be stored on a persistent disk. Configure `DISCORD_TOKEN`, `CLIENT_ID`, and optional `GUILD_ID` as environment variables. Do not place secrets in source code. A continuously running worker may require a paid hosting plan; do not deploy paid resources without reviewing the cost first.

## Planned
Advanced automod and anti-raid safeguards, voice tools, music, a web dashboard, and optional AI features are not implemented yet. The giveaway and custom-reply modules are now included.
