const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dickson-bot-test-"));
process.env.DATABASE_PATH = path.join(directory, "test.sqlite");
const db = require("../src/lib/database");
test("daily and work rewards enforce cooldowns", () => {
  const now = new Date().toISOString();
  const daily = db.claimDaily("g1", "u1", now, 100);
  assert.equal(daily.claimed, true);
  assert.equal(db.claimDaily("g1", "u1", now, 100).claimed, false);
  const work = db.claimWork("g1", "u1", now, 75);
  assert.equal(work.claimed, true);
  assert.equal(db.claimWork("g1", "u1", now, 75).claimed, false);
});
test("daily and work cooldowns use the supplied clock", () => {
  const start = "2025-01-01T00:00:00.000Z";
  const halfDay = "2025-01-01T12:00:00.000Z";
  const halfHour = "2025-01-01T00:30:00.000Z";
  const nextDay = "2025-01-02T00:00:01.000Z";
  assert.equal(db.claimDaily("clock-guild", "clock-user", start, 100).claimed, true);
  const dailyWait = db.claimDaily("clock-guild", "clock-user", halfDay, 100);
  assert.equal(dailyWait.claimed, false);
  assert.equal(dailyWait.remaining, 43200000);
  assert.equal(db.claimDaily("clock-guild", "clock-user", nextDay, 100).claimed, true);

  assert.equal(db.claimWork("clock-guild", "worker", start, 75).claimed, true);
  const workWait = db.claimWork("clock-guild", "worker", halfHour, 75);
  assert.equal(workWait.claimed, false);
  assert.equal(workWait.remaining, 1800000);
  assert.equal(db.claimWork("clock-guild", "worker", "2025-01-01T01:00:01.000Z", 75).claimed, true);
  assert.throws(() => db.claimDaily("clock-guild", "clock-user", "not-a-date", 100), /Invalid daily reward timestamp/);
});

test("dashboard settings are saved together", () => {
  db.setDashboardSettings("dashboard-guild", {
    welcomeChannelId: "welcome-channel",
    goodbyeChannelId: "goodbye-channel",
    modLogChannelId: "log-channel",
    voiceHubChannelId: "voice-channel",
    verificationRoleId: "verified-role",
    ticketRoleId: "support-role",
    antiSpam: true,
    antiRaid: false,
    antiNuke: true
  });
  const settings = db.getSettings("dashboard-guild");
  assert.equal(settings.welcome_channel_id, "welcome-channel");
  assert.equal(settings.goodbye_channel_id, "goodbye-channel");
  assert.equal(settings.mod_log_channel_id, "log-channel");
  assert.equal(settings.voice_hub_channel_id, "voice-channel");
  assert.equal(settings.verification_role_id, "verified-role");
  assert.equal(settings.ticket_support_role_id, "support-role");
  assert.equal(settings.anti_spam_enabled, 1);
  assert.equal(settings.anti_raid_enabled, 0);
  assert.equal(settings.anti_nuke_enabled, 1);
  assert.throws(() => db.setDashboardSettings("dashboard-guild", {
    welcomeChannelId: Symbol("invalid SQLite binding"),
    goodbyeChannelId: null, modLogChannelId: null, voiceHubChannelId: null,
    verificationRoleId: null, ticketRoleId: null, antiSpam: false, antiRaid: false, antiNuke: false
  }));
  assert.equal(db.getSettings("dashboard-guild").welcome_channel_id, "welcome-channel", "failed saves must roll back without partial updates");
});

test("coin transfers are atomic and reject insufficient funds", () => {
  assert.deepEqual(db.transferCoins("g1", "u1", "u2", 30), { ok: true });
  assert.equal(db.getMemberStats("g1", "u1").coins, 145);
  assert.equal(db.getMemberStats("g1", "u2").coins, 30);
  assert.deepEqual(db.transferCoins("g1", "u2", "u1", 999), { ok: false, reason: "funds" });
  assert.deepEqual(db.transferCoins("g1", "u1", "u1", 1), { ok: false, reason: "self" });
  assert.deepEqual(db.transferCoins("g1", "u1", "u2", -10), { ok: false, reason: "amount" });
  assert.deepEqual(db.transferCoins("g1", "u1", "u2", 1.5), { ok: false, reason: "amount" });
});
test("inventory purchases deduct coins and increment quantity", () => {
  assert.equal(db.buyInventoryItem("g1", "u1", "bronze_badge", 50), true);
  assert.equal(db.buyInventoryItem("g1", "u1", "bronze_badge", 50), true);
  assert.deepEqual(db.getInventory("g1", "u1"), [{ item_key: "bronze_badge", quantity: 2 }]);
  assert.equal(db.buyInventoryItem("g1", "u1", "gold_badge", 999999), false);
  assert.equal(db.buyInventoryItem("g1", "u1", "free_coins", -100), false);
  assert.equal(db.buyInventoryItem("g1", "u1", "../invalid", 0), false);
});
test("only one open ticket per member is allowed and closed tickets can be replaced", () => {
  db.createTicket("ticket-guild", "ticket-channel-1", "ticket-owner");
  assert.throws(() => db.createTicket("ticket-guild", "ticket-channel-2", "ticket-owner"));
  assert.equal(db.closeTicket("ticket-channel-1"), true);
  db.createTicket("ticket-guild", "ticket-channel-2", "ticket-owner");
  assert.equal(db.getOpenTicket("ticket-guild", "ticket-owner").channel_id, "ticket-channel-2");
});

test("failed reminders are retried and eventually removed", () => {
  const id = db.createReminder("g1", "missing-channel", "u1", "Test reminder", Date.now()-1000);
  assert.equal(db.failReminder(id), false);
  assert.equal(db.failReminder(id), false);
  assert.equal(db.failReminder(id), false);
  assert.equal(db.failReminder(id), false);
  assert.equal(db.failReminder(id), true);
  assert.equal(db.getDueReminders(Date.now()).some(reminder => reminder.id === id), false);
});

test("an unsent giveaway can be cleaned up without affecting completed giveaways", () => {
  const id = db.createGiveaway("cleanup-guild", "cleanup-channel", "Unsent prize", "host", 1, Date.now()+10000);
  assert.equal(db.deleteGiveaway(id), true);
  assert.equal(db.getGiveaway(id), null);
  assert.equal(db.deleteGiveaway(id), false);
});

test("giveaway entries are unique and completion is one-way", () => {
  const id = db.createGiveaway("g1", "c1", "Test prize", "host", 1, Date.now()+10000);
  assert.equal(db.enterGiveaway(id, "u1"), true);
  assert.equal(db.enterGiveaway(id, "u1"), false);
  assert.deepEqual(db.getGiveawayEntries(id), ["u1"]);
  assert.equal(db.claimGiveawayFinish(id), true);
  assert.equal(db.claimGiveawayFinish(id), false);
  assert.equal(db.finishGiveaway(id), true);
  assert.equal(db.finishGiveaway(id), false);
});
test("giveaway winners are persisted and cannot be selected twice", () => {
  const id = db.createGiveaway("winner-guild", "winner-channel", "Prize", "host", 1, Date.now()+10000);
  db.enterGiveaway(id, "winner-a");
  db.enterGiveaway(id, "winner-b");
  assert.equal(db.claimGiveawayFinish(id), true);
  assert.deepEqual(db.saveGiveawayWinners(id, ["winner-a"]), ["winner-a"]);
  assert.equal(db.finishGiveaway(id), true);
  assert.deepEqual(db.getGiveawayWinners(id), ["winner-a"]);
  assert.equal(db.addGiveawayWinner(id, "winner-a"), false);
  assert.equal(db.addGiveawayWinner(id, "winner-b"), true);
  assert.deepEqual(new Set(db.getGiveawayWinners(id)), new Set(["winner-a", "winner-b"]));
});

test("interrupted giveaway finalization can be recovered and retried", () => {
  const id = db.createGiveaway("g1", "c1", "Recovery prize", "host", 1, Date.now()+10000);
  assert.equal(db.claimGiveawayFinish(id), true);
  assert.deepEqual(db.saveGiveawayWinners(id, ["recovery-winner"]), ["recovery-winner"]);
  assert.equal(db.recoverFinishingGiveaways(), 1);
  assert.equal(db.getGiveaway(id).status, "active");
  assert.equal(db.claimGiveawayFinish(id), true);
  assert.deepEqual(db.getGiveawayWinners(id), ["recovery-winner"]);
  db.restoreGiveaway(id);
  assert.equal(db.getGiveaway(id).status, "active");
});

test("custom replies are scoped to a server", () => {
  db.addCustomReply("g1", "rules", "Be kind", "admin");
  assert.equal(db.getCustomReply("g1", "RULES"), "Be kind");
  assert.equal(db.getCustomReply("g2", "rules"), null);
  assert.equal(db.removeCustomReply("g1", "rules"), true);
  assert.equal(db.getCustomReply("g1", "rules"), null);
});
test.after(() => { db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
