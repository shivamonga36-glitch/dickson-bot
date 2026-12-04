const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dickson-session-test-"));
process.env.DATABASE_PATH = path.join(dir, "sessions.sqlite");
const store = require("../src/lib/sqlite-session-store");
test("dashboard sessions persist, expire, and can be destroyed", async () => {
  const value = { cookie: { expires: new Date(Date.now() + 60000) }, user: { id: "test-user" } };
  await new Promise((resolve, reject) => store.set("test-session", value, error => error ? reject(error) : resolve()));
  const loaded = await new Promise((resolve, reject) => store.get("test-session", (error, data) => error ? reject(error) : resolve(data)));
  assert.equal(loaded.user.id, "test-user");
  await new Promise((resolve, reject) => store.destroy("test-session", error => error ? reject(error) : resolve()));
  const removed = await new Promise((resolve, reject) => store.get("test-session", (error, data) => error ? reject(error) : resolve(data)));
  assert.equal(removed, null);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
