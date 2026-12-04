"use strict";
/* 初期化・状態確認用。GET: 接続先ストアと初期化済みかどうかを返す（認証不要・機密情報なし）。
   POST（要認証）: 状態が無ければシードを投入する。 */
var lib = require("./_lib.js");
module.exports = async function (req, res) {
  if (req.method === "GET") {
    var existing = null;
    try { existing = await lib.storeGet(lib.STATE_KEY); } catch (e) { /* store未接続 */ }
    res.status(200).json({ store: lib.storeKind(), initialized: !!existing, pinIsDefault: lib.pinIsDefault(), authed: lib.isAuthed(req) });
    return;
  }
  if (req.method === "POST") {
    if (!lib.requireAuth(req, res)) return;
    var r = await lib.getState();
    res.status(200).json({ ok: true, seeded: r.seeded, store: lib.storeKind() });
    return;
  }
  res.status(405).json({ error: "method" });
};
