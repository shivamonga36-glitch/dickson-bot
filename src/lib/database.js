const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");
const config = require("../config");
const filename = config.databasePath;
fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
const db = new Database(filename);
db.pragma("journal_mode = WAL");
db.exec("CREATE TABLE IF NOT EXISTS warnings (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, moderator_id TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP); CREATE INDEX IF NOT EXISTS idx_warnings_guild_user ON warnings(guild_id, user_id); CREATE TABLE IF NOT EXISTS guild_settings (guild_id TEXT PRIMARY KEY, prefix TEXT NOT NULL DEFAULT '!', log_channel_id TEXT, welcome_channel_id TEXT, autorole_id TEXT); CREATE TABLE IF NOT EXISTS member_stats (guild_id TEXT NOT NULL, user_id TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, level INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, last_daily TEXT, PRIMARY KEY (guild_id, user_id)); CREATE INDEX IF NOT EXISTS idx_member_stats_xp ON member_stats(guild_id, xp DESC);");
const ensure = db.prepare("INSERT OR IGNORE INTO member_stats (guild_id, user_id) VALUES (?, ?)");
const get = db.prepare("SELECT * FROM member_stats WHERE guild_id = ? AND user_id = ?");
module.exports = {
 addWarning(g,u,m,r) { return db.prepare("INSERT INTO warnings (guild_id,user_id,moderator_id,reason) VALUES (?,?,?,?)").run(g,u,m,r).lastInsertRowid; },
 getWarnings(g,u) { return db.prepare("SELECT id,moderator_id,reason,created_at FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 20").all(g,u); },
 setWelcomeChannel(g,c) { db.prepare("INSERT INTO guild_settings (guild_id,welcome_channel_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET welcome_channel_id=excluded.welcome_channel_id").run(g,c); },
 setAutorole(g,r) { db.prepare("INSERT INTO guild_settings (guild_id,autorole_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET autorole_id=excluded.autorole_id").run(g,r); },
 getSettings(g) { return db.prepare("SELECT * FROM guild_settings WHERE guild_id=?").get(g) || null; },
 addXp(g,u,n) { ensure.run(g,u); const old=get.get(g,u); const xp=old.xp+n; const level=Math.floor(0.1*Math.sqrt(xp)); db.prepare("UPDATE member_stats SET xp=?,level=? WHERE guild_id=? AND user_id=?").run(xp,level,g,u); return {xp,level,previousLevel:old.level}; },
 getMemberStats(g,u) { ensure.run(g,u); return get.get(g,u); },
 getLeaderboard(g) { return db.prepare("SELECT user_id,xp,level,coins FROM member_stats WHERE guild_id=? ORDER BY xp DESC LIMIT 10").all(g); },
 claimDaily(g,u,now,reward) { ensure.run(g,u); const old=get.get(g,u); if(old.last_daily) { const remaining=86400000-(Date.now()-new Date(old.last_daily).getTime()); if(remaining>0) return {claimed:false,remaining}; } db.prepare("UPDATE member_stats SET coins=coins+?,last_daily=? WHERE guild_id=? AND user_id=?").run(reward,now,g,u); return {claimed:true,reward,balance:old.coins+reward}; },
 close() { db.close(); }
};
