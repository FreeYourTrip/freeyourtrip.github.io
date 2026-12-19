/**
 * v7.0：去过了、短备注 + 详细备注和照片、导入谷歌地图收藏、我的行程置顶/拖动/···、
 * 『↓ 怎么去』补到还没定哪天/待确认日期、不再自动弹教程、按钮三档、空行程、分享弹窗按钮、拖动贴边自动滚。
 * 用法：node check-v70.js（后半段用 headless Chrome 跑真实页面）
 * 只用假数据。
 */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

const root = __dirname;
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const B = require("./backup.js");
global.BackupUtil = B;
const S = require("./share-link.js");
const V = require("./version.js");
const Visited = require("./visited.js");
const P = require("./photos.js");
const G = require("./gmaps-import.js");
const T = require("./trip-order.js");
const E = require("./drag-scroll.js");
const Legs = require("./legs.js");
const html = read("index.html");
const tl = read("timeline.js");
const css = read("styles.css");
const sw = read("sw.js");

let passes = 0;
let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    passes += 1;
    console.log("PASS  " + name);
  } catch (err) {
    failures += 1;
    console.log("FAIL  " + name);
    console.log("      " + (err && err.stack ? err.stack : err));
  }
}

const unit = [];
function u(name, fn) { unit.push([name, fn]); }

u("version v7.0 / 2026-12-17 / shell v23; new files in index + sw", function () {
  assert.strictEqual(V.APP_VERSION, "v7.1");
  assert.strictEqual(V.APP_DATE, "2026-12-18");
  assert.strictEqual(V.SHELL_CACHE, "xingcheng-map-shell-v24");
  assert.ok(sw.indexOf('"xingcheng-map-shell-v24"') !== -1);
  ["visited.js", "photos.js", "trip-order.js", "drag-scroll.js", "gmaps-import.js"].forEach(function (f) {
    assert.ok(html.indexOf('src="./' + f + '"') !== -1, f + " in index.html");
    assert.ok(sw.indexOf('"./' + f + '"') !== -1, f + " in sw.js");
  });
  assert.strictEqual(V.CHANGELOG[0].version, "v7.1");
  assert.strictEqual(V.ANNOUNCEMENT.title, "v7.1 更新");
});

u("CSP script-src unchanged", function () {
  const m = html.match(/script-src ([^;"]+)/);
  assert.ok(m);
  assert.strictEqual(m[1].trim(), "'self' 'unsafe-eval' https://webapi.amap.com https://restapi.amap.com");
});

u("no auto tutorial: first open never shows help; a new version announces once", function () {
  assert.deepStrictEqual(V.decideOnOpen({ lastSeen: null, hasTrips: false, helpHidden: false }), { show: "none", markSeenNow: true });
  assert.strictEqual(V.decideOnOpen({ lastSeen: "v6.1.3", current: "v7.0" }).show, "announce");
  assert.strictEqual(V.decideOnOpen({ lastSeen: "v7.0", current: "v7.0" }).show, "none");
  assert.notStrictEqual(V.decideOnOpen({ lastSeen: null, hasTrips: true }).show, "help");
  assert.ok(html.indexOf('id="help-top-btn"') === -1, "使用说明 removed from header");
  assert.ok(html.indexOf('id="help-open-btn"') !== -1 && html.indexOf('data-sub="不会用时点这里"') !== -1, "使用说明 stays in 设置");
});

u("exact copy: empty trip, share modal, receive share, add menu, settings, 我的行程, 去过, 备注, 恢复备份", function () {
  assert.ok(tl.indexOf('EMPTY_TRIP_COPY = { title: "这趟还是空的", btn: "＋ 添加第一个地点" }') !== -1);
  assert.ok(html.indexOf('id="share-link-go">发链接<') !== -1);
  assert.ok(html.indexOf('id="share-link-text">链接打不开？改发文字<') !== -1);
  assert.ok(html.indexOf("拿到链接的人都能看到这趟行程，照片不会发出去") !== -1);
  assert.strictEqual(S.COPY.copyToApp, "已装到桌面？复制行程");
  assert.strictEqual(S.COPY.copiedToApp, "已复制。回到桌面的 Free Your Trip，点『＋ 添加』，再点『粘贴朋友发来的行程』");
  assert.strictEqual(G.COPY.row, "导入 Google 地图收藏");
  assert.strictEqual(G.COPY.rowSub, "把谷歌地图里存的店搬过来");
  assert.strictEqual(G.COPY.ai, "截图交给 AI 整理");
  assert.strictEqual(G.COPY.aiSub, "最省事");
  assert.strictEqual(G.COPY.file, "导入谷歌导出的文件");
  assert.strictEqual(G.COPY.fileSub, "从 Google Takeout 下载的文件");
  assert.strictEqual(G.COPY.ok(3), "已导入 3 个地点");
  assert.strictEqual(G.COPY.bad, "这个文件读不出来，请选谷歌导出的文件");
  assert.ok(html.indexOf('data-sub="用『完整备份』存的文件，找回全部行程">恢复备份<') !== -1);
  assert.strictEqual(T.COPY.pin, "置顶");
  assert.strictEqual(T.COPY.unpin, "取消置顶");
  assert.strictEqual(T.COPY.rename, "改名");
  assert.strictEqual(T.COPY.remove, "删除");
  assert.strictEqual(T.COPY.delTitle("示例行程"), "删掉「示例行程」？删了找不回");
  assert.strictEqual(T.COPY.delOk, "删除");
  assert.strictEqual(T.COPY.delCancel, "先不删");
  assert.deepStrictEqual(Visited.COPY, { mark: "标成去过", done: "✓ 去过了", auto: "按日期自动标的" });
  assert.ok(tl.indexOf("写点什么，比如要排队、几点关门") !== -1);
  assert.strictEqual(P.COPY.entry, "详细备注和照片 ›");
  assert.strictEqual(P.COPY.entryWith(2), "已存 2 张照片 ›");
  assert.strictEqual(P.COPY.title, "详细备注");
  assert.strictEqual(P.COPY.placeholder, "想记多少都行");
  assert.strictEqual(P.COPY.add, "＋ 加照片");
  assert.strictEqual(P.COPY.addSub, "照片只存在这台手机里，备份和分享都不带照片");
  assert.strictEqual(P.COPY.delAsk, "删掉这张照片？");
  assert.ok(tl.indexOf("待确认日期") !== -1);
  const rc = JSON.stringify(B.RESTORE_COPY);
  ["把备份里的行程加进来？手机里现有的行程都会留着", "加进来", "取消", "要不要用备份把手机里的行程整个换掉？现在的行程会全部删掉，找不回", "整个换掉", "不用了"].forEach(function (s) {
    assert.ok(rc.indexOf(s) !== -1, "restore copy " + s);
  });
  assert.ok(tl.indexOf('overwrite: "用备份的替换", copy: "另存一份"') !== -1);
  assert.ok(tl.indexOf("」已经有了，要怎么办？") !== -1);
});

u("3-tier buttons: primary / secondary / helper", function () {
  assert.ok(/\.primary-btn\s*\{[^}]*background:\s*#0F9D8A/i.test(css), "primary teal");
  assert.ok(/\.primary-btn\s*\{[^}]*font-size:\s*15px/.test(css));
  assert.ok(/\.primary-btn\s*\{[^}]*height:\s*48px/.test(css));
  assert.ok(/\.secondary-btn\s*\{[^}]*border:\s*1px solid #E3E7EC/i.test(css));
  assert.ok(/\.secondary-btn\s*\{[^}]*color:\s*#16332F/i.test(css));
  assert.ok(/\.helper-text\s*\{[^}]*font-size:\s*13px[^}]*color:\s*#6B7A8F/i.test(css));
});

u("connectors: navPillSpec hides only when an end has no name/address/coords", function () {
  const a = { id: "a", type: "place", nameZh: "示例甲", lat: 1, lng: 1 };
  const c = { id: "c", type: "place", nameZh: "示例丙", lat: 1.1, lng: 1.1 };
  const blank = { id: "b", type: "place", nameZh: "" };
  assert.ok(Legs.navPillSpec(a, c).show);
  assert.ok(!Legs.navPillSpec(a, blank).show);
  assert.ok(!Legs.navPillSpec(blank, c).show);
  assert.ok(/out \+= groupNavPillsHtml\(item, items\[i \+ 1\]\)/.test(tl), "undated/pending blocks draw pills between neighbours");
});

u("Visited: auto by date, pending never, manual wins both ways", function () {
  const now = new Date(2026, 11, 17, 12, 0);
  assert.strictEqual(Visited.isVisited({ type: "place", date: "2026-12-16" }, now), true);
  assert.strictEqual(Visited.isVisited({ type: "place", date: "2026-12-17" }, now), false);
  assert.strictEqual(Visited.isVisited({ type: "place", date: "2026-12-18" }, now), false);
  assert.strictEqual(Visited.isVisited({ type: "place" }, now), false);
  assert.strictEqual(Visited.isVisited({ type: "place", date: "2026-12-01", pendingDate: true }, now), false);
  assert.strictEqual(Visited.isVisited({ type: "hotel", checkIn: "2026-12-10", checkOut: "2026-12-16" }, now), true);
  assert.strictEqual(Visited.isVisited({ type: "hotel", checkIn: "2026-12-10", checkOut: "2026-12-18" }, now), false);
  assert.strictEqual(Visited.isVisited({ type: "flight", departDate: "2026-12-17", departTime: "08:00", arriveDate: "2026-12-17", arriveTime: "10:00" }, now), true);
  assert.strictEqual(Visited.isVisited({ type: "flight", departDate: "2026-12-17", departTime: "18:00", arriveDate: "2026-12-17", arriveTime: "20:00" }, now), false);
  assert.strictEqual(Visited.visitedSource({ type: "place", date: "2026-12-01" }, now), "auto");
  const past = { type: "place", date: "2026-12-01" };
  Visited.toggle(past, now);
  assert.strictEqual(past.visitedManual, false);
  assert.strictEqual(Visited.isVisited(past, now), false);
  assert.strictEqual(Visited.visitedSource(past, now), "");
  Visited.toggle(past, now);
  assert.ok(!("visitedManual" in past), "toggling back to the date-based state returns to auto");
  assert.strictEqual(Visited.visitedSource(past, now), "auto");
  const future = { type: "place", date: "2027-01-01" };
  Visited.toggle(future, now);
  assert.strictEqual(future.visitedManual, true);
  assert.strictEqual(Visited.visitedSource(future, now), "manual");
});

u("PhotoStore: limits, fitSize, ids, strip, collect", function () {
  assert.strictEqual(P.DB_NAME, "wishlist-map-photos-v1");
  assert.strictEqual(P.MAX_SIDE, 1280);
  assert.strictEqual(P.QUALITY, 0.75);
  assert.strictEqual(P.MAX_PHOTOS_PER_ITEM, 9);
  assert.deepStrictEqual(P.fitSize(4000, 3000), { width: 1280, height: 960 });
  assert.deepStrictEqual(P.fitSize(800, 600), { width: 800, height: 600 });
  assert.strictEqual(P.roomFor({ photoIds: ["a", "b"] }), 7);
  assert.strictEqual(P.roomFor({ photoIds: Array(9).fill("x") }), 0);
  assert.notStrictEqual(P.newPhotoId(), P.newPhotoId());
  const trips = [{ id: "t", items: [{ id: "i1", photoIds: ["p1", "p2"] }, { id: "i2", photoIds: ["p2", "p3"] }] }];
  assert.deepStrictEqual(P.collectPhotoIds(trips), ["p1", "p2", "p3"]);
  const stripped = P.stripPhotos({ trips: trips });
  assert.ok(JSON.stringify(stripped).indexOf("photoIds") === -1);
  assert.ok(JSON.stringify(trips).indexOf("photoIds") !== -1, "original untouched");
});

u("share link / share text / full backup never carry photos", async function () {
  const state = {
    trips: [{ id: "t1", nameZh: "示例行程", items: [
      { id: "i1", type: "place", nameZh: "示例咖啡馆", date: "2026-12-20", lat: 31.2, lng: 121.4, note: "示例短备注", noteDetail: "示例长备注", photoIds: ["ph1", "ph2"], visitedManual: true }
    ] }],
    places: [], activeTripId: "t1"
  };
  const payload = S.sanitizePayload(S.buildSharePayload(state, {}));
  const js = JSON.stringify(payload);
  assert.ok(js.indexOf("photoIds") === -1 && js.indexOf("ph1") === -1, "share payload has no photos");
  assert.ok(js.indexOf("visitedManual") === -1);
  assert.ok(js.indexOf("示例长备注") === -1, "notes off by default");
  const withNotes = JSON.stringify(S.sanitizePayload(S.buildSharePayload(state, { notes: true })));
  assert.ok(withNotes.indexOf("ph1") === -1, "notes on still no photos");
  const data = await S.encode(payload);
  const text = S.makeTextBlock(S.summarize(payload), data);
  const back = await S.decode(data);
  assert.ok(JSON.stringify(back).indexOf("photoIds") === -1, "share text decodes without photos");
  assert.ok(text.indexOf("ph1") === -1);
  const full = B.stripPhotoFields(JSON.parse(JSON.stringify({ trips: state.trips })));
  assert.ok(JSON.stringify(full).indexOf("photoIds") === -1, "full backup strips photos");
  assert.ok(/function downloadFullBackup\(\) \{\s*var payload = fullBackupPayload\(\);/.test(read("backup.js")));
});

u("Google Takeout CSV: quotes, coords from URL, list name from file", function () {
  const csv = "\uFEFFTitle,Note,URL,Comment\n" +
    '"示例面馆, 本店",要排队,https://www.google.com/maps/place/Sample/data=!3d35.6895!4d139.6917,\n' +
    "示例书店,,https://www.google.com/maps/search/?api=1&query=35.1,139.2,好看\n" +
    ',,"https://www.google.com/maps/place/%E7%A4%BA%E4%BE%8B%E5%85%AC%E5%9B%AD/@35.2,139.3,17z",\n';
  const r = G.parseFile(csv, "示例收藏.csv");
  assert.ok(r, "parsed");
  assert.strictEqual(r.listName, "示例收藏");
  assert.strictEqual(r.places.length, 3);
  assert.strictEqual(r.places[0].nameZh, "示例面馆, 本店");
  assert.strictEqual(r.places[0].lat, 35.6895);
  assert.strictEqual(r.places[0].lng, 139.6917);
  assert.ok((r.places[0].note || "").indexOf("要排队") !== -1);
  assert.strictEqual(r.places[2].nameZh, "示例公园");
  assert.strictEqual(r.places[2].lat, 35.2);
  r.places.forEach(function (p) { assert.strictEqual(p.type, "place"); });
  assert.strictEqual(G.parseFile("hello world", "x.csv"), null);
  assert.strictEqual(G.parseFile("{not json", "x.json"), null);
  assert.strictEqual(G.ACCEPT, ".csv,.json,.geojson");
  assert.ok(html.indexOf('accept=".csv,.json,.geojson"') !== -1);
});

u("Google Takeout GeoJSON: [lng,lat], Location fields, 0,0 ignored", function () {
  const gj = JSON.stringify({ type: "FeatureCollection", features: [
    { type: "Feature", geometry: { type: "Point", coordinates: [139.7, 35.6] }, properties: { Title: "示例寿司", "Google Maps URL": "https://maps.google.com/?cid=1", Location: { Address: "示例地址 1-2-3" } } },
    { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: { Location: { "Business Name": "示例神社", Address: "示例地址 4" }, Comment: "早去" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: {} }
  ] });
  const r = G.parseFile(gj, "Saved Places.json");
  assert.ok(r);
  assert.strictEqual(r.places.length, 2);
  const a = r.places[0];
  assert.strictEqual(a.nameZh, "示例寿司");
  assert.strictEqual(a.lat, 35.6);
  assert.strictEqual(a.lng, 139.7);
  assert.strictEqual(a.address, "示例地址 1-2-3");
  assert.strictEqual(r.places[1].nameZh, "示例神社");
  assert.strictEqual(r.places[1].lat, undefined, "0,0 ignored");
});

u("TripOrder: pinned first, togglePin, move clamped within group", function () {
  const trips = [{ id: "a" }, { id: "b" }, { id: "c", pinned: true }, { id: "d" }];
  assert.deepStrictEqual(T.normalize(trips).map((t) => t.id), ["c", "a", "b", "d"]);
  let l = T.togglePin(trips, "d");
  assert.deepStrictEqual(l.map((t) => t.id), ["d", "c", "a", "b"]);
  l = T.togglePin(l, "d");
  assert.deepStrictEqual(l.map((t) => t.id), ["c", "d", "a", "b"]);
  l = T.move(l, "b", 0);
  assert.deepStrictEqual(l.map((t) => t.id), ["c", "b", "d", "a"], "unpinned cannot jump above pinned");
  l = T.move(l, "b", 99);
  assert.deepStrictEqual(l.map((t) => t.id), ["c", "d", "a", "b"]);
  assert.ok(T.sameOrder(l, l.slice()));
});

u("EdgeScroll: 64px edge, speed grows toward edge, 0 in the middle", function () {
  assert.strictEqual(E.EDGE_PX, 64);
  assert.strictEqual(E.speedFor(400, 0, 800), 0);
  assert.ok(E.speedFor(10, 0, 800) < 0);
  assert.ok(E.speedFor(790, 0, 800) > 0);
  assert.ok(Math.abs(E.speedFor(2, 0, 800)) > Math.abs(E.speedFor(60, 0, 800)));
  assert.strictEqual(E.speedFor(65, 0, 800), 0);
  assert.strictEqual(E.LOCK_CLASS, "is-drag-scrolling");
  assert.ok(/html\.is-drag-scrolling[^{]*\{[^}]*overscroll-behavior:\s*none/.test(css), "pull-to-refresh blocked while dragging");
  assert.ok(tl.indexOf("EdgeScroll.create") !== -1);
});

u("trips list CSS: handle #94A3B8, ··· 36×36, popover r12 + shadow, delete red, lift", function () {
  assert.ok(/\.trip-handle\s*\{/.test(css) && /#94A3B8/i.test(css));
  assert.ok(/\.trip-more\s*\{[^}]*width:\s*36px[^}]*height:\s*36px/.test(css));
  assert.ok(/\.trip-more\s*\{[^}]*background:\s*#F1F5F9/i.test(css));
  assert.ok(/\.trip-menu\s*\{[^}]*border-radius:\s*12px/.test(css));
  assert.ok(/0 8px 24px rgba\(22,\s*51,\s*47,\s*0\.12\)/.test(css));
  assert.ok(/scale\(1\.02\)/.test(css));
  assert.ok(/#DC2626/i.test(css));
});

u("photo UI CSS: 3-col grid gap 8, textarea ≥120, note input h40 r10; visited card fades only inner content", function () {
  assert.ok(/repeat\(3,/.test(css) && /\.photo-grid\s*\{[^}]*gap:\s*8px/.test(css));
  assert.ok(/min-height:\s*120px/.test(css));
  assert.ok(/\.note-input\s*\{[^}]*height:\s*40px/.test(css) && /\.note-input\s*\{[^}]*border-radius:\s*10px/.test(css));
  assert.ok(!/\.card\.is-visited[^{]*\{\s*opacity:\s*0?\.65/.test(css), "outer card is not translucent");
  assert.ok(/\.card\.is-visited:not\(\.is-open\) \{[^}]*background:\s*#FFFFFF[^}]*opacity:\s*1/.test(css), "outer visited card white, opacity 1");
  assert.ok(/\.card\.is-visited:not\(\.is-open\) > \.card-main,[^{]*\{[^}]*opacity:\s*0?\.62/.test(css), "inner content opacity 0.62");
  assert.ok(html.indexOf('id="note-photo-file"') !== -1 && html.indexOf('accept="image/*"') !== -1);
});


u("review UI: 看位置 auto width, textarea resize none, ··· menu border", function () {
  assert.ok(/\.card-nav \.nav-look \{[^}]*width:\s*auto[^}]*padding:\s*6px 12px[^}]*white-space:\s*nowrap/.test(css));
  assert.ok(/\.note-detail-text \{[^}]*resize:\s*none/.test(css));
  assert.ok(!/\.note-detail-text \{[^}]*resize:\s*vertical/.test(css));
  assert.ok(/\.trip-menu \{[^}]*border:\s*1px solid #E3E7EC/.test(css));
});

u("review TA: dated day subheads when 待确认日期 is shown; pending cards can show 带我去", function () {
  assert.ok(/var showAll = agenda \|\| \(selectedDay === "all" && pending\.length > 0\);/.test(tl));
  assert.ok(tl.indexOf("else if (pendingLine && goBtn)") !== -1);
});

u("review copy: 「先看这 4 条」; announcement 「界面重新整理，不用看教程也能上手」", function () {
  assert.ok(tl.indexOf('title: "先看这 4 条"') !== -1);
  assert.ok(tl.indexOf('title: "新手先看这 4 条"') === -1);
  assert.strictEqual(V.ANNOUNCEMENT.bullets[0], "全新暖白青绿配色，顶栏更简洁，底部固定「行程」「收藏」「足迹」");
});

u("IT review: Google Takeout file over 5MB is rejected before reading", function () {
  const h = tl.slice(tl.indexOf('file.addEventListener("change"'), tl.indexOf('reader.readAsText(f, "utf-8")'));
  assert.ok(h.indexOf("if (f.size > 5 * 1024 * 1024)") !== -1, "size guard before readAsText");
  assert.ok(h.indexOf("showToast(GMAPS_COPY.bad") !== -1, "existing error toast");
});

u("review TA: sourceUrl only accepts Google Maps https links", function () {
  ["https://www.google.com/maps/place/Sample", "https://www.google.com/maps?q=1,2", "https://maps.google.com/?cid=123", "https://maps.app.goo.gl/abc123"].forEach(function (u) {
    assert.strictEqual(G.safeSourceUrl(u), u, u);
  });
  ["https://goo.gl/maps/abc123", "https://goo.gl/maps", "https://goo.gl/maps/abc?x=1"].forEach(function (u) {
    assert.strictEqual(G.safeSourceUrl(u), u, "accept " + u);
  });
  ["https://goo.gl/other", "https://goo.gl/mapsx", "https://goo.gl/", "https://goo.gl", "http://goo.gl/maps/abc", "https://goo.gl.evil.example/maps/a", "https://www.goo.gl/maps/a"].forEach(function (u) {
    assert.strictEqual(G.safeSourceUrl(u), "", "reject " + u);
  });
  const goo = G.parseFile("Title,Note,URL\n示例面馆,,https://goo.gl/maps/abc123\n", "示例.csv");
  assert.strictEqual(goo.places[0].sourceUrl, "https://goo.gl/maps/abc123");
  ["javascript:alert(1)", "http://www.google.com/maps/place/x", "https://evil.example/maps", "https://www.google.com/search?q=x", "https://www.google.com/mapsx", "https://maps.google.com.evil.example/", "https://maps.app.goo.gl", "data:text/html,x", ""].forEach(function (u) {
    assert.strictEqual(G.safeSourceUrl(u), "", "reject " + u);
  });
  const ok = G.parseFile("Title,Note,URL\n示例面馆,,https://maps.app.goo.gl/abc123\n", "示例.csv");
  assert.strictEqual(ok.places[0].sourceUrl, "https://maps.app.goo.gl/abc123");
  const bad = G.parseFile("Title,Note,URL\n示例面馆,,https://evil.example/x\n", "示例.csv");
  assert.strictEqual(bad.places[0].sourceUrl, undefined, "non-Google URL not stored");
});

u("review TA: sourceUrl-only item counts as located for navPillSpec", function () {
  const a = { id: "a", type: "place", nameZh: "示例甲", lat: 35.6, lng: 139.7 };
  const s = { id: "s", type: "place", nameZh: "示例乙", sourceUrl: "https://maps.app.goo.gl/abc123" };
  const bad = { id: "x", type: "place", nameZh: "", sourceUrl: "javascript:alert(1)" };
  const blank = { id: "y", type: "place", nameZh: "" };
  assert.ok(Legs.navPillSpec(a, s).show, "sourceUrl-only is located");
  assert.ok(!Legs.navPillSpec(a, bad).show, "blank + unsafe URL is not located");
  assert.ok(!Legs.navPillSpec(a, blank).show, "blank item is not located");
});

/* ---------------- headless ---------------- */
async function headless() {
  const chromePath = ["google-chrome", "google-chrome-stable", "chromium"].find(function (c) {
    try { require("child_process").execFileSync("which", [c], { stdio: "ignore" }); return true; } catch (e) { return false; }
  });
  if (!chromePath) throw new Error("chrome not found");
  const PORT = 8774;
  const DEBUG = 9344;
  const MIME = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
  let amapHits = 0;
  const server = http.createServer((req, res) => {
    let pth = decodeURIComponent((req.url || "/").split("?")[0]);
    if (pth === "/") pth = "/index.html";
    const file = path.join(root, pth);
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end("no"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  const userDir = "/tmp/chrome-v70-check-" + process.pid;
  const chrome = spawn(chromePath, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--remote-debugging-port=" + DEBUG, "--user-data-dir=" + userDir, "--window-size=390,844",
    "about:blank"
  ], { stdio: "ignore" });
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
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id]; }
      else if (d.method === "Network.requestWillBeSent" && /amap\.com/.test(d.params.request.url)) amapHits += 1;
    };
    const send = (method, params) => new Promise((r) => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
    const ev = async (e) => {
      const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600));
      return r.result && r.result.result && r.result.result.value;
    };
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

    /* 1) 第一次打开、空行程：不弹教程，空状态按钮打开添加菜单 */
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "if (!sessionStorage.getItem('v70-seeded')) { sessionStorage.setItem('v70-seeded','1'); localStorage.clear(); }" });
    await send("Page.navigate", { url: "http://127.0.0.1:" + PORT + "/index.html" });
    await sleep(1600);
    const first = await ev(`(function(){
      function vis(id){ var e=document.getElementById(id); return !!(e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden"); }
      var r = { help: vis("help-sheet"), announce: vis("announce-sheet"),
        headerHelp: !!document.getElementById("help-top-btn"), trips: TripApp.getTrips().length };
      var btn = document.getElementById("empty-add-btn");
      r.emptyBtn = btn ? btn.textContent.trim() : "";
      var title = btn && btn.parentNode ? btn.parentNode.textContent : "";
      r.emptyTitle = title.indexOf("这趟还是空的") !== -1;
      r.lastSeen = localStorage.getItem("wishlist-map-last-seen-version-v1");
      if (btn) btn.click();
      r.menu = vis("add-menu");
      var gm = document.getElementById("am-gmaps");
      r.gmRow = gm ? gm.textContent.replace(/\\s+/g," ").trim() : "";
      return r;
    })()`);
    assert.strictEqual(first.help, false, "tutorial must not auto-open");
    assert.strictEqual(first.announce, false, "no announcement on first open");
    assert.strictEqual(first.headerHelp, false);
    assert.strictEqual(first.emptyBtn, "＋ 添加第一个地点");
    assert.ok(first.emptyTitle, "empty title");
    assert.strictEqual(first.lastSeen, "v7.1", "first open marks the version as seen");
    assert.ok(first.menu, "empty-state button opens 添加 menu");
    assert.ok(first.gmRow.indexOf("导入 Google 地图收藏") !== -1 && first.gmRow.indexOf("把谷歌地图里存的店搬过来") !== -1, first.gmRow);
    assert.strictEqual(amapHits, 0, "empty keys → 0 Amap requests");

    /* 2) 谷歌收藏子页 + 文件导入 */
    const gm = await ev(`(async function(){
      document.getElementById("am-gmaps").click();
      var s = document.getElementById("gmaps-sheet");
      var r = { open: !!(s && !s.hidden), text: s ? s.textContent.replace(/\\s+/g," ") : "" };
      TripApp.importGmapsText("Title,Note,URL\\n示例面馆,,https://www.google.com/maps/place/x/@35.6,139.7,17z\\n示例书店,,\\n", "示例收藏.csv");
      await new Promise(function(r){ setTimeout(r, 60); });
      var m = document.getElementById("toast-msg");
      r.toast = m ? m.textContent : "";
      r.trip = TripApp.currentTrip() ? TripApp.currentTrip().nameZh : "";
      r.n = TripApp.currentTrip() ? TripApp.currentTrip().items.length : 0;
      TripApp.importGmapsText("garbage", "x.csv");
      await new Promise(function(r){ setTimeout(r, 60); });
      r.bad = m ? m.textContent : "";
      return r;
    })()`);
    assert.ok(gm.open, "gmaps sub-sheet opens");
    ["截图交给 AI 整理", "最省事", "导入谷歌导出的文件", "从 Google Takeout 下载的文件"].forEach((s) => assert.ok(gm.text.indexOf(s) !== -1, s));
    assert.strictEqual(gm.toast, "已导入 2 个收藏");
    assert.strictEqual(gm.n, 0, "v7.1 gmaps imports to 收藏, not trip");
    
    assert.strictEqual(gm.bad, "这个文件读不出来，请选谷歌导出的文件");

    /* 3) 连接线 */
    const legs = await ev(`(async function(){
      function hide(){ ["announce-sheet","help-sheet","add-menu","add-sheet","gmaps-sheet","trips-sheet","confirm-sheet"].forEach(function(id){ var e=document.getElementById(id); if(e) e.hidden=true; }); }
      function pills(sel){ var s=document.querySelector(sel); return s ? s.querySelectorAll(".leg-pill").length : -1; }
      function cards(sel){ return Array.prototype.map.call(document.querySelectorAll(sel+" .card[data-item]"), function(c){ return c.getAttribute("data-item"); }); }
      function load(items){
        TripApp.importState({ trips:[{ id:"lt", nameZh:"示例连接", items: items }], places:[], activeTripId:"lt", examplesLoaded:true }, "replace");
        if (document.getElementById("tab-trip")) document.getElementById("tab-trip").click(); TripApp.selectDay("all", true); TripApp.refresh(); hide();
      }
      var r = {};
      load([
        { id:"u1", type:"place", nameZh:"示例甲", lat:35.60, lng:139.70 },
        { id:"u2", type:"place", nameZh:"示例乙", lat:35.61, lng:139.71 },
        { id:"u3", type:"place", nameZh:"示例丙", lat:35.62, lng:139.72 },
        { id:"q1", type:"place", nameZh:"示例丁", pendingDate:true, dateRaw:"待确认日期", lat:35.63, lng:139.73 },
        { id:"q2", type:"place", nameZh:"示例戊", pendingDate:true, dateRaw:"待确认日期", lat:35.64, lng:139.74 },
        { id:"d1", type:"place", nameZh:"示例己", date:"2026-12-20", lat:35.65, lng:139.75 },
        { id:"d2", type:"place", nameZh:"示例庚", date:"2026-12-20", lat:35.66, lng:139.76 }
      ]);
      r.undated = pills("#day-undated");
      r.pending = pills("#day-pending");
      r.dated = pills("#day-2026-12-20");
      r.pendingHead = (document.querySelector("#day-pending h3") || {}).textContent || "";
      var card = document.querySelector('#day-undated .card[data-item="u1"]');
      r.undatedBorder = card ? getComputedStyle(card).borderLeftWidth + "/" + getComputedStyle(card).borderTopStyle : "";
      TripApp.reorderGroup("", ["u3","u1","u2"], "u3");
      var c = document.getElementById("confirm-sheet"); if (c && !c.hidden) document.getElementById("confirm-cancel").click();
      await new Promise(function(r){ setTimeout(r, 30); });
      TripApp.importState(JSON.parse(localStorage.getItem("wishlist-map-data-v2")), "replace"); TripApp.selectDay("all", true); TripApp.refresh(); hide();
      r.afterDragOrder = cards("#day-undated").join(",");
      r.afterDrag = pills("#day-undated");
      load([
        { id:"a", type:"place", nameZh:"示例甲", lat:35.60, lng:139.70 },
        { id:"b", type:"place", nameZh:"", note:"示例" },
        { id:"c", type:"place", nameZh:"示例丙", lat:35.62, lng:139.72 }
      ]);
      r.abc = pills("#day-undated");
      r.abcCards = cards("#day-undated").length;
      return r;
    })()`);
    console.log("      · connectors " + JSON.stringify(legs));
    assert.strictEqual(legs.undated, 2, "还没定哪天: 3 places → 2 connectors");
    assert.strictEqual(legs.afterDragOrder, "u3,u1,u2");
    assert.strictEqual(legs.afterDrag, 2, "connectors survive drag + reload");
    assert.strictEqual(legs.pending, 1, "待确认日期 gets connectors too");
    assert.strictEqual(legs.dated, 1);
    assert.ok(legs.pendingHead.indexOf("待确认日期") !== -1, legs.pendingHead);
    assert.strictEqual(legs.abc, 0, "A / B(no location) / C → 0 connectors, no bridging");

    /* 4) AI 卡片 */
    const ai = await ev(`(async function(){
      function shown(id){ var e=document.getElementById(id); return !!(e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden"); }
      function close(){ document.querySelector('[data-close="add-sheet"]').click(); }
      var r = {};
      TripApp.openAddFor("place");
      document.getElementById("ai-big-btn").click();
      r.expanded = shown("ai-help");
      close();
      await new Promise(function(r){ setTimeout(r, 50); });
      TripApp.openAddFor("place");
      r.reopened = shown("ai-help");
      r.search1 = shown("place-search");
      close();
      TripApp.openAddFor("hotel");
      r.hotelAi = shown("ai-big-btn");
      r.hotelAiOpen = shown("ai-help");
      close();
      TripApp.openAddFor("whole");
      r.wholeAi = shown("ai-help");
      r.wholeSearch = shown("place-search");
      close();
      await new Promise(function(r){ setTimeout(r, 50); });
      TripApp.openAddFor("place");
      r.afterWhole = shown("ai-help");
      r.afterWholeSearch = shown("place-search");
      close();
      return r;
    })()`);
    console.log("      · ai " + JSON.stringify(ai));
    assert.ok(ai.expanded, "AI card expands");
    assert.strictEqual(ai.reopened, false, "AI card collapsed after close/reopen");
    assert.ok(ai.search1, "加地点 has search box");
    assert.ok(ai.hotelAi, "加酒店 has the same AI card");
    assert.strictEqual(ai.hotelAiOpen, false);
    assert.ok(ai.wholeAi, "整份行程截图 opens AI");
    assert.strictEqual(ai.wholeSearch, false, "整份行程截图 has no search box");
    assert.strictEqual(ai.afterWhole, false);
    assert.ok(ai.afterWholeSearch, "AI-only resets");

    /* 5) 分享弹窗按钮 + 收到分享的复制按钮 */
    const share = await ev(`(async function(){
      TripApp.importState({ trips:[{ id:"st", nameZh:"示例分享", items:[{ id:"s1", type:"place", nameZh:"示例咖啡馆", lat:35.6, lng:139.7, photoIds:["fake-ph"] }] }], places:[], activeTripId:"st", examplesLoaded:true }, "replace");
      TripApp.refresh();
      ShareLink.openComposer();
      await new Promise(function(r){ setTimeout(r, 80); });
      var go = document.getElementById("share-link-go"), alt = document.getElementById("share-link-text");
      var a = go.getBoundingClientRect(), b = alt.getBoundingClientRect();
      var cs = getComputedStyle(alt);
      var r = { go: go.textContent.trim(), alt: alt.textContent.trim(), gap: Math.round(b.top - a.bottom),
        border: cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor, bg: cs.backgroundColor,
        hint: document.getElementById("share-link-hint").textContent.trim() };
      document.getElementById("share-link-sheet").hidden = true;
      var payload = ShareLink.sanitizePayload(ShareLink.buildSharePayload(TripApp.exportState(), {}));
      r.sharePhotos = JSON.stringify(payload).indexOf("fake-ph") !== -1;
      return r;
    })()`);
    console.log("      · share " + JSON.stringify(share));
    assert.strictEqual(share.go, "发链接");
    assert.strictEqual(share.alt, "链接打不开？改发文字");
    assert.ok(share.gap >= 11 && share.gap <= 13, "secondary button 12px below 发链接, got " + share.gap);
    assert.ok(/^1px solid rgb\(227, 231, 236\)$/.test(share.border), share.border);
    assert.strictEqual(share.bg, "rgb(255, 255, 255)");
    assert.strictEqual(share.hint, "拿到链接的人都能看到这趟行程，照片不会发出去");
    assert.strictEqual(share.sharePhotos, false, "share never includes photos");

    const friend = await ev(`(async function(){
      var payload = ShareLink.sanitizePayload(ShareLink.buildSharePayload({ trips:[{ id:"ft", nameZh:"示例朋友行程", items:[{ id:"f1", type:"place", nameZh:"示例公园", lat:35.6, lng:139.7 }] }], places:[], activeTripId:"ft" }, {}));
      var data = await ShareLink.encode(payload);
      var copied = "";
      try { Object.defineProperty(navigator, "clipboard", { configurable:true, value:{ writeText:function(t){ copied=t; return Promise.resolve(); }, readText:function(){ return Promise.resolve(""); } } }); } catch (e) {}
      location.hash = ShareLink.makeLink(data).split("#")[1] || "";
      await ShareLink.consumeIncoming();
      await new Promise(function(r){ setTimeout(r, 150); });
      var sheet = document.getElementById("friend-share-sheet");
      var save = document.getElementById("friend-share-save"), cp = document.getElementById("friend-share-copy");
      var r = { open: !!(sheet && !sheet.hidden), cp: cp ? cp.textContent.trim() : "" };
      if (r.open) {
        var a = save.getBoundingClientRect(), b = cp.getBoundingClientRect();
        r.gap = Math.round(b.top - a.bottom);
        cp.click();
        await new Promise(function(r){ setTimeout(r, 200); });
        var m = document.getElementById("toast-msg");
        r.toast = m ? m.textContent : "";
        r.copiedLen = copied.length; r.copiedHead = copied.slice(0, 60); r.copied = copied.length > 20 && !!ShareLink.parseTextBlock(copied);
      }
      if (sheet) sheet.hidden = true;
      return r;
    })()`);
    console.log("      · friend " + JSON.stringify(friend));
    assert.ok(friend.open, "friend share sheet open");
    assert.strictEqual(friend.cp, "已装到桌面？复制行程");
    assert.ok(friend.gap >= 9 && friend.gap <= 11, "copy button 10px below primary, got " + friend.gap);
    assert.strictEqual(friend.toast, "已复制。回到桌面的 Free Your Trip，点『＋ 添加』，再点『粘贴朋友发来的行程』");
    assert.ok(friend.copied, "share text copied");

    /* 6) 去过了 + 短备注 */
    const card = await ev(`(async function(){
      function hide(){ ["announce-sheet","help-sheet","add-menu","add-sheet","trips-sheet","confirm-sheet","friend-share-sheet"].forEach(function(id){ var e=document.getElementById(id); if(e) e.hidden=true; }); }
      TripApp.importState({ trips:[{ id:"vt", nameZh:"示例去过", items:[
        { id:"old", type:"place", nameZh:"示例老街", date:"2020-01-02", lat:35.6, lng:139.7 },
        { id:"new", type:"place", nameZh:"示例新馆", date:"2099-01-02", lat:35.61, lng:139.71 }
      ] }], places:[], activeTripId:"vt", examplesLoaded:true }, "replace");
      TripApp.selectDay("all", true); TripApp.refresh(); hide();
      function cardEl(id){ return document.querySelector('.card[data-item="'+id+'"]'); }
      function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
      var r = {};
      r.oldVisited = cardEl("old").classList.contains("is-visited");
      r.oldOpacity = getComputedStyle(cardEl("old")).opacity;
      r.oldBg = getComputedStyle(cardEl("old")).backgroundColor;
      r.oldInner = getComputedStyle(cardEl("old").querySelector(".card-main")).opacity;
      r.newVisited = cardEl("new").classList.contains("is-visited");
      cardEl("new").querySelector("[data-expand]").click();
      await wait(50);
      r.detailOpened = !document.getElementById("detail-sheet") || !document.getElementById("detail-sheet").hidden;
      var extra = cardEl("new").querySelector("[data-visited]");
      r.pillShown = !!(extra && extra.getClientRects().length);
      var pill = cardEl("new").querySelector("[data-visited]");
      r.pill = pill ? pill.textContent.trim() : "";
      var ni = cardEl("new").querySelector("[data-note-input]");
      r.placeholder = ni ? ni.getAttribute("placeholder") : "";
      var link = cardEl("new").querySelector("[data-note-detail]");
      r.link = link ? link.textContent.trim() : "";
      if (ni) { ni.focus(); ni.value = "示例短备注"; ni.dispatchEvent(new Event("input", { bubbles:true })); }
      await wait(500);
      var st = JSON.parse(localStorage.getItem("wishlist-map-data-v2"));
      r.savedNote = st.trips[0].items.filter(function(x){ return x.id==="new"; })[0].note;
      TripApp.toggleVisited("new");
      await wait(30);
      r.manualVisited = cardEl("new").classList.contains("is-visited");
      st = JSON.parse(localStorage.getItem("wishlist-map-data-v2"));
      r.manualFlag = st.trips[0].items.filter(function(x){ return x.id==="new"; })[0].visitedManual;
      TripApp.toggleVisited("old");
      await wait(30);
      r.oldAfterManual = cardEl("old").classList.contains("is-visited");
      TripApp.toggleVisited("old");
      await wait(30);
      if (!cardEl("old").querySelector(".visited-auto") || !cardEl("old").querySelector(".visited-auto").getClientRects().length) { cardEl("old").querySelector("[data-expand]").click(); await wait(50); }
      r.oldPill = (cardEl("old").querySelector("[data-visited]") || {}).textContent || "";
      r.autoCaption = (cardEl("old").querySelector(".visited-auto") || {}).textContent || "";
      return r;
    })()`);
    console.log("      · visited " + JSON.stringify(card));
    assert.ok(card.oldVisited, "past date auto 去过了");
    assert.strictEqual(card.oldOpacity, "1", "outer visited card stays opaque");
    assert.strictEqual(card.oldBg, "rgb(255, 255, 255)");
    assert.strictEqual(card.oldInner, "0.62", "inner content faded to 0.62");
    assert.strictEqual(card.newVisited, false);
    assert.strictEqual(card.pill, "标成去过");
    assert.ok(card.pillShown, "visited pill visible in the expanded card");
    assert.strictEqual(card.placeholder, "写点什么，比如要排队、几点关门");
    assert.strictEqual(card.link, "详细备注和照片 ›");
    assert.strictEqual(card.savedNote, "示例短备注", "short note saved on input");
    assert.ok(card.manualVisited, "manual mark");
    assert.strictEqual(card.manualFlag, true);
    assert.strictEqual(card.oldAfterManual, false, "manual un-mark beats auto");
    assert.ok(card.oldPill.indexOf("去过了") !== -1, card.oldPill);
    assert.strictEqual(card.autoCaption.trim(), "按日期自动标的");

    /* 7) 详细备注 + 照片（IndexedDB） */
    const photo = await ev(`(async function(){
      function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
      function item(){ var st = JSON.parse(localStorage.getItem("wishlist-map-data-v2")); return st.trips[0].items.filter(function(x){ return x.id==="new"; })[0]; }
      var r = {};
      TripApp.openNoteSheet("new");
      var sheet = document.getElementById("note-sheet");
      r.open = !!(sheet && !sheet.hidden);
      r.title = document.getElementById("note-sheet-title").textContent;
      r.taPh = document.getElementById("note-detail-text").getAttribute("placeholder");
      r.sub = document.getElementById("note-photo-sub").textContent;
      var cv = document.createElement("canvas"); cv.width = 2000; cv.height = 1000;
      var ctx = cv.getContext("2d"); ctx.fillStyle = "#0F9D8A"; ctx.fillRect(0, 0, 2000, 1000);
      var blob = await new Promise(function(res){ cv.toBlob(res, "image/png"); });
      var file = new File([blob], "fake.png", { type: "image/png" });
      var res = await TripApp.addPhotosFromInput({ files: [file] });
      r.added = res && res.added ? res.added.length : 0;
      var it = item();
      r.ids = (it.photoIds || []).length;
      r.lsHasBlob = localStorage.getItem("wishlist-map-data-v2").indexOf("data:image") !== -1;
      var stored = await PhotoStore.get(it.photoIds[0]);
      r.mime = stored && stored.type;
      var bmp = await createImageBitmap(stored);
      r.w = bmp.width; r.h = bmp.height;
      r.dbIds = (await PhotoStore.allIds()).length;
      await wait(100);
      r.cells = document.querySelectorAll("#note-photo-grid .photo-cell").length;
      r.addBtn = !!document.querySelector("#note-photo-grid [data-photo-add]");
      var payload = ShareLink.sanitizePayload(ShareLink.buildSharePayload(TripApp.exportState(), { notes: true }));
      r.shareHas = JSON.stringify(payload).indexOf(it.photoIds[0]) !== -1;
      r.backupHas = JSON.stringify(BackupUtil.fullBackupPayload()).indexOf(it.photoIds[0]) !== -1;
      document.querySelector("#note-photo-grid [data-photo-del]").click();
      await wait(30);
      r.confirmTitle = document.getElementById("confirm-title").textContent;
      document.getElementById("confirm-ok").click();
      await wait(250);
      r.afterDel = (await PhotoStore.allIds()).length;
      r.afterIds = (item().photoIds || []).length;
      var ta = document.getElementById("note-detail-text");
      ta.value = "示例长备注";
      ta.dispatchEvent(new Event("blur"));
      r.detail = item().noteDetail;
      await PhotoStore.put("orphan-1", blob);
      await PhotoStore.gc(TripApp.getTrips());
      r.orphanGone = (await PhotoStore.allIds()).indexOf("orphan-1") === -1;
      var closer = document.querySelector('[data-close="note-sheet"]'); if (closer) closer.click();
      return r;
    })()`);
    console.log("      · photo " + JSON.stringify(photo));
    assert.ok(photo.open);
    assert.strictEqual(photo.title, "详细备注");
    assert.strictEqual(photo.taPh, "想记多少都行");
    assert.strictEqual(photo.sub, "照片只存在这台手机里，备份和分享都不带照片");
    assert.strictEqual(photo.added, 1);
    assert.strictEqual(photo.ids, 1, "only the photo id is on the item");
    assert.strictEqual(photo.lsHasBlob, false, "no image data in localStorage");
    assert.strictEqual(photo.mime, "image/jpeg");
    assert.strictEqual(Math.max(photo.w, photo.h), 1280, "longest side 1280");
    assert.strictEqual(photo.dbIds, 1);
    assert.strictEqual(photo.cells, 1);
    assert.ok(photo.addBtn);
    assert.strictEqual(photo.shareHas, false, "share (even with notes) has no photos");
    assert.strictEqual(photo.backupHas, false, "full backup has no photos");
    assert.strictEqual(photo.confirmTitle, "删掉这张照片？");
    assert.strictEqual(photo.afterDel, 0);
    assert.strictEqual(photo.afterIds, 0);
    assert.strictEqual(photo.detail, "示例长备注");
    assert.ok(photo.orphanGone, "orphan photo cleaned");

    /* 8) 我的行程 */
    const trips = await ev(`(async function(){
      function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
      ["note-sheet","confirm-sheet"].forEach(function(id){ var e=document.getElementById(id); if(e) e.hidden=true; });
      TripApp.importState({ trips:[
        { id:"t1", nameZh:"示例东京", items:[] }, { id:"t2", nameZh:"示例大阪", items:[] }, { id:"t3", nameZh:"示例京都", items:[] }
      ], places:[], activeTripId:"t1", examplesLoaded:true }, "replace");
      TripApp.refresh();
      TripApp.openTrips();
      function rows(){ return Array.prototype.map.call(document.querySelectorAll("#trips-sheet [data-trip-row]"), function(li){ return li.getAttribute("data-trip-row"); }).join(","); }
      var r = { start: rows() };
      var h = document.querySelector("#trips-sheet [data-trip-handle]");
      r.handleW = h ? Math.round(h.getBoundingClientRect().width) : 0;
      var more = document.querySelector('#trips-sheet [data-trip-more="t3"]');
      r.moreSize = more ? Math.round(more.getBoundingClientRect().width) + "x" + Math.round(more.getBoundingClientRect().height) : "";
      more.click();
      await wait(30);
      var menu = document.getElementById("trip-menu");
      r.menu = menu ? Array.prototype.map.call(menu.querySelectorAll("button"), function(b){ return b.textContent.trim(); }).join("|") : "";
      menu.querySelector("[data-trip-pin]").click();
      await wait(30);
      r.afterPin = rows();
      r.pinIcon = !!document.querySelector('#trips-sheet [data-trip-row="t3"] svg.trip-pin');
      TripApp.moveTripTo("t2", 1);
      r.afterMove = rows();
      TripApp.moveTripTo("t1", 0);
      r.clamped = rows();
      var st = JSON.parse(localStorage.getItem("wishlist-map-data-v2"));
      r.stored = st.trips.map(function(t){ return t.id; }).join(",");
      r.storedPin = st.trips.filter(function(t){ return t.pinned; }).map(function(t){ return t.id; }).join(",");
      document.querySelector('#trips-sheet [data-trip-more="t3"]').click();
      await wait(30);
      r.menu2 = Array.prototype.map.call(document.getElementById("trip-menu").querySelectorAll("button"), function(b){ return b.textContent.trim(); }).join("|");
      document.querySelector("#trip-menu [data-trip-delete]").click();
      await wait(30);
      r.delTitle = document.getElementById("confirm-title").textContent;
      r.delOk = document.getElementById("confirm-ok").textContent.trim();
      r.delCancel = document.getElementById("confirm-cancel").textContent.trim();
      document.getElementById("confirm-cancel").click();
      r.afterCancel = TripApp.getTrips().length;
      return r;
    })()`);
    console.log("      · trips " + JSON.stringify(trips));
    assert.strictEqual(trips.start, "t1,t2,t3");
    assert.ok(trips.handleW >= 24, "6-dot handle");
    assert.strictEqual(trips.moreSize, "36x36");
    assert.strictEqual(trips.menu, "置顶|改名|删除");
    assert.strictEqual(trips.afterPin, "t3,t1,t2", "pinned on top");
    assert.ok(trips.pinIcon, "pin icon");
    assert.strictEqual(trips.afterMove, "t3,t2,t1");
    assert.strictEqual(trips.clamped, "t3,t1,t2", "unpinned stays under pinned");
    assert.strictEqual(trips.stored, "t3,t1,t2", "order persisted");
    assert.strictEqual(trips.storedPin, "t3");
    assert.strictEqual(trips.menu2, "取消置顶|改名|删除");
    assert.strictEqual(trips.delTitle, "删掉「示例京都」？删了找不回");
    assert.strictEqual(trips.delOk, "删除");
    assert.strictEqual(trips.delCancel, "先不删");
    assert.strictEqual(trips.afterCancel, 3, "先不删 keeps the trip");

    /* 9) 拖动贴边自动滚（真实页面里的 rAF 滚动器） */
    const edge = await ev(`(async function(){
      var box = document.createElement("div");
      box.style.cssText = "position:fixed;left:0;top:0;width:200px;height:300px;overflow:auto;z-index:9999";
      box.innerHTML = '<div style="height:3000px"></div>';
      document.body.appendChild(box);
      var y = 295;
      var s = EdgeScroll.create({ container: function(){ return box; }, point: function(){ return { y: y }; } });
      s.start();
      await new Promise(function(r){ setTimeout(r, 300); });
      var down = box.scrollTop;
      var locked = document.documentElement.classList.contains("is-drag-scrolling");
      y = 150;
      await new Promise(function(r){ setTimeout(r, 50); });
      var mid0 = box.scrollTop;
      await new Promise(function(r){ setTimeout(r, 150); });
      var mid = box.scrollTop - mid0;
      s.stop();
      var unlocked = !document.documentElement.classList.contains("is-drag-scrolling");
      box.remove();
      return { down: down, mid: mid, locked: locked, unlocked: unlocked };
    })()`);
    console.log("      · edge " + JSON.stringify(edge));
    assert.ok(edge.down > 0, "scrolls near the bottom edge");
    assert.strictEqual(edge.mid, 0, "no scroll away from edges");
    assert.ok(edge.locked && edge.unlocked, "overscroll lock while dragging");


    /* review: 带我去 / 怎么去 同一规则；sourceUrl 直开；待确认日期下有日期小标题；看位置不裁 */
    const review = await ev(`(async function(){
      function hide(){ ["announce-sheet","help-sheet","add-menu","add-sheet","trips-sheet","confirm-sheet","note-sheet","share-link-sheet"].forEach(function(id){ var e=document.getElementById(id); if(e) e.hidden=true; }); }
      function go(id){ var c=document.querySelector('.card[data-item="'+id+'"]'); var b=c && c.querySelector(".card-go-btn"); return b ? { href: b.getAttribute("href"), target: b.getAttribute("target"), rel: b.getAttribute("rel") } : null; }
      function pillAfter(id){ var c=document.querySelector('.card[data-item="'+id+'"]'); var n=c && c.nextElementSibling; return !!(n && n.classList.contains("conn-slot") && n.querySelector(".leg-pill")); }
      function hrefAfter(id){ var c=document.querySelector('.card[data-item="'+id+'"]'); var n=c && c.nextElementSibling; var a=n && n.querySelector(".leg-pill"); return a ? { href: a.getAttribute("href"), target: a.getAttribute("target"), rel: a.getAttribute("rel") } : null; }
      function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
      TripApp.importState({ trips:[{ id:"rv", nameZh:"示例互审", items:[
        { id:"k1", type:"place", nameZh:"示例甲", lat:35.60, lng:139.70 },
        { id:"k2", type:"place", nameZh:"只有名字" },
        { id:"k3", type:"place", nameZh:"示例丙", lat:35.62, lng:139.72 },
        { id:"k4", type:"place", nameZh:"示例链接店", sourceUrl:"https://maps.app.goo.gl/abc123" },
        { id:"k5", type:"place", nameZh:"示例坏链", sourceUrl:"javascript:alert(1)" },
        { id:"q1", type:"place", nameZh:"示例待确认", address:"示例地址 1", pendingDate:true, dateRaw:"周末看天气", lat:35.69, lng:139.70 },
        { id:"q2", type:"place", nameZh:"示例待确认二", address:"示例地址 2", pendingDate:true, dateRaw:"周末看天气" },
        { id:"d1", type:"place", nameZh:"示例古寺", date:"2026-12-15", lat:35.71, lng:139.79 },
        { id:"f1", type:"flight", nameZh:"EX1", departDate:"2026-12-14", departTime:"08:00", fromAirport:"HND", toAirport:"ITM" }
      ] }], places:[], activeTripId:"rv", examplesLoaded:true }, "replace");
      TripApp.selectDay("all", true); TripApp.refresh(); hide();
      var r = {};
      ["k1","k2","k3","k4","k5","q1","q2","d1"].forEach(function(id){ r["go_"+id] = go(id); r["pillAfter_"+id] = pillAfter(id); });
      r.pillToK4 = hrefAfter("k3");
      var d = document.getElementById("day-2026-12-15");
      r.dayHead = d && d.querySelector(".day-subhead") ? d.querySelector(".day-subhead").textContent.trim() : "";

      TripApp.importState({ trips:[{ id:"rv2", nameZh:"示例空白", items:[
        { id:"a1", type:"place", nameZh:"示例甲", lat:35.60, lng:139.70 },
        { id:"b1", type:"place", nameZh:"", note:"示例" },
        { id:"c1", type:"place", nameZh:"示例丙", lat:35.62, lng:139.72 }
      ] }], places:[], activeTripId:"rv2", examplesLoaded:true }, "replace");
      TripApp.selectDay("all", true); TripApp.refresh(); hide();
      r.blankGo = go("b1");
      r.blankPillBefore = pillAfter("a1");
      r.blankPillAfter = pillAfter("b1");
      r.aGo = !!go("a1");
      /* 看位置 */
      TripApp.importState({ trips:[{ id:"rv", nameZh:"示例互审", items:[
        { id:"q1", type:"place", nameZh:"示例待确认", address:"示例地址 1", pendingDate:true, dateRaw:"周末看天气", lat:35.69, lng:139.70 },
        { id:"d1", type:"place", nameZh:"示例古寺", date:"2026-12-15", lat:35.71, lng:139.79 }
      ] }], places:[], activeTripId:"rv", examplesLoaded:true }, "replace");
      TripApp.selectDay("all", true); TripApp.refresh(); hide();
      var c3 = document.querySelector('.card[data-item="d1"] [data-expand]'); c3.click(); await wait(60);
      var look = document.querySelector('.card[data-item="d1"] .card-nav .nav-look');
      if (look) { var cs = getComputedStyle(look); r.look = { w: Math.round(look.getBoundingClientRect().width), sw: look.scrollWidth, width: cs.width, pad: cs.paddingTop + " " + cs.paddingRight, ws: cs.whiteSpace }; }
      var ta = document.getElementById("note-detail-text"); r.resize = ta ? getComputedStyle(ta).resize : "";
      return r;
    })()`);
    console.log("      · review " + JSON.stringify(review));
    assert.ok(review.go_k1, "located item shows 带我去");
    assert.ok(review.go_k2, "name-only item shows 带我去 (searches by name), same as before");
    assert.ok(review.pillAfter_k1 && review.pillAfter_k2, "name-only item also gets ↓ 怎么去, same rule as 带我去");
    assert.ok(review.go_k3 && review.pillAfter_k3, "located → sourceUrl-only: both shown");
    assert.ok(review.go_k4, "sourceUrl-only item shows 带我去");
    assert.strictEqual(review.go_k4.href, "https://maps.app.goo.gl/abc123");
    assert.strictEqual(review.go_k4.target, "_blank");
    assert.strictEqual(review.go_k4.rel, "noopener noreferrer");
    assert.strictEqual(review.pillToK4.href, "https://maps.app.goo.gl/abc123", "↓ 怎么去 into sourceUrl-only opens the link");
    assert.strictEqual(review.pillToK4.rel, "noopener noreferrer");
    assert.ok(review.go_k5 && review.go_k5.href.indexOf("javascript:") !== 0, "unsafe sourceUrl is never opened");
    assert.ok(review.go_q1 && review.go_q2, "pending cards with location show 带我去");
    assert.ok(review.pillAfter_q1, "pending pair with location: ↓ 怎么去");
    assert.ok(/12月15日|12\/15/.test(review.dayHead), "dated day header shown under 待确认日期: " + review.dayHead);
    assert.ok(review.aGo);
    assert.strictEqual(review.blankGo, null, "item with no location shows no 带我去");
    assert.strictEqual(review.blankPillBefore, false, "…and no ↓ 怎么去 before it");
    assert.strictEqual(review.blankPillAfter, false, "…and no ↓ 怎么去 after it");
    assert.ok(review.look, "看位置 rendered");
    assert.strictEqual(review.look.pad, "6px 12px");
    assert.strictEqual(review.look.ws, "nowrap");
    assert.ok(review.look.sw <= review.look.w + 1, "看位置 content not clipped");
    assert.strictEqual(review.resize, "none");

    /* IT 互审：谷歌导出文件超过 5MB 不读，提示原有错误文案 */
    const big = await ev(`(async function(){
      function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
      function put(file){
        var inp = document.getElementById("gmaps-file-input");
        var dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files;
        inp.dispatchEvent(new Event("change"));
      }
      function toast(){ var m=document.getElementById("toast-msg"); return m ? m.textContent : ""; }
      function n(){ var t=TripApp.getTrips(); var c=0; t.forEach(function(x){ c += x.items.length; }); return c; }
      var r = {};
      var bigText = "Title,Note,URL\\n" + "示例大文件店,,\\n" + new Array(Math.ceil(5.2 * 1024 * 1024)).fill("x").join("");
      var bigFile = new File([bigText], "示例大文件.csv", { type: "text/csv" });
      r.bigSize = bigFile.size;
      var n0 = n();
      put(bigFile);
      await wait(400);
      r.bigToast = toast();
      r.bigAdded = n() - n0;
      var small = new File(["Title,Note,URL\\n示例小文件店,,\\n"], "示例小文件.csv", { type: "text/csv" });
      n0 = n();
      put(small);
      await wait(400);
      r.smallToast = toast();
      r.smallAdded = n() - n0;
      return r;
    })()`);
    console.log("      · bigfile " + JSON.stringify(big));
    assert.ok(big.bigSize > 5 * 1024 * 1024);
    assert.strictEqual(big.bigToast, "这个文件读不出来，请选谷歌导出的文件");
    assert.strictEqual(big.bigAdded, 0, "oversized file not imported");
    assert.strictEqual(big.smallToast, "已导入 1 个收藏", "small file still imports");
    assert.strictEqual(big.smallToast, "已导入 1 个收藏");

    assert.strictEqual(amapHits, 0, "still 0 Amap requests with empty keys");
    ws.close();
  } finally {
    try { chrome.kill("SIGKILL"); } catch (e) {}
    server.close();
    await sleep(300);
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}
  }
}

(async function main() {
  for (const [name, fn] of unit) await check(name, fn);
  await check("headless: no tutorial, empty state, gmaps import, connectors, AI reset, share buttons, visited/notes/photos, trips menu, edge scroll", headless);
  console.log(failures ? ("FAIL  " + failures + " failed, " + passes + " passed") : ("PASS  " + passes + " checks"));
  process.exit(failures ? 1 : 0);
})().catch(function (err) {
  console.log("FAIL  check-v70 runner\n      " + (err && err.stack ? err.stack : err));
  process.exit(1);
});
