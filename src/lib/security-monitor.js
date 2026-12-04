class SecurityMonitor {
  constructor({ windowMs = 10000, accountAgeMs = 7 * 24 * 60 * 60 * 1000, maxGuilds = 2000, maxActors = 10000 } = {}) {
    this.windowMs = windowMs; this.accountAgeMs = accountAgeMs;
    this.maxGuilds = maxGuilds; this.maxActors = maxActors;
    this.joins = new Map(); this.actions = new Map();
  }
  recordJoin(guildId, joinedAt, accountCreatedAt) {
    const cutoff = joinedAt - this.windowMs;
    const recent = (this.joins.get(guildId) || []).filter(item => item.at > cutoff);
    recent.push({ at: joinedAt, accountCreatedAt }); this.joins.set(guildId, recent);
    this.prune(joinedAt);
    return { count: recent.length, newAccounts: recent.filter(item => joinedAt - item.accountCreatedAt <= this.accountAgeMs).length };
  }
  recordSensitiveAction(guildId, executorId, at) {
    const key = guildId + ":" + executorId, cutoff = at - this.windowMs;
    const recent = (this.actions.get(key) || []).filter(timestamp => timestamp > cutoff);
    recent.push(at); this.actions.set(key, recent); this.prune(at);
    return { count: recent.length };
  }
  prune(now = Date.now()) {
    for (const [id, items] of this.joins) {
      const recent = items.filter(item => now - item.at <= this.windowMs);
      if (recent.length) this.joins.set(id, recent); else this.joins.delete(id);
    }
    for (const [key, items] of this.actions) {
      const recent = items.filter(at => now - at <= this.windowMs);
      if (recent.length) this.actions.set(key, recent); else this.actions.delete(key);
    }
    while (this.joins.size > this.maxGuilds) this.joins.delete(this.joins.keys().next().value);
    while (this.actions.size > this.maxActors) this.actions.delete(this.actions.keys().next().value);
  }
}
module.exports = SecurityMonitor;
