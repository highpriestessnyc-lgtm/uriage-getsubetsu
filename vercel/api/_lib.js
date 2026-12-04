"use strict";
/* データ層 + 認証（Vercel Functions 用・依存パッケージなし）
   保存先の優先順位:
     1) Vercel KV (Upstash)  … KV_REST_API_URL / KV_REST_API_TOKEN（REST APIを直接fetch）
     2) Vercel Postgres (Neon) … POSTGRES_URL（@neondatabase/serverless の HTTP ドライバ）
     3) ローカルフォールバック … /tmp のJSONファイル（開発・検証専用。本番では使わないこと）
*/
var crypto = require("crypto");
var fs = require("fs");
var path = require("path");

var reformSeed = { cases: [] };
try { reformSeed = require("../seed/reform-seed.json"); } catch (e) { /* 転記シードなしでも動く */ }
var seedState = require("../lib/seed-state.js");

/* ---------- store ---------- */
function storeKind() {
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) return "kv";
  if (process.env.POSTGRES_URL) return "postgres";
  return "local-fallback";
}
async function kvCmd(cmd, args) {
  var url = process.env.KV_REST_API_URL.replace(/\/$/, "") + "/" + cmd + "/" + args.map(encodeURIComponent).join("/");
  var r = await fetch(url, { headers: { Authorization: "Bearer " + process.env.KV_REST_API_TOKEN } });
  if (!r.ok) throw new Error("KV error " + r.status);
  var j = await r.json();
  return j.result;
}
async function kvPost(cmd, key, value) {
  var url = process.env.KV_REST_API_URL.replace(/\/$/, "") + "/" + cmd + "/" + encodeURIComponent(key);
  var r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + process.env.KV_REST_API_TOKEN, "Content-Type": "text/plain" }, body: value });
  if (!r.ok) throw new Error("KV error " + r.status);
  return (await r.json()).result;
}
var _neon = null;
async function pgSql() {
  if (!_neon) {
    var mod = require("@neondatabase/serverless");
    _neon = mod.neon(process.env.POSTGRES_URL);
    await _neon`CREATE TABLE IF NOT EXISTS app_kv (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz DEFAULT now())`;
  }
  return _neon;
}
var LOCAL_FILE = process.env.LOCAL_STORE_FILE || path.join("/tmp", "uriage-vercel-store.json");
function localReadAll() { try { return JSON.parse(fs.readFileSync(LOCAL_FILE, "utf8")); } catch (e) { return {}; } }
function localWriteAll(o) { fs.writeFileSync(LOCAL_FILE, JSON.stringify(o)); }

async function storeGet(key) {
  var kind = storeKind();
  if (kind === "kv") { var v = await kvCmd("get", [key]); return v ? JSON.parse(v) : null; }
  if (kind === "postgres") { var sql = await pgSql(); var rows = await sql`SELECT value FROM app_kv WHERE key = ${key}`; return rows.length ? rows[0].value : null; }
  var all = localReadAll(); return (key in all) ? all[key] : null;
}
async function storeSet(key, value) {
  var kind = storeKind();
  if (kind === "kv") { await kvPost("set", key, JSON.stringify(value)); return; }
  if (kind === "postgres") { var sql = await pgSql(); await sql`INSERT INTO app_kv (key, value) VALUES (${key}, ${JSON.stringify(value)}::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`; return; }
  var all = localReadAll(); all[key] = value; localWriteAll(all);
}
async function storeDel(key) {
  var kind = storeKind();
  if (kind === "kv") { await kvCmd("del", [key]); return; }
  if (kind === "postgres") { var sql = await pgSql(); await sql`DELETE FROM app_kv WHERE key = ${key}`; return; }
  var all = localReadAll(); delete all[key]; localWriteAll(all);
}

/* ---------- state ---------- */
var STATE_KEY = "uriage:state:v1";
async function getState() {
  var s = await storeGet(STATE_KEY);
  if (!s) {
    s = seedState.buildInitialState(reformSeed);
    await storeSet(STATE_KEY, s);
    return { state: s, seeded: true };
  }
  return { state: s, seeded: false };
}
async function putState(s) { await storeSet(STATE_KEY, s); }

/* ---------- auth (共有PIN) ---------- */
function appPin() { return process.env.APP_PIN || "0000"; }
function pinIsDefault() { return !process.env.APP_PIN; }
function authToken() { return crypto.createHash("sha256").update("uriage-vercel:" + appPin()).digest("hex"); }
function parseCookies(req) {
  var out = {}; var h = (req.headers && req.headers.cookie) || "";
  h.split(";").forEach(function (p) { var i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return out;
}
function isAuthed(req) { return parseCookies(req)["uriage_auth"] === authToken(); }
function requireAuth(req, res) {
  if (isAuthed(req)) return true;
  res.status(401).json({ error: "unauthorized", message: "PINログインが必要です" });
  return false;
}
function setAuthCookie(res) {
  res.setHeader("Set-Cookie", "uriage_auth=" + authToken() + "; Path=/; HttpOnly; Max-Age=" + (90 * 24 * 3600) + "; SameSite=Lax" + (process.env.VERCEL ? "; Secure" : ""));
}
function clearAuthCookie(res) {
  res.setHeader("Set-Cookie", "uriage_auth=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax");
}
async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return await new Promise(function (resolve) {
    var data = "";
    req.on("data", function (c) { data += c; if (data.length > 8 * 1024 * 1024) req.destroy(); });
    req.on("end", function () { try { resolve(JSON.parse(data || "{}")); } catch (e) { resolve({}); } });
    req.on("error", function () { resolve({}); });
  });
}
module.exports = { storeKind, storeGet, storeSet, storeDel, getState, putState, appPin, pinIsDefault, isAuthed, requireAuth, setAuthCookie, clearAuthCookie, readBody, STATE_KEY };
