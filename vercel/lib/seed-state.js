"use strict";
/* 初期状態の生成（静的版 seedMonth の移植 + 転記下書きの取り込み） */
var PREV_SEED = { kokyo: 4419366, keibi: 4808832, seiso: 2551255, haiki: 10738342, eisei: 133430, teiki: 19264792, shunko: 7296300 };
var _uid = 1;
function nid() { return "r" + (_uid++) + "_" + Date.now().toString(36); }
function row(o) {
  o = o || {};
  return { id: nid(), fixed: !!o.fixed, client: o.client || "", site: o.site || "", billDay: o.billDay || "", req: o.req || "", tax: o.tax || "", total: o.total || "", payDay: o.payDay || "", payAmt: o.payAmt || "", note: o.note || "", labor: o.labor || "", kind: o.kind || "other" };
}
function seedMonth() {
  var pages = {};
  pages.kokyo = [
    row({ fixed: true, client: "急病センター", billDay: "月末", total: 925800 }),
    row({ fixed: true, client: "谷山支所", billDay: "月末", total: 1283333 }),
    row({ fixed: true, client: "維新ふるさと館", billDay: "月末", total: 693000 }),
    row({ fixed: true, client: "交通局 分岐等", billDay: "月末", total: 2108330 }),
    row({ fixed: true, client: "鹿児島県環境検査センター", billDay: "月末", total: 23100 })
  ];
  pages.keibi = [
    row({ fixed: true, client: "交通局・バス", total: 1155000 }),
    row({ fixed: true, client: "鴨池ニュータウン", total: 1559708 }),
    row({ fixed: true, client: "山下分庁舎", total: 724166 }),
    row({ fixed: true, client: "警備（明細ページ分）", total: 2760243 })
  ];
  pages.seiso = [
    row({ fixed: true, client: "横水ハウス不動産" }),
    row({ fixed: true, client: "本山不動産" }),
    row({ fixed: true, client: "（株）燈火" }),
    row({ client: "その他（10月分残り）", total: 4769593 })
  ];
  pages.eisei = [
    row({ fixed: true, client: "福来園", total: 17930 }),
    row({ fixed: true, client: "マルヤ北のエース", total: 16500 }),
    row({ fixed: true, client: "群陣", total: 11000 }),
    row({ fixed: true, client: "九州総菜", total: 6050 }),
    row({ fixed: true, client: "カフェノリエム", total: 4400 }),
    row({ fixed: true, client: "大山商店", total: 22000 }),
    row({ fixed: true, client: "ちょうちょ家", total: 11000 }),
    row({ fixed: true, client: "合人社", site: "増圧ポンプ", total: 9900 }),
    row({ fixed: true, client: "福徳ビル", site: "空気環境測定" })
  ];
  var teikiNames = ["トヨタカローラ鹿児島（株）", "近代産業", "（株）国土技術コンサルタンツ", "十字屋", "シルクイン鹿児島", "合人社計画研究所", "諏訪ビル", "（有）崇徳商事ペガサス", "ラッキー社", "原口商事", "谷川ビル", "福徳ビル", "松村ビル", "ニュー西野ビル", "南洲整形外科", "潮風園", "キョーワ", "健翔会病院", "池田製茶", "ランドメンテナンス", "大徳興業（薩来園）", "たけのはし大山医院", "マルヤガーデン", "シーレックス", "弘友ハウス福来園", "宮崎総合レジャー", "鹿児島相互信用金庫", "ジャスマック", "サンリョー", "ビルム", "横水ハウス不動産"];
  var teikiP = {}, ti;
  for (ti = 1; ti <= 11; ti++) teikiP[ti] = [];
  teikiP[1] = teikiNames.map(function (n) { return row({ fixed: true, client: n }); });
  teikiP[1].push(row({ client: "その他（10月分残り）", total: 21290241, note: "明細ページ小計の合計は集計より¥200多い。集計の数字を正として登録" }));
  pages.shunko = [
    row({ fixed: true, client: "竣工清掃（10月・1ページ目分）", total: 725721 }),
    row({ fixed: true, client: "竣工清掃（10月・2ページ目分）", total: 4233185 })
  ];
  var haikiA = {}, haikiB = {}, i;
  for (i = 1; i <= 9; i++) haikiA[i] = [];
  for (i = 1; i <= 4; i++) haikiB[i] = [];
  haikiA[1] = [row({ client: "その他（10月分残り）", total: 10120586, note: "一般廃棄物／ゴミ袋・ステッカーの内訳は未入力。合計のみ" })];
  return { prev: Object.assign({}, PREV_SEED), pages: pages, haikiA: haikiA, haikiB: haikiB, teikiP: teikiP, reformCases: [] };
}
function blankMonth(prevSeed) {
  var pages = { kokyo: [], keibi: [], seiso: [], eisei: [], shunko: [] };
  var haikiA = {}, haikiB = {}, teikiP = {}, i;
  for (i = 1; i <= 9; i++) haikiA[i] = [];
  for (i = 1; i <= 4; i++) haikiB[i] = [];
  for (i = 1; i <= 11; i++) teikiP[i] = [];
  return { prev: Object.assign({}, prevSeed || PREV_SEED), pages: pages, haikiA: haikiA, haikiB: haikiB, teikiP: teikiP, reformCases: [] };
}
/* 転記シード（seed/reform-seed.json の cases）から下書き案件を作る */
function reformDraftCases(reformSeed) {
  var byMonth = {};
  (reformSeed.cases || []).forEach(function (c) {
    var m = Number(c.monthKey.split("-")[1]);
    var kase = {
      id: nid(), day: c.day, client: c.client || "", site: c.site || "",
      gen: c.gen === "" ? "" : c.gen, koumuten: "", payDay: "",
      subs: (c.subs || []).map(function (s) { return { name: "", mark: s.mark || "", amt: s.amt }; }),
      check: "", draft: true, note: (c.note ? c.note + "／" : "") + "台帳写真の転記（未検証・要確認）"
    };
    (byMonth[c.monthKey] ||= []).push(kase);
    return m;
  });
  return byMonth;
}
function buildInitialState(reformSeed) {
  var months = {};
  months["2026-10"] = seedMonth();
  var drafts = reformDraftCases(reformSeed || { cases: [] });
  Object.keys(drafts).forEach(function (mk) {
    months[mk] = blankMonth();
    months[mk].reformCases = drafts[mk];
  });
  return { months: months, current: "2026-10", dupRes: {} };
}
module.exports = { buildInitialState, seedMonth, blankMonth, PREV_SEED };
