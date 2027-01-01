/** Access control when APP_TOKEN is set. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const TOKEN = "made-up-token-for-tests";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sot-auth-"));
Object.assign(process.env, { DATA_DIR: dir, DB_FILE: path.join(dir, "test.db"), APP_TOKEN: TOKEN, OLD_DATA_DIR: "" });
const { app } = await import("../server/app.ts");
const { db } = await import("../server/db.ts");
after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const login = (token: unknown) => app.request("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });

test("everything but health and sign-in is locked", async () => {
  for (const [m, url] of [["GET", "/api/state"], ["GET", "/api/items"], ["GET", "/api/backup"], ["GET", "/api/stream"], ["POST", "/api/import"], ["GET", "/media/x.png"]])
    assert.equal((await app.request(url, { method: m })).status, 401, `${m} ${url}`);
  assert.equal((await app.request("/api/health")).status, 200);
});

test("the right token signs in with a cookie that isn't the token", async () => {
  assert.equal((await login("wrong")).status, 401);
  const cookie = (await login(TOKEN)).headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.ok(!cookie.includes(TOKEN));
  assert.equal((await app.request("/api/state", { headers: { Cookie: cookie.split(";")[0] } })).status, 200);
  assert.equal((await app.request("/api/state", { headers: { "X-App-Token": TOKEN } })).status, 200);
  assert.equal((await app.request("/api/state", { headers: { Cookie: `sot_session=${TOKEN}` } })).status, 401);
});

test("a code signs in one more device, once", async () => {
  const auth = { "X-App-Token": TOKEN };
  assert.equal((await app.request("/api/pair", { method: "POST" })).status, 401);
  const code = async () => ((await (await app.request("/api/pair", { method: "POST", headers: auth })).json()) as { code: string }).code;
  const first = await code();
  assert.match(first, /^\d{6}$/);
  assert.equal((await login(`${first.slice(0, 3)} ${first.slice(3)}`)).status, 200);
  assert.equal((await login(first)).status, 401, "used up");
  const second = await code();
  const wrong = second === "111111" ? "222222" : "111111";
  for (let k = 0; k < 5; k++) assert.equal((await login(wrong)).status, 401);
  assert.equal((await login(second)).status, 401, "five wrong tries use it up");
});

test("guessing is slowed down", async () => {
  let last = 0;
  for (let k = 0; k < 12; k++) last = (await login(`guess ${k}`)).status;
  assert.equal(last, 429);
});
