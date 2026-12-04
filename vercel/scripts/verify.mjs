// 検証: 1) シード状態の10月合計が台帳どおりか 2) API経由（ローカルフォールバック）で
// ログイン→状態取得→変更→再取得ができ、合計がAPI越しにも一致するか
import { spawn } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const calc = require("../lib/calc.js");
const seedState = require("../lib/seed-state.js");
const reformSeed = JSON.parse(readFileSync(join(homedir(), "workspace/uriage-vercel/seed/reform-seed.json"), "utf8"));

let failures = 0;
function check(name, got, want) {
  const ok = got === want;
  if (!ok) failures++;
  console.log((ok ? "OK  " : "FAIL") + " " + name + ": got=" + got + (ok ? "" : " want=" + want));
}

/* --- 1) シード単体検証 --- */
const st = seedState.buildInitialState(reformSeed);
const oct = st.months["2026-10"];
check("公共", calc.categoryTotal(oct, "kokyo"), 5033563);
check("警備", calc.categoryTotal(oct, "keibi"), 6199117);
check("清掃", calc.categoryTotal(oct, "seiso"), 4769593);
check("廃棄", calc.categoryTotal(oct, "haiki"), 10120586);
check("衛生", calc.categoryTotal(oct, "eisei"), 98780);
check("定期", calc.categoryTotal(oct, "teiki"), 21290241);
check("竣工", calc.categoryTotal(oct, "shunko"), 4958906);
check("売上合計", calc.grandTotal(oct), 52470786);
check("前年度合計", calc.prevTotal(oct), 49212317);
const draftCounts = { "2026-05": 20, "2026-06": 39, "2026-07": 27, "2026-08": 24 };
for (const [mk, n] of Object.entries(draftCounts)) {
  const cases = st.months[mk].reformCases;
  check(mk + " 下書き件数", cases.length, n);
  check(mk + " 全件下書き", cases.every((c) => c.draft), true);
  check(mk + " 下書きは集計に未反映", calc.reformTotals(st.months[mk]).gen, 0);
}
const draftGenAll = Object.keys(draftCounts).reduce((s, mk) => s + calc.reformTotals(st.months[mk]).genAll, 0);
check("下書き元請合計（転記どおり）", draftGenAll, 9591497);
const dupJun = calc.findDupSuspects(st, "2026-06");
console.log("INFO 2026-06 二重請求の疑い: " + dupJun.length + " 件（下書きベース・参考）");
if (dupJun.length === 0) { failures++; console.log("FAIL 二重チェックが1件も検出できていません"); }

/* --- 2) API検証（dev-server + ローカルフォールバック） --- */
const storeFile = "/tmp/uriage-vercel-verify-store.json";
rmSync(storeFile, { force: true });
const env = { ...process.env, PORT: "3199", LOCAL_STORE_FILE: storeFile, APP_PIN: "0000" };
delete env.KV_REST_API_URL; delete env.KV_REST_API_TOKEN; delete env.POSTGRES_URL;
const srv = spawn("node", ["dev-server.js"], { cwd: join(homedir(), "workspace/uriage-vercel"), env, stdio: "pipe" });
const base = "http://localhost:3199";
async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(base + "/api/init"); if (r.ok) return await r.json(); } catch (e) {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("server did not start");
}
try {
  const init = await waitUp();
  check("API init store", init.store, "local-fallback");
  const unauth = await fetch(base + "/api/state");
  check("未ログインは401", unauth.status, 401);
  const login = await fetch(base + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: "0000" }) });
  const cookie = login.headers.get("set-cookie");
  check("ログイン成功", login.status, 200);
  const H = { Cookie: cookie, "Content-Type": "application/json" };
  const got = await (await fetch(base + "/api/state", { headers: H })).json();
  check("API越し 売上合計", calc.grandTotal(got.state.months["2026-10"]), 52470786);
  check("API越し 下書き件数(6月)", got.state.months["2026-06"].reformCases.length, 39);
  // 変更→保存→再取得（同期の往復）
  got.state.months["2026-10"].pages.eisei[0].total = 18000;
  const put = await fetch(base + "/api/state", { method: "PUT", headers: H, body: JSON.stringify({ state: got.state }) });
  check("PUT保存", put.status, 200);
  const got2 = await (await fetch(base + "/api/state", { headers: H })).json();
  check("再取得で変更が残る", calc.categoryTotal(got2.state.months["2026-10"], "eisei"), 98850);
  // 写真API
  const photo = "data:image/jpeg;base64," + Buffer.from("dummy").toString("base64");
  const pp = await fetch(base + "/api/photo?month=2026-10&scope=teiki1", { method: "PUT", headers: H, body: JSON.stringify({ dataUrl: photo }) });
  check("写真PUT", pp.status, 200);
  const pg = await fetch(base + "/api/photo?month=2026-10&scope=teiki1", { headers: H });
  check("写真GET", pg.status, 200);
  const html = await (await fetch(base + "/")).text();
  check("トップページ配信", html.includes("売上月別入力"), true);
} finally {
  srv.kill();
}
console.log(failures === 0 ? "\nALL CHECKS PASSED" : "\n" + failures + " CHECK(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
