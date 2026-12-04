# Dickson Bot

A modular, all-in-one Discord bot. This repository is being built in stages; only features listed as implemented below should be considered available.

## Current foundation
- Discord.js v14 slash-command bot
- SQLite persistence for warnings and basic guild settings
- Moderation: warn, warnings, timeout, kick, ban, purge
- Utility: ping, server info, user info, poll
- Permission checks, safe error handling, environment-based secrets

## Requirements
- Node.js 20.11.0 or newer
- A Discord application and bot token
- Message Content intent is not required for the current slash-command foundation

## Local setup
1. Copy `.env.example` to `.env`.
2. Fill in `DISCORD_TOKEN`, `CLIENT_ID`, and optionally `GUILD_ID`.
3. Run `npm install`.
4. Run `npm run deploy:commands` to register slash commands.
5. Run `npm start`.

Never commit your real `.env` file or share your bot token.

## Environment
- `DISCORD_TOKEN`: bot token (secret)
- `CLIENT_ID`: Discord application ID
- `GUILD_ID`: optional test server ID; when set, commands register to that server for faster development
- `DATABASE_PATH`: optional SQLite file path (defaults to `./data/dickson.sqlite`)
- `LOG_LEVEL`: optional logging level

## Hosting
Use a persistent Node.js worker on a host that supports long-running processes and persistent storage. The database must live on persistent storage. Set secrets as environment variables in the hosting dashboard, never in source code.

## Roadmap
Planned modules include welcome/goodbye, autoroles, tickets, leveling, economy, giveaways, automod, anti-raid safeguards, logging, reminders, custom commands, voice utilities, and an optional AI integration. These are not implemented yet.
