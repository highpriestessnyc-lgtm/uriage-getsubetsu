"use strict";
var lib = require("./_lib.js");
module.exports = async function (req, res) {
  if (!lib.requireAuth(req, res)) return;
  try {
    if (req.method === "GET") {
      var r = await lib.getState();
      res.status(200).json({ state: r.state, seeded: r.seeded, store: lib.storeKind() });
    } else if (req.method === "PUT") {
      var body = await lib.readBody(req);
      if (!body.state || !body.state.months) { res.status(400).json({ error: "bad_state" }); return; }
      await lib.putState(body.state);
      res.status(200).json({ ok: true, updatedAt: new Date().toISOString() });
    } else res.status(405).json({ error: "method" });
  } catch (e) {
    res.status(500).json({ error: "store_error", message: String(e && e.message || e), store: lib.storeKind() });
  }
};
