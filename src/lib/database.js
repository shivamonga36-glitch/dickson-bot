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
    goodbye_channel_id TEXT,
    voice_hub_channel_id TEXT,
    verification_role_id TEXT,
    ticket_support_role_id TEXT,
    autorole_id TEXT,
    mod_log_channel_id TEXT,
    anti_spam_enabled INTEGER NOT NULL DEFAULT 0,
    anti_raid_enabled INTEGER NOT NULL DEFAULT 0,
    anti_nuke_enabled INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS member_stats (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 0,
    coins INTEGER NOT NULL DEFAULT 0,
    last_daily TEXT,
    last_work TEXT,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_member_stats_xp ON member_stats(guild_id, xp DESC);
  CREATE TABLE IF NOT EXISTS tickets (channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed_at TEXT);
  CREATE INDEX IF NOT EXISTS idx_tickets_owner_status ON tickets(guild_id, owner_id, status);
  CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, user_id TEXT NOT NULL, message TEXT NOT NULL, due_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(due_at);
  CREATE TABLE IF NOT EXISTS giveaways (
    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
    message_id TEXT, prize TEXT NOT NULL, host_id TEXT NOT NULL, winners INTEGER NOT NULL DEFAULT 1,
    ends_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_giveaways_active ON giveaways(status, ends_at);
  CREATE TABLE IF NOT EXISTS giveaway_entries (
    giveaway_id INTEGER NOT NULL, user_id TEXT NOT NULL,
    PRIMARY KEY (giveaway_id, user_id),
    FOREIGN KEY (giveaway_id) REFERENCES giveaways(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS giveaway_winners (
    giveaway_id INTEGER NOT NULL, user_id TEXT NOT NULL, selected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (giveaway_id, user_id),
    FOREIGN KEY (giveaway_id) REFERENCES giveaways(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS temporary_voice_rooms (channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, owner_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS inventory (guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item_key TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (guild_id,user_id,item_key));
  CREATE TABLE IF NOT EXISTS custom_replies (
    guild_id TEXT NOT NULL, trigger TEXT NOT NULL, response TEXT NOT NULL,
    created_by TEXT NOT NULL, PRIMARY KEY (guild_id, trigger)
  );
`);

// Keep databases created by earlier bot versions compatible with newer releases.
const settingColumns = new Set(db.prepare("PRAGMA table_info(guild_settings)").all().map(column => column.name));
for (const [name, definition] of [
  ["log_channel_id", "TEXT"],
  ["welcome_channel_id", "TEXT"],
  ["mod_log_channel_id", "TEXT"],
  ["anti_spam_enabled", "INTEGER NOT NULL DEFAULT 0"],
  ["autorole_id", "TEXT"],
  ["goodbye_channel_id", "TEXT"],
  ["voice_hub_channel_id", "TEXT"],
  ["anti_raid_enabled", "INTEGER NOT NULL DEFAULT 0"],
  ["verification_role_id", "TEXT"],
  ["ticket_support_role_id", "TEXT"],
  ["anti_nuke_enabled", "INTEGER NOT NULL DEFAULT 0"]
]) {
  if (!settingColumns.has(name)) db.exec(`ALTER TABLE guild_settings ADD COLUMN ${name} ${definition}`);
}

// Enforce one open support ticket per member, including concurrent button clicks.
// Close older duplicates before creating the partial unique index when upgrading existing databases.
db.exec(`UPDATE tickets SET status='closed', closed_at=COALESCE(closed_at, CURRENT_TIMESTAMP)
  WHERE status='open' AND rowid NOT IN (
    SELECT MAX(rowid) FROM tickets WHERE status='open' GROUP BY guild_id, owner_id
  );
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_ticket_per_owner
  ON tickets(guild_id, owner_id) WHERE status='open';`);

const reminderColumns = new Set(db.prepare("PRAGMA table_info(reminders)").all().map(column => column.name));
if (!reminderColumns.has("attempts")) db.exec("ALTER TABLE reminders ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");

const memberColumns = new Set(db.prepare("PRAGMA table_info(member_stats)").all().map(column => column.name));
if (!memberColumns.has("last_work")) db.exec("ALTER TABLE member_stats ADD COLUMN last_work TEXT");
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
  failReminder(id) {
    const update = db.prepare("UPDATE reminders SET attempts=attempts+1 WHERE id=?").run(id);
    if (!update.changes) return false;
    const row = db.prepare("SELECT attempts FROM reminders WHERE id=?").get(id);
    if (row && row.attempts >= 5) {
      db.prepare("DELETE FROM reminders WHERE id=?").run(id);
      return true;
    }
    return false;
  },
  createGiveaway(guildId, channelId, prize, hostId, winners, endsAt) {
    return db.prepare("INSERT INTO giveaways (guild_id,channel_id,prize,host_id,winners,ends_at) VALUES (?,?,?,?,?,?)")
      .run(guildId, channelId, prize, hostId, winners, endsAt).lastInsertRowid;
  },
  deleteGiveaway(id) { return db.prepare("DELETE FROM giveaways WHERE id=? AND status='active'").run(id).changes > 0; },
  setGiveawayMessage(id, messageId) { db.prepare("UPDATE giveaways SET message_id=? WHERE id=?").run(messageId, id); },
  getGiveaway(id) { return db.prepare("SELECT * FROM giveaways WHERE id=?").get(id) || null; },
  getActiveGiveaways() { return db.prepare("SELECT * FROM giveaways WHERE status='active' ORDER BY ends_at").all(); },
  getDueGiveaways(now) { return db.prepare("SELECT * FROM giveaways WHERE status='active' AND ends_at<=? ORDER BY ends_at LIMIT 25").all(now); },
  enterGiveaway(id, userId) {
    return db.prepare("INSERT OR IGNORE INTO giveaway_entries (giveaway_id,user_id) VALUES (?,?)").run(id, userId).changes > 0;
  },
  leaveGiveaway(id, userId) { return db.prepare("DELETE FROM giveaway_entries WHERE giveaway_id=? AND user_id=?").run(id, userId).changes > 0; },
  getGiveawayEntries(id) { return db.prepare("SELECT user_id FROM giveaway_entries WHERE giveaway_id=?").all(id).map(row => row.user_id); },
  getGiveawayWinners(id) { return db.prepare("SELECT user_id FROM giveaway_winners WHERE giveaway_id=? ORDER BY selected_at").all(id).map(row => row.user_id); },
  saveGiveawayWinners(id, winners) {
    const save = db.transaction(() => {
      const insertWinner = db.prepare("INSERT OR IGNORE INTO giveaway_winners (giveaway_id,user_id) VALUES (?,?)");
      for (const userId of winners) insertWinner.run(id, userId);
      return db.prepare("SELECT user_id FROM giveaway_winners WHERE giveaway_id=? ORDER BY selected_at").all(id).map(row => row.user_id);
    });
    return save();
  },
  addGiveawayWinner(id, userId) { return db.prepare("INSERT OR IGNORE INTO giveaway_winners (giveaway_id,user_id) VALUES (?,?)").run(id, userId).changes > 0; },
  claimGiveawayFinish(id) { return db.prepare("UPDATE giveaways SET status='finishing' WHERE id=? AND status='active'").run(id).changes > 0; },
  restoreGiveaway(id) { db.prepare("UPDATE giveaways SET status='active' WHERE id=? AND status='finishing'").run(id); },
  finishGiveaway(id) { return db.prepare("UPDATE giveaways SET status='ended' WHERE id=? AND status='finishing'").run(id).changes > 0; },
  recoverFinishingGiveaways() { return db.prepare("UPDATE giveaways SET status='active' WHERE status='finishing'").run().changes; },
  addCustomReply(guildId, trigger, response, userId) {
    db.prepare("INSERT INTO custom_replies (guild_id,trigger,response,created_by) VALUES (?,?,?,?) ON CONFLICT(guild_id,trigger) DO UPDATE SET response=excluded.response,created_by=excluded.created_by")
      .run(guildId, trigger.toLowerCase(), response, userId);
  },
  removeCustomReply(guildId, trigger) { return db.prepare("DELETE FROM custom_replies WHERE guild_id=? AND trigger=?").run(guildId, trigger.toLowerCase()).changes > 0; },
  getCustomReply(guildId, trigger) { return db.prepare("SELECT response FROM custom_replies WHERE guild_id=? AND trigger=?").get(guildId, trigger.toLowerCase())?.response || null; },
  listCustomReplies(guildId) { return db.prepare("SELECT trigger FROM custom_replies WHERE guild_id=? ORDER BY trigger").all(guildId).map(row => row.trigger); },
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
  setDashboardSettings(guildId, settings) {
    const save = db.transaction(() => {
      const update = db.prepare("INSERT INTO guild_settings (guild_id,welcome_channel_id,goodbye_channel_id,mod_log_channel_id,voice_hub_channel_id,verification_role_id,ticket_support_role_id,anti_spam_enabled,anti_raid_enabled,anti_nuke_enabled) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET welcome_channel_id=excluded.welcome_channel_id,goodbye_channel_id=excluded.goodbye_channel_id,mod_log_channel_id=excluded.mod_log_channel_id,voice_hub_channel_id=excluded.voice_hub_channel_id,verification_role_id=excluded.verification_role_id,ticket_support_role_id=excluded.ticket_support_role_id,anti_spam_enabled=excluded.anti_spam_enabled,anti_raid_enabled=excluded.anti_raid_enabled,anti_nuke_enabled=excluded.anti_nuke_enabled");
      update.run(guildId,settings.welcomeChannelId,settings.goodbyeChannelId,settings.modLogChannelId,settings.voiceHubChannelId,settings.verificationRoleId,settings.ticketRoleId,settings.antiSpam?1:0,settings.antiRaid?1:0,settings.antiNuke?1:0);
    });
    save();
  },
  setTicketSupportRole(guildId, roleId) {
    db.prepare("INSERT INTO guild_settings (guild_id,ticket_support_role_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET ticket_support_role_id=excluded.ticket_support_role_id").run(guildId, roleId);
  },
  setVerificationRole(guildId, roleId) {
    db.prepare("INSERT INTO guild_settings (guild_id,verification_role_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET verification_role_id=excluded.verification_role_id").run(guildId, roleId);
  },
  setVoiceHub(guildId, channelId) {
    db.prepare("INSERT INTO guild_settings (guild_id,voice_hub_channel_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET voice_hub_channel_id=excluded.voice_hub_channel_id").run(guildId, channelId);
  },
  addTemporaryVoiceRoom(guildId, channelId, ownerId) { db.prepare("INSERT INTO temporary_voice_rooms (channel_id,guild_id,owner_id) VALUES (?,?,?)").run(channelId, guildId, ownerId); },
  getTemporaryVoiceRoom(channelId) { return db.prepare("SELECT * FROM temporary_voice_rooms WHERE channel_id=?").get(channelId) || null; },
  removeTemporaryVoiceRoom(channelId) { db.prepare("DELETE FROM temporary_voice_rooms WHERE channel_id=?").run(channelId); },
  listTemporaryVoiceRooms(guildId) { return db.prepare("SELECT channel_id FROM temporary_voice_rooms WHERE guild_id=?").all(guildId).map(row => row.channel_id); },
  setGoodbyeChannel(guildId, channelId) {
    db.prepare("INSERT INTO guild_settings (guild_id,goodbye_channel_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET goodbye_channel_id=excluded.goodbye_channel_id").run(guildId, channelId);
  },
  setAutorole(guildId, roleId) {
    db.prepare("INSERT INTO guild_settings (guild_id,autorole_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET autorole_id=excluded.autorole_id")
      .run(guildId, roleId);
  },
  setModLogChannel(guildId, channelId) {
    db.prepare("INSERT INTO guild_settings (guild_id,mod_log_channel_id) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET mod_log_channel_id=excluded.mod_log_channel_id")
      .run(guildId, channelId);
  },
  setAntiNuke(guildId, enabled) {
    db.prepare("INSERT INTO guild_settings (guild_id,anti_nuke_enabled) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET anti_nuke_enabled=excluded.anti_nuke_enabled").run(guildId, enabled ? 1 : 0);
  },
  setAntiRaid(guildId, enabled) {
    db.prepare("INSERT INTO guild_settings (guild_id,anti_raid_enabled) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET anti_raid_enabled=excluded.anti_raid_enabled").run(guildId, enabled ? 1 : 0);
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
  claimWork(guildId, userId, now, reward) {
    ensureMember.run(guildId, userId);
    const member = getMember.get(guildId, userId);
    const nowMs = new Date(now).getTime();
    if (!Number.isFinite(nowMs)) throw new TypeError("Invalid work reward timestamp");
    const remaining = member.last_work ? 3600000 - (nowMs - new Date(member.last_work).getTime()) : 0;
    if (remaining > 0) return { claimed: false, remaining };
    db.prepare("UPDATE member_stats SET coins=coins+?,last_work=? WHERE guild_id=? AND user_id=?").run(reward, now, guildId, userId);
    return { claimed: true, reward, balance: member.coins + reward };
  },
  transferCoins(guildId, fromId, toId, amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: "amount" };
    if (fromId === toId) return { ok: false, reason: "self" };
    ensureMember.run(guildId, fromId); ensureMember.run(guildId, toId);
    const transfer = db.transaction(() => {
      const sender = getMember.get(guildId, fromId);
      if (sender.coins < amount) return false;
      db.prepare("UPDATE member_stats SET coins=coins-? WHERE guild_id=? AND user_id=?").run(amount, guildId, fromId);
      db.prepare("UPDATE member_stats SET coins=coins+? WHERE guild_id=? AND user_id=?").run(amount, guildId, toId);
      return true;
    });
    return transfer() ? { ok: true } : { ok: false, reason: "funds" };
  },
  buyInventoryItem(guildId, userId, itemKey, cost) {
    if (!Number.isSafeInteger(cost) || cost < 0 || typeof itemKey !== "string" || !/^[a-z0-9_-]{1,40}$/.test(itemKey)) return false;
    ensureMember.run(guildId, userId);
    const buy = db.transaction(() => {
      const member = getMember.get(guildId, userId);
      if (member.coins < cost) return false;
      db.prepare("UPDATE member_stats SET coins=coins-? WHERE guild_id=? AND user_id=?").run(cost, guildId, userId);
      db.prepare("INSERT INTO inventory (guild_id,user_id,item_key,quantity) VALUES (?,?,?,1) ON CONFLICT(guild_id,user_id,item_key) DO UPDATE SET quantity=quantity+1").run(guildId, userId, itemKey);
      return true;
    });
    return buy();
  },
  getInventory(guildId, userId) { return db.prepare("SELECT item_key,quantity FROM inventory WHERE guild_id=? AND user_id=? ORDER BY item_key").all(guildId, userId); },
  getCoinLeaderboard(guildId) {
    return db.prepare("SELECT user_id,coins,xp,level FROM member_stats WHERE guild_id=? ORDER BY coins DESC LIMIT 10").all(guildId);
  },
  getLeaderboard(guildId) {
    return db.prepare("SELECT user_id,xp,level,coins FROM member_stats WHERE guild_id=? ORDER BY xp DESC LIMIT 10")
      .all(guildId);
  },
  claimDaily(guildId, userId, now, reward) {
    ensureMember.run(guildId, userId);
    const previous = getMember.get(guildId, userId);
    const nowMs = new Date(now).getTime();
    if (!Number.isFinite(nowMs)) throw new TypeError("Invalid daily reward timestamp");
    if (previous.last_daily) {
      const remaining = 86400000 - (nowMs - new Date(previous.last_daily).getTime());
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
