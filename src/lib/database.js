const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");
const config = require("../config");

const filename = config.databasePath;
fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
const db = new Database(filename);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_warnings_guild_user ON warnings(guild_id, user_id);
  CREATE TABLE IF NOT EXISTS guild_settings (
    guild_id TEXT PRIMARY KEY,
    prefix TEXT NOT NULL DEFAULT '!',
    log_channel_id TEXT,
    welcome_channel_id TEXT,
    autorole_id TEXT,
    mod_log_channel_id TEXT,
    anti_spam_enabled INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS member_stats (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 0,
    coins INTEGER NOT NULL DEFAULT 0,
    last_daily TEXT,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_member_stats_xp ON member_stats(guild_id, xp DESC);
  CREATE TABLE IF NOT EXISTS tickets (channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT);
  CREATE INDEX IF NOT EXISTS idx_tickets_owner_status ON tickets(guild_id, owner_id, status);
  CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, user_id TEXT NOT NULL, message TEXT NOT NULL, due_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(due_at);
`);

// Keep databases created by earlier bot versions compatible with newer releases.
const settingColumns = new Set(db.prepare("PRAGMA table_info(guild_settings)").all().map(column => column.name));
for (const [name, definition] of [
  ["mod_log_channel_id", "TEXT"],
  ["anti_spam_enabled", "INTEGER NOT NULL DEFAULT 0"]
]) {
  if (!settingColumns.has(name)) db.exec(`ALTER TABLE guild_settings ADD COLUMN ${name} ${definition}`);
}

const ensureMember = db.prepare("INSERT OR IGNORE INTO member_stats (guild_id, user_id) VALUES (?, ?)");
const getMember = db.prepare("SELECT * FROM member_stats WHERE guild_id = ? AND user_id = ?");

module.exports = {
  addWarning(guildId, userId, moderatorId, reason) {
    return db.prepare("INSERT INTO warnings (guild_id,user_id,moderator_id,reason) VALUES (?,?,?,?)")
      .run(guildId, userId, moderatorId, reason).lastInsertRowid;
  },
  getWarnings(guildId, userId) {
    return db.prepare("SELECT id,moderator_id,reason,created_at FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 20")
      .all(guildId, userId);
  },
  clearWarnings(guildId, userId) {
    return db.prepare("DELETE FROM warnings WHERE guild_id=? AND user_id=?").run(guildId, userId).changes;
  },
  createReminder(guildId, channelId, userId, message, dueAt) {
    return db.prepare("INSERT INTO reminders (guild_id,channel_id,user_id,message,due_at) VALUES (?,?,?,?,?)")
      .run(guildId, channelId, userId, message, dueAt).lastInsertRowid;
  },
  getDueReminders(now) {
    return db.prepare("SELECT * FROM reminders WHERE due_at<=? ORDER BY due_at LIMIT 50").all(now);
  },
  deleteReminder(id) {
    db.prepare("DELETE FROM reminders WHERE id=?").run(id);
  },
  createTicket(guildId, channelId, ownerId) {
    db.prepare("INSERT INTO tickets (channel_id,guild_id,owner_id) VALUES (?,?,?)").run(channelId, guildId, ownerId);
  },
  getOpenTicket(guildId, ownerId) {
    return db.prepare("SELECT * FROM tickets WHERE guild_id=? AND owner_id=? AND status='open' ORDER BY created_at DESC LIMIT 1").get(guildId, ownerId) || null;
  },
  getTicket(channelId) {
    return db.prepare("SELECT * FROM tickets WHERE channel_id=?").get(channelId) || null;
  },
  closeTicket(channelId) {
    return db.prepare("UPDATE tickets SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE channel_id=? AND status='open'").run(channelId).changes > 0;
  },
  setWelcomeChannel(guildId, channelId) {
    db.prepare("INSERT INTO guild_settings (guild_id,welcome_channel_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET welcome_channel_id=excluded.welcome_channel_id")
      .run(guildId, channelId);
  },
  setAutorole(guildId, roleId) {
    db.prepare("INSERT INTO guild_settings (guild_id,autorole_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET autorole_id=excluded.autorole_id")
      .run(guildId, roleId);
  },
  setModLogChannel(guildId, channelId) {
    db.prepare("INSERT INTO guild_settings (guild_id,mod_log_channel_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET mod_log_channel_id=excluded.mod_log_channel_id")
      .run(guildId, channelId);
  },
  setAntiSpam(guildId, enabled) {
    db.prepare("INSERT INTO guild_settings (guild_id,anti_spam_enabled) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET anti_spam_enabled=excluded.anti_spam_enabled")
      .run(guildId, enabled ? 1 : 0);
  },
  getSettings(guildId) {
    return db.prepare("SELECT * FROM guild_settings WHERE guild_id=?").get(guildId) || null;
  },
  addXp(guildId, userId, amount) {
    ensureMember.run(guildId, userId);
    const previous = getMember.get(guildId, userId);
    const xp = previous.xp + amount;
    const level = Math.floor(0.1 * Math.sqrt(xp));
    db.prepare("UPDATE member_stats SET xp=?,level=? WHERE guild_id=? AND user_id=?")
      .run(xp, level, guildId, userId);
    return { xp, level, previousLevel: previous.level };
  },
  getMemberStats(guildId, userId) {
    ensureMember.run(guildId, userId);
    return getMember.get(guildId, userId);
  },
  getLeaderboard(guildId) {
    return db.prepare("SELECT user_id,xp,level,coins FROM member_stats WHERE guild_id=? ORDER BY xp DESC LIMIT 10")
      .all(guildId);
  },
  claimDaily(guildId, userId, now, reward) {
    ensureMember.run(guildId, userId);
    const previous = getMember.get(guildId, userId);
    if (previous.last_daily) {
      const remaining = 86400000 - (Date.now() - new Date(previous.last_daily).getTime());
      if (remaining > 0) return { claimed: false, remaining };
    }
    db.prepare("UPDATE member_stats SET coins=coins+?,last_daily=? WHERE guild_id=? AND user_id=?")
      .run(reward, now, guildId, userId);
    return { claimed: true, reward, balance: previous.coins + reward };
  },
  close() {
    if (db.open) db.close();
  }
};
