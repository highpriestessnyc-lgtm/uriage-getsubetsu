// 転記Markdown（~/workspace/company-sales/reform-ledger-transcription.md）から
// リフォーム下書き案件のシードJSONを生成する。
// 月の判定: ページ1=8月 / ページ2=7月（8/19行は8月）/ ページ3=6月 / ページ4=5月（6/16行は6月）
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const src = readFileSync(join(homedir(), "workspace/company-sales/reform-ledger-transcription.md"), "utf8");
const lines = src.split("\n");

let page = 0;           // 現在のページ番号
let curMonth = null;    // 現在の月（継承用）
let curDay = null;
const cases = [];       // {monthKey, day, client, site, gen, subs:[{mark,amt}], note}

function parseSubs(cell) {
  const t = (cell || "").trim();
  if (!t || t === "（なし）") return [];
  // "[6・有?] 8,800 / [6・直?] 16,500" 形式、特殊ケース "[7・?] 16,500 ×2（同上書き）"
  return t.split("/").map((part) => {
    let p = part.trim();
    let times = 1;
    const xm = p.match(/×(\d+)/);
    if (xm) { times = Number(xm[1]); p = p.replace(/×\d+.*$/, "").trim(); }
    const m = p.match(/\[([^\]]*)\]\s*([\d,]+)\??/);
    if (!m) return null;
    return { mark: m[1], amt: Number(m[2].replace(/,/g, "")), times };
  }).filter(Boolean).flatMap((s) => {
    const out = [];
    for (let i = 0; i < s.times; i++) out.push({ name: "", mark: s.mark, amt: s.amt });
    return out;
  });
}

for (const line of lines) {
  const pm = line.match(/^## ページ(\d)/);
  if (pm) {
    page = Number(pm[1]);
    curMonth = { 1: 8, 2: 7, 3: 6, 4: 5 }[page];
    curDay = null;
    continue;
  }
  if (!line.startsWith("|") || page === 0) continue;
  const cells = line.split("|").slice(1, -1).map((c) => c.trim());
  if (cells.length < 5) continue;
  const [dateCell, client, room, workCell, amtCell, noteCell] = cells;
  if (!/月\/日/.test(dateCell) && !/^[\d(（]/.test(dateCell)) continue;
  if (/^-+$/.test(dateCell)) continue;
  // 日付: "8/19" "(8/19)" "28" "(28)" "8/5?" など
  const dm = dateCell.replace(/[()（）?]/g, "").match(/^(?:(\d{1,2})\/)?(\d{1,2})$/);
  if (!dm) continue;
  if (dm[1]) curMonth = Number(dm[1]);
  curDay = Number(dm[2]);
  if (!curMonth || !curDay) continue;
  if (client === "マンション名") continue;
  const genStr = (amtCell || "").replace(/[（(].*$/, "").replace(/\?/g, "").trim();
  const gen = genStr === "" || genStr === "（空欄）" ? "" : Number(genStr.replace(/,/g, ""));
  const monthKey = `2026-${String(curMonth).padStart(2, "0")}`;
  cases.push({
    monthKey,
    day: curDay,
    client: client === "—" ? "" : client,
    site: room === "—" ? "" : room,
    gen: gen === "" || Number.isNaN(gen) ? "" : gen,
    subs: parseSubs(workCell),
    note: noteCell || "",
  });
}

const byMonth = {};
for (const c of cases) {
  (byMonth[c.monthKey] ||= []).push(c);
}
const summary = Object.fromEntries(Object.entries(byMonth).map(([k, v]) => [k, { count: v.length, genTotal: v.reduce((s, c) => s + (Number(c.gen) || 0), 0) }]));
console.log("total cases:", cases.length);
console.log(JSON.stringify(summary, null, 1));
writeFileSync(join(homedir(), "workspace/uriage-vercel/seed/reform-seed.json"), JSON.stringify({ cases }, null, 1));
console.log("written seed/reform-seed.json");
