"use strict";
/* 売上集計の純粋関数（フロントと検証スクリプトで共用する仕様の正本） */
var CATS = [
  { key: "kokyo", name: "公共機関受託業務" },
  { key: "keibi", name: "警備" },
  { key: "seiso", name: "清掃" },
  { key: "haiki", name: "廃棄事業部" },
  { key: "eisei", name: "衛生設備" },
  { key: "teiki", name: "定期清掃" },
  { key: "shunko", name: "竣工清掃" }
];
var TEIKI_PAGES = 11;
function num(v) { if (v === "" || v === null || v === undefined) return 0; var n = Number(String(v).replace(/,/g, "")); return isNaN(n) ? 0 : n; }
function rowAmount(r) { var t = num(r.total); if (t !== 0 || (r.total !== "" && r.total !== null && r.total !== undefined)) return t; return num(r.req) + num(r.tax); }
function sumRows(rows) { return (rows || []).reduce(function (s, r) { return s + rowAmount(r); }, 0); }
function laborSum(rows) { return (rows || []).reduce(function (s, r) { return s + num(r.labor); }, 0); }
function haikiSubTotals(m) {
  var a = 0, b = 0, i;
  for (i = 1; i <= 9; i++) a += sumRows((m.haikiA || {})[i]);
  for (i = 1; i <= 4; i++) b += sumRows((m.haikiB || {})[i]);
  return { a: a, b: b, total: a + b };
}
function haikiLabor(m) { var s = 0, i; for (i = 1; i <= 9; i++) s += laborSum((m.haikiA || {})[i]); for (i = 1; i <= 4; i++) s += laborSum((m.haikiB || {})[i]); return s; }
function teikiTotal(m) { var s = 0; for (var i = 1; i <= TEIKI_PAGES; i++) s += sumRows((m.teikiP || {})[i]); return s; }
function teikiLabor(m) { var s = 0; for (var i = 1; i <= TEIKI_PAGES; i++) s += laborSum((m.teikiP || {})[i]); return s; }

function reformSubTotal(c) { return (c.subs || []).reduce(function (s, x) { return s + num(x.amt); }, 0); }
/* gen = 確定分のみ（下書きは集計に反映しない）, genAll = 下書き込み */
function reformTotals(m) {
  var gen = 0, genAll = 0, sub = 0, unchecked = 0, drafts = 0, count = 0;
  ((m || {}).reformCases || []).forEach(function (c) {
    var st = reformSubTotal(c);
    if (c.client || c.site || c.gen || st) { count++; if (!c.check) unchecked++; }
    if (c.draft) { drafts++; genAll += num(c.gen); }
    else { gen += num(c.gen); genAll += num(c.gen); sub += st; }
  });
  return { gen: gen, genAll: genAll, sub: sub, diff: gen - sub, unchecked: unchecked, drafts: drafts, count: count };
}
function categoryTotal(m, key) {
  if (key === "haiki") return haikiSubTotals(m).total;
  if (key === "teiki") return teikiTotal(m);
  if (key === "seiso") return sumRows(m.pages.seiso) + reformTotals(m).gen;
  return sumRows(m.pages[key]);
}
function categoryLabor(m, key) {
  if (key === "haiki") return haikiLabor(m);
  if (key === "teiki") return teikiLabor(m);
  return laborSum(m.pages[key]);
}
function grandTotal(m) { return CATS.reduce(function (s, c) { return s + categoryTotal(m, c.key); }, 0); }
function prevTotal(m) { return CATS.reduce(function (s, c) { return s + num((m.prev || {})[c.key]); }, 0); }
function seisoBreakdown(m) {
  var reform = reformTotals(m).gen;
  var other = sumRows(m.pages.seiso);
  return { reform: reform, other: other, total: reform + other };
}
function allRowsFlat(m) {
  var out = [];
  CATS.forEach(function (c) {
    if (c.key === "haiki") {
      for (var i = 1; i <= 9; i++) ((m.haikiA || {})[i] || []).forEach(function (r) { out.push({ cat: "廃棄事業部（一般廃棄物 " + i + "枚目）", r: r }); });
      for (var j = 1; j <= 4; j++) ((m.haikiB || {})[j] || []).forEach(function (r) { out.push({ cat: "廃棄事業部（ゴミ袋とステッカー " + j + "枚目）", r: r }); });
    } else if (c.key === "teiki") {
      for (var t = 1; t <= TEIKI_PAGES; t++) ((m.teikiP || {})[t] || []).forEach(function (r) { out.push({ cat: "定期清掃（" + t + "枚目）", r: r }); });
    } else {
      (m.pages[c.key] || []).forEach(function (r) { out.push({ cat: c.name, r: r }); });
    }
  });
  return out;
}
function lossRows(m) {
  return allRowsFlat(m).filter(function (x) { return num(x.r.labor) > 0 && (rowAmount(x.r) - num(x.r.labor)) < 0; })
    .sort(function (a, b) { return (rowAmount(a.r) - num(a.r.labor)) - (rowAmount(b.r) - num(b.r.labor)); });
}

/* ===== 二重請求チェック =====
   ルール（ユーザーの言葉）: 同じ内容で二ヶ月続けてきたら怪しい。
   - 前月と今月で「同じ会社（名前 or 印）＋同じ金額」の下請け請求 → 疑い（強）
   - 同じ会社＋同じ金額＋同じ現場が同月内に2回 → 疑い
   判定は警告のみ。ユーザーが state.dupRes[sig] に "ok"（正当）/"dup"（二重だった）を記録する。 */
function subKey(s) { if ((s.name || "").trim()) return s.name.trim(); return (s.mark || "").replace(/^\d{1,2}・/, "").trim(); }
function chargeList(state, mk) {
  var m = state.months[mk]; if (!m) return [];
  var out = [];
  (m.reformCases || []).forEach(function (c) {
    (c.subs || []).forEach(function (s, i) {
      var k = subKey(s), a = num(s.amt);
      if (k && a > 0) out.push({ id: c.id + "#" + i, month: mk, caseId: c.id, client: c.client || "", site: c.site || "", key: k, amt: a, draft: !!c.draft });
    });
  });
  return out;
}
function prevMonthKey(mk) {
  var p = mk.split("-"); var d = new Date(Number(p[0]), Number(p[1]) - 2, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function findDupSuspects(state, mk) {
  var res = state.dupRes || {};
  var cur = chargeList(state, mk);
  var prev = chargeList(state, prevMonthKey(mk));
  var out = [];
  function push(a, b, kind) {
    var sig = [a.id, b.id].sort().join("|");
    out.push({ sig: sig, kind: kind, a: a, b: b, resolution: res[sig] || "" });
  }
  prev.forEach(function (p) {
    cur.forEach(function (c) {
      if (p.key === c.key && p.amt === c.amt) push(p, c, (p.client && p.client === c.client) ? "same-site-consecutive" : "consecutive");
    });
  });
  for (var i = 0; i < cur.length; i++) for (var j = i + 1; j < cur.length; j++) {
    var x = cur[i], y = cur[j];
    if (x.caseId !== y.caseId && x.key === y.key && x.amt === y.amt && x.client && x.client === y.client) push(x, y, "same-month");
  }
  return out;
}

module.exports = { CATS, TEIKI_PAGES, num, rowAmount, sumRows, laborSum, haikiSubTotals, haikiLabor, teikiTotal, teikiLabor, reformSubTotal, reformTotals, categoryTotal, categoryLabor, grandTotal, prevTotal, seisoBreakdown, allRowsFlat, lossRows, findDupSuspects, prevMonthKey };
