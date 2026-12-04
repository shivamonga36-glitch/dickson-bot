require("dotenv").config();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

module.exports = {
  token: () => required("DISCORD_TOKEN"),
  clientId: () => required("CLIENT_ID"),
  guildId: process.env.GUILD_ID || null,
  databasePath: process.env.DATABASE_PATH || "./data/dickson.sqlite",
  logLevel: process.env.LOG_LEVEL || "info"
};
