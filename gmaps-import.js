/**
 * v7.0 导入 Google 地图收藏（谷歌导出的文件，Google Takeout）：全在手机里解析，不上传。
 * 支持：
 *   - 收藏列表 CSV（Takeout「已保存」里每个列表一个 .csv，列名 Title / Note / URL / Tags / Comment）；
 *   - 「已加星标的地点」GeoJSON / JSON（features[].properties.Title / Location / Google Maps URL，geometry.coordinates = [经度, 纬度]）。
 * 列表名：文件名（去掉扩展名）；GeoJSON 里有列表名属性就用属性。
 */
(function (root) {
  "use strict";

  var COPY = {
    row: "导入 Google 地图收藏",
    rowSub: "把谷歌地图里存的店搬过来",
    title: "导入 Google 地图收藏",
    ai: "截图交给 AI 整理",
    aiSub: "最省事",
    file: "导入谷歌导出的文件",
    fileSub: "从 Google Takeout 下载的文件",
    ok: function (n) { return "已导入 " + n + " 个地点"; },
    bad: "这个文件读不出来，请选谷歌导出的文件",
    aiTitle: "截图交给 AI，搬来谷歌地图收藏",
    aiStep2: "打开谷歌地图里的收藏列表，一屏一屏截图；打开你常用的 AI，先粘贴，再把截图发过去"
  };

  function stripBom(s) { return String(s == null ? "" : s).replace(/^\uFEFF/, ""); }

  /** 简单 CSV：支持引号、引号里的逗号和换行、"" 转义 */
  function parseCsv(text) {
    var s = stripBom(text);
    var rows = [];
    var row = [];
    var cell = "";
    var q = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else q = false;
        } else cell += c;
        continue;
      }
      if (c === '"') { q = true; continue; }
      if (c === ",") { row.push(cell); cell = ""; continue; }
      if (c === "\r") continue;
      if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; continue; }
      cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ""; }); });
  }

  function validLatLng(lat, lng) {
    return typeof lat === "number" && typeof lng === "number" && isFinite(lat) && isFinite(lng) &&
      Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  }

  /** 从谷歌地图网址里找坐标：!3d纬度!4d经度、/@纬度,经度、?q=纬度,经度 */
  function coordsFromUrl(url) {
    var u = String(url || "");
    var m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(u);
    if (!m) m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(u);
    if (!m) m = /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i.exec(u);
    if (!m) return null;
    var lat = Number(m[1]), lng = Number(m[2]);
    return validLatLng(lat, lng) ? { lat: lat, lng: lng } : null;
  }

  /** 网址里 /place/店名/ 那一段 */
  function nameFromUrl(url) {
    var m = /\/maps\/place\/([^/?#]+)/.exec(String(url || ""));
    if (!m) return "";
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")).trim(); } catch (err) { return m[1].replace(/\+/g, " ").trim(); }
  }

  function listNameFromFile(fileName) {
    var base = String(fileName || "").split(/[\\/]/).pop() || "";
    base = base.replace(/\.(csv|json|geojson)$/i, "").trim();
    return base;
  }

  function clean(s, max) {
    var t = String(s == null ? "" : s).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
    return max && t.length > max ? t.slice(0, max) : t;
  }

  function makePlace(o) {
    var name = clean(o.name, 120) || nameFromUrl(o.url) || clean(o.address, 120);
    if (!name) return null;
    var it = { type: "place", nameZh: name };
    var addr = clean(o.address, 240);
    if (addr && addr !== name) it.address = addr;
    var note = clean([o.note, o.comment].filter(function (x) { return clean(x); }).join(" · "), 300);
    if (note) it.note = note;
    var url = clean(o.url, 600);
    /* 互审：只留谷歌地图的 https 链接 */
    if (safeSourceUrl(url)) it.sourceUrl = safeSourceUrl(url);
    var c = validLatLng(o.lat, o.lng) ? { lat: o.lat, lng: o.lng } : coordsFromUrl(url);
    if (c) { it.lat = c.lat; it.lng = c.lng; }
    return it;
  }

  function parseCsvList(text, fileName) {
    var rows = parseCsv(text);
    if (rows.length < 2) return null;
    var head = rows[0].map(function (h) { return clean(h).toLowerCase(); });
    var col = function () {
      for (var i = 0; i < arguments.length; i++) {
        var k = head.indexOf(arguments[i]);
        if (k !== -1) return k;
      }
      return -1;
    };
    var cTitle = col("title", "name", "标题", "名称");
    var cUrl = col("url", "google maps url", "网址");
    var cNote = col("note", "备注");
    var cComment = col("comment", "评论");
    var cAddr = col("address", "地址");
    if (cTitle === -1 && cUrl === -1) return null;
    var places = [];
    rows.slice(1).forEach(function (r) {
      var get = function (k) { return k === -1 ? "" : (r[k] || ""); };
      var p = makePlace({ name: get(cTitle), url: get(cUrl), note: get(cNote), comment: get(cComment), address: get(cAddr) });
      if (p) places.push(p);
    });
    return { listName: listNameFromFile(fileName), places: places };
  }

  function prop(obj, keys) {
    if (!obj) return undefined;
    for (var i = 0; i < keys.length; i++) {
      if (obj[keys[i]] != null && obj[keys[i]] !== "") return obj[keys[i]];
    }
    return undefined;
  }

  function parseGeoJson(data, fileName) {
    var feats = data && Array.isArray(data.features) ? data.features : (Array.isArray(data) ? data : null);
    if (!feats) return null;
    var listName = clean(prop(data, ["name", "title", "list"])) || listNameFromFile(fileName);
    var places = [];
    feats.forEach(function (f) {
      if (!f || typeof f !== "object") return;
      var p = f.properties || {};
      var loc = prop(p, ["Location", "location"]) || {};
      var geo = prop(loc, ["Geo Coordinates", "geo_coordinates"]) || {};
      var lat = Number(prop(geo, ["Latitude", "latitude"]));
      var lng = Number(prop(geo, ["Longitude", "longitude"]));
      var coords = f.geometry && Array.isArray(f.geometry.coordinates) ? f.geometry.coordinates : null;
      if (!validLatLng(lat, lng) && coords && coords.length >= 2) {
        lng = Number(coords[0]);
        lat = Number(coords[1]);
      }
      var place = makePlace({
        name: prop(p, ["Title", "title", "name"]) || prop(loc, ["Business Name", "name"]),
        address: prop(loc, ["Address", "address"]) || prop(p, ["address"]),
        url: prop(p, ["Google Maps URL", "google_maps_url", "url"]),
        note: prop(p, ["Note", "note"]),
        comment: prop(p, ["Comment", "comment"]),
        lat: lat,
        lng: lng
      });
      if (place) places.push(place);
    });
    return { listName: listName, places: places };
  }

  /**
   * 解析一个谷歌导出的文件。返回 { listName, places: [ {type:"place", nameZh, address?, lat?, lng?, note?, sourceUrl?} ] }；
   * 读不出来返回 null。
   */
  function parseFile(text, fileName) {
    var t = stripBom(text).trim();
    if (!t) return null;
    var ext = (/\.([a-z]+)$/i.exec(String(fileName || "")) || [])[1];
    ext = ext ? ext.toLowerCase() : "";
    var out = null;
    if (ext === "json" || ext === "geojson" || t[0] === "{" || t[0] === "[") {
      try { out = parseGeoJson(JSON.parse(t), fileName); } catch (err) { out = null; }
    }
    if (!out && ext !== "json" && ext !== "geojson") out = parseCsvList(t, fileName);
    if (!out || !out.places.length) return null;
    return out;
  }

  /**
   * 互审：只有谷歌地图的 https 链接才算数：
   * www.google.com/maps…、maps.google.com…、maps.app.goo.gl/…、goo.gl/maps…
   * javascript:、别的网站、http 一律不要。返回原链接或 ""。
   */
  function safeSourceUrl(url) {
    var s = String(url == null ? "" : url).trim();
    if (!/^https:\/\//i.test(s) || /[\s"'<>\\]/.test(s)) return "";
    var m = /^https:\/\/([^\/?#]+)/i.exec(s);
    if (!m) return "";
    var host = m[1].toLowerCase();
    var rest = s.slice(m[0].length);
    if (host === "www.google.com") return /^\/maps(?=$|[\/?#])/i.test(rest) ? s : "";
    if (host === "maps.google.com") return rest === "" || /^[\/?#]/.test(rest) ? s : "";
    if (host === "maps.app.goo.gl") return /^\//.test(rest) && rest.length > 1 ? s : "";
    /* IT 互审：旧的 goo.gl 短链接，路径要以 /maps 开头 */
    if (host === "goo.gl") return /^\/maps(?=$|[\/?#])/i.test(rest) ? s : "";
    return "";
  }

  /** 行程名：列表名；没有就「Google 地图收藏」 */
  function tripNameFor(listName) {
    var n = clean(listName, 40);
    return n || "Google 地图收藏";
  }

  var api = {
    COPY: COPY,
    ACCEPT: ".csv,.json,.geojson",
    parseCsv: parseCsv,
    coordsFromUrl: coordsFromUrl,
    nameFromUrl: nameFromUrl,
    listNameFromFile: listNameFromFile,
    parseCsvList: parseCsvList,
    parseGeoJson: parseGeoJson,
    parseFile: parseFile,
    tripNameFor: tripNameFor,
    safeSourceUrl: safeSourceUrl
  };
  root.GmapsImport = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
