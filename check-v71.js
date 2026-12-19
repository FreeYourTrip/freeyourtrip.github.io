#!/usr/bin/env node
/**
 * v7.1 完整测试：顶栏去重、加交通、导入去重、底部三栏、收藏页、足迹页、加完交通/酒店后的同城收藏勾选列表 + 撤销、空 key 零高德请求。
 */
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");
const { spawn } = require("child_process");

const root = __dirname;
const V = require("./version.js");
const L = require("./v71-logic.js");
const T = require("./transport.js");
const Fav = require("./favorites.js");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const tl = fs.readFileSync(path.join(root, "timeline.js"), "utf8");

let passed = 0;
let failed = 0;
const queue = [];
function u(name, fn) { queue.push([name, fn]); }
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("PASS  " + name);
  } catch (err) {
    failed += 1;
    console.log("FAIL  " + name);
    console.log("      " + (err && err.stack ? err.stack : err));
  }
}

u("version v7.1 / 2026-12-18 / shell v24; v71-logic.js & favorites.js in index + sw", function () {
  assert.strictEqual(V.APP_VERSION, "v7.1");
  assert.strictEqual(V.APP_DATE, "2026-12-18");
  assert.strictEqual(V.SHELL_CACHE, "xingcheng-map-shell-v24");
  assert.ok(sw.indexOf('"xingcheng-map-shell-v24"') !== -1);
  assert.ok(html.indexOf('name="shell-cache" content="xingcheng-map-shell-v24"') !== -1);
  ["v71-logic.js", "favorites.js"].forEach(function (f) {
    assert.ok(html.indexOf('src="./' + f + '"') !== -1, f + " in index.html");
    assert.ok(sw.indexOf('"./' + f + '"') !== -1, f + " in sw.js");
  });
  assert.strictEqual(Fav.pageShipped, true);
});

u("topbar deduped (#trip-add-btn removed, #trip-pill kept); 3-tab bar present; exact copy", function () {
  assert.ok(html.indexOf('id="trip-add-btn"') === -1, "duplicate 我的行程 button removed");
  assert.ok(html.indexOf('id="trip-pill"') !== -1 && html.indexOf('id="trip-name-btn"') !== -1);
  assert.ok(html.indexOf('id="bottom-tabbar"') !== -1);
  assert.ok(html.indexOf(">行程<") !== -1 && html.indexOf(">收藏<") !== -1 && html.indexOf(">足迹<") !== -1);
  assert.ok(tl.indexOf('flight: "加交通"') !== -1);
  assert.ok(tl.indexOf('flightSub: "飞机、火车、轮船、大巴都能加"') !== -1);
  assert.strictEqual(L.COPY.addTransportSub.indexOf("地铁"), -1);
  assert.strictEqual(L.COPY.addTransportSub.indexOf("自驾"), -1);
  assert.strictEqual(T.groundKindFromWord("火车高铁"), "train");
  assert.strictEqual(T.groundKindFromWord("轮船"), "boat");
  assert.strictEqual(T.groundKindFromWord("大巴班车"), "bus");
});

u("7 fixed categories + normalizeCategory + extractLocation (待补位置 fallback)", function () {
  assert.deepStrictEqual(L.CATEGORIES, ["餐厅", "外卖", "咖啡甜点酒吧", "景点", "街道", "购物", "其他"]);
  assert.strictEqual(L.normalizeCategory("火锅"), "餐厅");
  assert.strictEqual(L.normalizeCategory("茶馆"), "咖啡甜点酒吧");
  assert.strictEqual(L.normalizeCategory("古寺"), "景点");
  assert.strictEqual(L.normalizeCategory("宽窄巷"), "街道");
  assert.strictEqual(L.normalizeCategory("未知东西"), "其他");
  assert.strictEqual(L.normalizeCategory(""), "其他");
  assert.deepStrictEqual(L.extractLocation({ city: "成都" }), { city: "成都", country: "中国", regionLabel: "中国 · 成都" });
  assert.deepStrictEqual(L.extractLocation({ address: "日本东京都示例区1-1" }), { city: "东京", country: "日本", regionLabel: "日本 · 东京" });
  assert.deepStrictEqual(L.extractLocation({ name: "朋友发来的小店" }), { city: "", country: "", regionLabel: "待补位置" });
});

u("import deduplication: all dup / partial dup / within-batch dup / favorites dup", function () {
  const existing = [
    { type: "place", nameZh: "示例拉面店", date: "2026-12-16", time: "12:30" },
    { type: "hotel", nameZh: "示例酒店", checkIn: "2026-12-18", checkOut: "2026-12-20" },
    { type: "train", number: "G89", fromNameZh: "北京西", nameZh: "成都东", departDate: "2026-12-18", departTime: "09:00" }
  ];
  const rAll = L.dedupTripItems(existing, [
    { type: "place", nameZh: "示例拉面店", date: "2026-12-16", time: "12:30" },
    { type: "train", number: "G89", fromNameZh: "北京西", nameZh: "成都东", departDate: "2026-12-18", departTime: "09:00" }
  ]);
  assert.strictEqual(rAll.allDup, true);
  assert.strictEqual(rAll.added.length, 0);
  assert.strictEqual(rAll.skipped, 2);
  assert.strictEqual(rAll.message, "这些已经在行程里了，没有重复加");
  const rPart = L.dedupTripItems(existing, [
    { type: "place", nameZh: "示例拉面店", date: "2026-12-16", time: "12:30" },
    { type: "place", nameZh: "示例甜品铺", date: "2026-12-17", time: "15:00" },
    { type: "place", nameZh: "示例甜品铺", date: "2026-12-17", time: "15:00" }
  ]);
  assert.strictEqual(rPart.allDup, false);
  assert.strictEqual(rPart.added.length, 1);
  assert.strictEqual(rPart.skipped, 2);
  assert.strictEqual(rPart.message, "已加进 1 个，另外 2 个已经有了，没有重复加");
  const fDup = L.dedupFavorites([{ name: "示例火锅", city: "成都" }], [{ name: "示例火锅", city: "成都" }, { name: "示例茶馆", city: "成都" }]);
  assert.strictEqual(fDup.added.length, 1);
  assert.strictEqual(fDup.skipped, 1);
});

u("favorites filter & 3-way grouping (region with 待补位置 last, time, 7 categories)", function () {
  const favs = [
    { id: "1", name: "朋友发来的小店", category: "", city: "", wish: { savedAt: "2026-12-05" } },
    { id: "2", name: "示例火锅", category: "餐厅", city: "成都", wish: { savedAt: "2026-12-18" } },
    { id: "3", name: "示例甜品铺", category: "咖啡甜点酒吧", city: "东京", wish: { savedAt: "2026-11-20" } }
  ];
  assert.deepStrictEqual(L.filterAndGroupFavorites(favs, { mode: "region" }).map((g) => g.label), ["中国 · 成都", "日本 · 东京", "待补位置"]);
  assert.deepStrictEqual(L.filterAndGroupFavorites(favs, { mode: "time" }).map((g) => g.label), ["2026年12月", "2026年11月"]);
  assert.deepStrictEqual(L.filterAndGroupFavorites(favs, { mode: "category" }).map((g) => g.label), ["餐厅", "咖啡甜点酒吧", "其他"]);
  const searched = L.filterAndGroupFavorites(favs, { mode: "region", query: "成都" });
  assert.strictEqual(searched.length, 1);
  assert.strictEqual(searched[0].items[0].name, "示例火锅");
});

u("footprints auto-aggregation from 去过了 (visit count + date copy)", function () {
  const trips = [{
    id: "t1", nameZh: "示例行程", items: [
      { id: "i1", type: "place", nameZh: "示例古寺", city: "东京", category: "景点", date: "2026-12-15", visitedManual: true },
      { id: "i2", type: "place", nameZh: "示例古寺", city: "东京", category: "景点", date: "2026-12-10", visitedManual: true },
      { id: "i3", type: "place", nameZh: "未去地点", city: "东京", category: "餐厅", date: "2026-12-28" }
    ]
  }];
  const fp = L.aggregateFootprints(trips, [], new Date("2026-12-18T12:00:00Z"));
  assert.strictEqual(fp.length, 1);
  assert.strictEqual(fp[0].count, 2);
  assert.strictEqual(fp[0].subText, "东京 · 去过 2 次 · 12月15日 去过");
});

u("post-add favorites picker: hotel 5km priority + meter/km formatting + airport/city match", function () {
  assert.strictEqual(L.formatHotelDistance(1.23), "离酒店 1.2 公里");
  assert.strictEqual(L.formatHotelDistance(0.5), "离酒店 500 米");
  assert.strictEqual(L.formatHotelDistance(0.08), "离酒店 80 米");
  const hotel = { type: "hotel", nameZh: "示例酒店", city: "成都", lat: 30.6586, lng: 104.0648 };
  const favs = [
    { id: "far", name: "示例博物馆", category: "景点", city: "成都", lat: 30.5850, lng: 104.0450, wish: { savedAt: "2026-12-10" } },
    { id: "near1", name: "示例火锅", category: "餐厅", city: "成都", lat: 30.6680, lng: 104.0710, wish: { savedAt: "2026-12-18" } },
    { id: "near2", name: "示例外卖小馆", category: "外卖", city: "成都", lat: 30.6780, lng: 104.0820, wish: { savedAt: "2026-12-16" } },
    { id: "inTrip", name: "已在行程店", category: "餐厅", city: "成都", lat: 30.6590, lng: 104.0650, wish: { savedAt: "2026-12-12" } },
    { id: "other", name: "示例甜品铺", category: "咖啡甜点酒吧", city: "东京", lat: 35.6762, lng: 139.6503, wish: { savedAt: "2026-12-08" } }
  ];
  const m = L.matchFavoritesForTrigger(hotel, favs, [{ type: "place", nameZh: "已在行程店" }]);
  assert.strictEqual(m.title, "你在成都收藏的地方");
  assert.deepStrictEqual(m.items.map((x) => x.id), ["near1", "near2", "far"]);
  assert.strictEqual(m.items[0].isNear, true);
  assert.strictEqual(m.items[2].isNear, false);
  const flight = { type: "flight", flightNo: "CA1234", fromCode: "PEK", toCode: "CTU", nameZh: "成都双流" };
  const mf = L.matchFavoritesForTrigger(flight, favs, []);
  assert.strictEqual(mf.city, "成都");
  assert.strictEqual(mf.title, "你在成都收藏的地方");
  assert.strictEqual(mf.items.length, 4);
});

u("paste-to-favorites parser handles plain WeChat text", function () {
  const parsed = L.parseFavoritesText("1. 示例火锅 - 成都\n2. 示例茶馆（成都）\n朋友发来的小店");
  assert.strictEqual(parsed.length, 3);
  assert.strictEqual(parsed[0].name, "示例火锅");
  assert.strictEqual(parsed[0].city, "成都");
  assert.strictEqual(parsed[1].name, "示例茶馆");
  assert.strictEqual(parsed[1].city, "成都");
  assert.strictEqual(parsed[2].name, "朋友发来的小店");
  assert.strictEqual(parsed[2].city, "");
});

u("headless Chrome E2E: tabs, 加交通, 收藏 add/filter, 足迹, post-hotel picker + undo, 0 Amap hits", async function () {
  const chromePath = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => fs.existsSync(p));
  if (!chromePath) { console.log("  skip  no headless chrome"); return; }
  const PORT = 18771;
  const DEBUG = 19771;
  const mime = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
  const server = http.createServer((req, res) => {
    const clean = (req.url || "/").split("?")[0];
    const file = path.join(root, clean === "/" ? "index.html" : clean.replace(/^\/+/, ""));
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  const userDir = "/tmp/chrome-v71-check-" + process.pid;
  const chrome = spawn(chromePath, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--remote-debugging-port=" + DEBUG, "--user-data-dir=" + userDir, "--window-size=390,844",
    "about:blank"
  ], { stdio: "ignore" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let amapHits = 0;
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch("http://127.0.0.1:" + DEBUG + "/json/version"); if (r.ok) break; } catch (e) {}
      if (i > 60) throw new Error("chrome cdp not up");
      await sleep(150);
    }
    const created = await fetch("http://127.0.0.1:" + DEBUG + "/json/new?about:blank", { method: "PUT" });
    const target = JSON.parse(await created.text());
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = {};
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id]; }
      else if (d.method === "Network.requestWillBeSent" && /amap\.com/.test(d.params.request.url)) amapHits += 1;
    };
    const send = (method, params) => new Promise((r) => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
    const ev = async (e) => {
      const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
      return r.result && r.result.result && r.result.result.value;
    };
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

    await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html?demo=v71-trip" });
    await sleep(900);
    const s1 = await ev("(function(){ var tabs = Array.from(document.querySelectorAll('#bottom-tabbar .tab-item')).map(function(b){ return b.textContent.trim(); }); document.getElementById('add-fab').click(); var amMain = document.getElementById('am-flight-main').textContent.trim(); var amSub = document.getElementById('am-flight-sub').textContent.trim(); document.getElementById('am-flight').click(); var tKinds = Array.from(document.querySelectorAll('#transport-kind-seg .v71-seg-btn')).map(function(b){ return b.textContent.trim(); }); return { hasOldBtn: !!document.getElementById('trip-add-btn'), tabs: tabs, amMain: amMain, amSub: amSub, tKinds: tKinds }; })()");
    assert.strictEqual(s1.hasOldBtn, false);
    assert.deepStrictEqual(s1.tabs, ["行程", "收藏", "足迹"]);
    assert.strictEqual(s1.amMain, "加交通");
    assert.strictEqual(s1.amSub, "飞机、火车、轮船、大巴都能加");
    assert.deepStrictEqual(s1.tKinds, ["飞机", "火车高铁", "轮船", "大巴班车"]);

    const s2 = await ev("(function(){ document.querySelector('[data-close=transport-sheet]').click(); document.getElementById('tab-fav').click(); var pillHidden = getComputedStyle(document.querySelector('.topbar .trip-line')).display === 'none'; var groupsBefore = Array.from(document.querySelectorAll('#fav-list .v71-group-label')).map(function(e){ return e.textContent.trim(); }); document.getElementById('fav-add-open').click(); document.getElementById('fav-name').value = '示例书店'; document.getElementById('fav-save-btn').click(); var hasNew = document.getElementById('fav-list').textContent.indexOf('示例书店') !== -1; document.getElementById('tab-foot').click(); var footText = document.getElementById('foot-list').textContent; return { pillHidden: pillHidden, groupsBefore: groupsBefore, hasNew: hasNew, footHasCount: footText.indexOf('去过 2 次') !== -1 }; })()");
    assert.strictEqual(s2.pillHidden, true, "trip pill hidden on 收藏 tab");
    assert.ok(s2.groupsBefore.indexOf("待补位置") === s2.groupsBefore.length - 1, "待补位置 at bottom");
    assert.strictEqual(s2.hasNew, true, "name-only favorite saved");
    assert.strictEqual(s2.footHasCount, true, "足迹 auto-aggregated visit count");

    await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html?demo=v71-picker" });
    await sleep(1600);
    const s3 = await ev("(function(){ var title = document.getElementById('fav-picker-title').textContent.trim(); var goBtn = document.getElementById('fav-picker-go'); var disabledInitially = goBtn.disabled; var rows = Array.from(document.querySelectorAll('#fav-picker-list .v71-picker-row')); var firstText = rows[0] ? rows[0].textContent.trim() : ''; rows[0].click(); var enabledAfter = !goBtn.disabled; var countBefore = document.querySelectorAll('#list-view .card').length; goBtn.click(); var toastMsg = document.getElementById('toast-msg').textContent.trim(); var countAfter = document.querySelectorAll('#list-view .card').length; document.getElementById('toast-undo').click(); var countUndo = document.querySelectorAll('#list-view .card').length; return { title: title, disabledInitially: disabledInitially, firstText: firstText, enabledAfter: enabledAfter, countBefore: countBefore, toastMsg: toastMsg, countAfter: countAfter, countUndo: countUndo }; })()");
    assert.strictEqual(s3.title, "你在成都收藏的地方");
    assert.strictEqual(s3.disabledInitially, true, "加进这趟 disabled when 0 checked");
    assert.ok(s3.firstText.indexOf("示例火锅") !== -1 && s3.firstText.indexOf("离酒店") !== -1);
    assert.strictEqual(s3.enabledAfter, true);
    assert.strictEqual(s3.toastMsg, "已加进 1 个");
    assert.strictEqual(s3.countAfter, s3.countBefore + 1);
    assert.strictEqual(s3.countUndo, s3.countBefore, "撤销 removes just-added item");
    assert.strictEqual(amapHits, 0, "empty keys → 0 Amap requests");
    ws.close();
  } finally {
    chrome.kill("SIGKILL");
    server.close();
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}
  }
});


u("review fix: parseFavoritesText classifies by name + note (一兰拉面（东京新宿）)", function () {
  const p = L.parseFavoritesText("一兰拉面（东京新宿）\n示例书店 - 朋友推荐\n示例老街 - 想逛");
  assert.strictEqual(p[0].name, "一兰拉面");
  assert.strictEqual(p[0].category, "餐厅");
  assert.strictEqual(p[1].category, "购物");
  assert.strictEqual(p[2].category, "街道");
  const src = fs.readFileSync(path.join(root, "v71-logic.js"), "utf8");
  assert.ok(src.indexOf('normalizeCategory((name || "") + " " + (note || ""))') !== -1);
});

u("review copy: v7.1 announcement (5 items), changelog quotes, picker default title, AI favorites prompt uses 7 categories", function () {
  assert.deepStrictEqual(V.ANNOUNCEMENT.bullets, [
    "全新暖白青绿配色，顶栏更简洁，底部固定「行程」「收藏」「足迹」",
    "『加机票』改叫『加交通』，飞机、火车高铁、轮船、大巴班车都能加",
    "新增「收藏」和「足迹」，能搜店名和城市，也能按地区、按时间、按分类切换",
    "加完交通或酒店，直接列出同城收藏自己勾；离酒店 5 公里内的排最前面并标距离",
    "重复导入同一段行程或收藏，不再多出重复卡片"
  ]);
  assert.strictEqual(V.CHANGELOG[0].lines[1], "新增：『加机票』改叫『加交通』，支持飞机、火车高铁、轮船、大巴班车");
  assert.ok(html.indexOf('<h2 id="fav-picker-title">附近你收藏的地方</h2>') !== -1);
  const Ai = require("./ai-prompt.js");
  const favText = Ai.TEXT_WITH_FAVORITES;
  ["地点/餐厅", "地点/外卖", "地点/咖啡甜点酒吧", "地点/景点", "地点/街道", "地点/购物", "地点/其他"].forEach((w) => assert.ok(favText.indexOf(w) !== -1, w));
  assert.ok(favText.indexOf("地点/自然") === -1, "old 地点/自然 removed from favorites prompt");
});

u("review UI: favorites action bar solid bg + 10px 16px padding; footprint subtitle wraps; toast padding 12px 16px", function () {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const bar = css.slice(css.indexOf(".v71-fav-actions {"), css.indexOf("}", css.indexOf(".v71-fav-actions {")));
  assert.ok(/padding:\s*10px 16px;/.test(bar) && /background:\s*#F8F7F4;/.test(bar));
  const sub = css.slice(css.indexOf(".v71-card-sub {"), css.indexOf("}", css.indexOf(".v71-card-sub {")));
  assert.ok(!/white-space:\s*nowrap/.test(sub) && !/text-overflow:\s*ellipsis/.test(sub));
  const toastIdx = css.indexOf("/* 深色撤销 Toast */");
  const toast = css.slice(toastIdx, css.indexOf("}", toastIdx));
  assert.ok(/padding:\s*12px 16px !important;/.test(toast));
});

u("review fix headless: manual 加交通 flight stores fromAirport/toAirport and renders no undefined; gmaps-ai + 收藏/ lines go to 收藏 with dedup", async function () {
  const chromePath = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => fs.existsSync(p));
  if (!chromePath) { console.log("  skip  no headless chrome"); return; }
  const PORT = 18781;
  const DEBUG = 19781;
  const mime = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
  const server = http.createServer((req, res) => {
    const clean = (req.url || "/").split("?")[0];
    const file = path.join(root, clean === "/" ? "index.html" : clean.replace(/^\/+/, ""));
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  const userDir = "/tmp/chrome-v71-review-" + process.pid;
  const chrome = spawn(chromePath, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--remote-debugging-port=" + DEBUG, "--user-data-dir=" + userDir, "--window-size=390,844", "about:blank"], { stdio: "ignore" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch("http://127.0.0.1:" + DEBUG + "/json/version"); if (r.ok) break; } catch (e) {}
      if (i > 60) throw new Error("chrome cdp not up");
      await sleep(150);
    }
    const created = await fetch("http://127.0.0.1:" + DEBUG + "/json/new?about:blank", { method: "PUT" });
    const target = JSON.parse(await created.text());
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pending = {};
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id]; } };
    const send = (method, params) => new Promise((r) => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
    const ev = async (e) => {
      const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600));
      return r.result && r.result.result && r.result.result.value;
    };
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Network.enable");
    await send("Network.setBlockedURLs", { urls: ["*nominatim*", "*amap*", "*postcodes*"] });

    const stateExpr = "(function(){ var t = TripApp.getTrips(); var cur = t.filter(function(x){ return x.id === (TripApp.currentTrip ? TripApp.currentTrip().id : ''); })[0] || t[0]; var st = TripApp.exportState ? TripApp.exportState() : null; var places = st && st.places ? st.places : []; return { items: (cur.items || []).map(function(it){ return { type: it.type, nameZh: it.nameZh, fromAirport: it.fromAirport, toAirport: it.toAirport, fromNameZh: it.fromNameZh, favorite: !!it.favorite }; }), favs: places.filter(function(p){ return p && p.wish; }).map(function(p){ return p.name; }), cards: Array.from(document.querySelectorAll('#list-view .card')).map(function(c){ return c.textContent.replace(/\\s+/g, ' '); }), toast: (document.getElementById('toast-msg') || {}).textContent || '', favVisible: !document.getElementById('fav-view').hidden }; })()";

    // (a) manual flight + ground
    await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html?demo=v71-trip" });
    await sleep(900);
    await ev("(function(){ document.getElementById('add-fab').click(); document.getElementById('am-flight').click(); document.getElementById('transport-number').value='CA4101'; document.getElementById('transport-from').value='北京'; document.getElementById('transport-to').value='成都'; document.getElementById('transport-date').value='2026-12-20'; document.getElementById('transport-time').value='09:00'; document.getElementById('transport-arr-time').value='12:00'; document.getElementById('transport-save').click(); return true; })()");
    await sleep(600);
    const f1 = await ev(stateExpr);
    const fl = f1.items.filter((x) => x.type === "flight");
    assert.strictEqual(fl.length, 1, "manual flight added");
    assert.strictEqual(fl[0].fromAirport, "北京");
    assert.strictEqual(fl[0].toAirport, "成都");
    assert.ok(f1.cards.some((c) => c.indexOf("CA4101") !== -1 && c.indexOf("北京") !== -1 && c.indexOf("成都") !== -1), "flight card shows route: " + JSON.stringify(f1.cards));
    assert.ok(!f1.cards.some((c) => /undefined/.test(c)), "no undefined on flight card");

    await ev("(function(){ document.getElementById('add-fab').click(); document.getElementById('am-flight').click(); document.querySelector('#transport-kind-seg [data-tkind=train]').click(); document.getElementById('transport-number').value='G89'; document.getElementById('transport-from').value='北京西'; document.getElementById('transport-to').value='成都东'; document.getElementById('transport-date').value='2026-12-21'; document.getElementById('transport-save').click(); return true; })()");
    await sleep(600);
    const f2 = await ev(stateExpr);
    assert.ok(f2.items.some((x) => x.type === "train"), "manual train added");
    assert.ok(!f2.cards.some((c) => /undefined/.test(c)), "no undefined on train card");

    // (b1) gmaps-ai route
    await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html?demo=v71-trip" });
    await sleep(900);
    const before = await ev(stateExpr);
    await ev("(function(){ document.getElementById('add-fab').click(); document.getElementById('am-gmaps').click(); document.getElementById('gmaps-ai').click(); var ta = document.getElementById('add-text'); ta.value = '地点/餐厅 | 示例串串店 | 成都市锦江区示例街 1 号 |  |\\n地点/景点 | 示例火锅 | 成都市锦江区示例街 12 号 |  |'; document.getElementById('add-go').click(); return true; })()");
    await sleep(2500);
    const g1 = await ev(stateExpr);
    assert.strictEqual(g1.items.length, before.items.length, "gmaps-ai import must not add trip cards");
    assert.ok(g1.favs.indexOf("示例串串店") !== -1, "gmaps-ai place saved to 收藏: " + JSON.stringify(g1.favs));
    assert.strictEqual(g1.favs.filter((n) => n === "示例火锅").length, 1, "duplicate 示例火锅 not added twice");
    assert.ok(/收藏/.test(g1.toast), "toast mentions 收藏: " + g1.toast);

    // (b2) 收藏/ lines in a normal structured import
    await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html?demo=v71-trip" });
    await sleep(900);
    const b2 = await ev(stateExpr);
    await ev("(function(){ document.getElementById('add-fab').click(); document.getElementById('am-friend-paste').click(); document.getElementById('friend-paste-text').value = '收藏/咖啡甜点酒吧 | 示例奶茶铺 | 日本东京都示例区 3 号 |  | 朋友推荐\\n地点/街道 | 示例小巷 | 日本东京都示例区 4 号 | 2026-12-19 |'; document.getElementById('friend-paste-btn').click(); return true; })()");
    await sleep(2500);
    const g2 = await ev(stateExpr);
    assert.ok(g2.favs.indexOf("示例奶茶铺") !== -1, "收藏/ line saved to 收藏: " + JSON.stringify(g2.favs));
    assert.ok(!g2.items.some((x) => x.nameZh === "示例奶茶铺"), "收藏/ line not added to trip");
    assert.ok(g2.items.some((x) => x.nameZh === "示例小巷"), "normal place still goes to trip: " + JSON.stringify(g2.items));
    assert.strictEqual(g2.items.length, b2.items.length + 1);
    ws.close();
  } finally {
    chrome.kill("SIGKILL");
    server.close();
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}
  }
});

(async function () {
  for (const [name, fn] of queue) await check(name, fn);
  console.log("\n" + passed + " passed, " + failed + " failed");
  if (failed) process.exit(1);
})();
