const session = require("express-session");
const Database = require("better-sqlite3");
const config = require("../config");
const db = new Database(config.databasePath);
db.pragma("journal_mode = WAL");
db.exec("CREATE TABLE IF NOT EXISTS dashboard_sessions (sid TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS idx_dashboard_sessions_expiry ON dashboard_sessions(expires_at);");
class SQLiteSessionStore extends session.Store {
  constructor() { super(); this.getStatement=db.prepare("SELECT data,expires_at FROM dashboard_sessions WHERE sid=?"); this.setStatement=db.prepare("INSERT INTO dashboard_sessions (sid,data,expires_at) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET data=excluded.data,expires_at=excluded.expires_at"); this.deleteStatement=db.prepare("DELETE FROM dashboard_sessions WHERE sid=?"); this.touchStatement=db.prepare("UPDATE dashboard_sessions SET expires_at=? WHERE sid=?"); }
  get(sid, callback) { try { const row=this.getStatement.get(sid); if(!row)return callback(null,null); if(row.expires_at<=Date.now()){this.deleteStatement.run(sid);return callback(null,null);} callback(null,JSON.parse(row.data)); } catch(error){callback(error);} }
  set(sid, value, callback) { try { const expiry=value.cookie?.expires?new Date(value.cookie.expires).getTime():Date.now()+86400000; this.setStatement.run(sid,JSON.stringify(value),expiry); callback?.(null); } catch(error){callback?.(error);} }
  destroy(sid, callback) { try { this.deleteStatement.run(sid); callback?.(null); } catch(error){callback?.(error);} }
  touch(sid, value, callback) { try { const expiry=value.cookie?.expires?new Date(value.cookie.expires).getTime():Date.now()+86400000; this.touchStatement.run(expiry,sid); callback?.(null); } catch(error){callback?.(error);} }
}
module.exports = new SQLiteSessionStore();
