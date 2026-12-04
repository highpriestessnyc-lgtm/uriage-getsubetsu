"use strict";
var lib = require("./_lib.js");
module.exports = async function (req, res) {
  lib.clearAuthCookie(res);
  res.status(200).json({ ok: true });
};
