"use strict";
var lib = require("./_lib.js");
module.exports = async function (req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  var body = await lib.readBody(req);
  if (String(body.pin || "") === lib.appPin()) {
    lib.setAuthCookie(res);
    res.status(200).json({ ok: true, pinIsDefault: lib.pinIsDefault() });
  } else {
    res.status(401).json({ error: "bad_pin", message: "PINが違います" });
  }
};
