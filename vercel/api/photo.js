"use strict";
/* 写真添付（ページ単位）。自動読み取り(OCR)は行わない — 写真はサーバーに保存され、
   携帯とPCで同じ写真を見ながら入力できる。OCRが必要な場合はClaudeアプリ版を使う。 */
var lib = require("./_lib.js");
function keyOf(req) {
  var q = req.query || {};
  var month = String(q.month || ""), scope = String(q.scope || "");
  if (!/^\d{4}-\d{2}$/.test(month) || !/^[a-zA-Z0-9]+$/.test(scope)) return null;
  return "uriage:photo:" + month + "|" + scope;
}
module.exports = async function (req, res) {
  if (!lib.requireAuth(req, res)) return;
  var key = keyOf(req);
  if (!key) { res.status(400).json({ error: "bad_key" }); return; }
  try {
    if (req.method === "GET") {
      var v = await lib.storeGet(key);
      if (!v) { res.status(404).json({ error: "not_found" }); return; }
      res.status(200).json({ dataUrl: v.dataUrl, updatedAt: v.updatedAt });
    } else if (req.method === "PUT") {
      var body = await lib.readBody(req);
      if (!body.dataUrl || String(body.dataUrl).indexOf("data:image/") !== 0) { res.status(400).json({ error: "bad_image" }); return; }
      if (String(body.dataUrl).length > 5 * 1024 * 1024) { res.status(413).json({ error: "too_large", message: "写真が大きすぎます（5MBまで）" }); return; }
      await lib.storeSet(key, { dataUrl: body.dataUrl, updatedAt: new Date().toISOString() });
      res.status(200).json({ ok: true });
    } else if (req.method === "DELETE") {
      await lib.storeDel(key);
      res.status(200).json({ ok: true });
    } else res.status(405).json({ error: "method" });
  } catch (e) {
    res.status(500).json({ error: "store_error", message: String(e && e.message || e) });
  }
};
