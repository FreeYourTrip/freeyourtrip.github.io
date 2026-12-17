/**
 * v7.0 照片：只存在这台手机的 IndexedDB（wishlist-map-photos-v1），不进 localStorage、不进分享链接 / 文字、不进完整备份。
 * 条目上只记 photoIds。加照片前用 Canvas 压缩：最长边 1280px，JPEG 0.75；每条最多 9 张（IT老板 定）。
 */
(function (root) {
  "use strict";

  var DB_NAME = "wishlist-map-photos-v1";
  var STORE = "photos";
  var MAX_SIDE = 1280;
  var QUALITY = 0.75;
  var MAX_PHOTOS_PER_ITEM = 9;

  var COPY = {
    entry: "详细备注和照片 ›",
    entryWith: function (n) { return "已存 " + n + " 张照片 ›"; },
    title: "详细备注",
    placeholder: "想记多少都行",
    add: "＋ 加照片",
    addSub: "照片只存在这台手机里，备份和分享都不带照片",
    delAsk: "删掉这张照片？",
    full: "每条最多存 9 张照片"
  };

  /** 等比缩小到最长边不超过 max（不放大） */
  function fitSize(w, h, max) {
    max = max || MAX_SIDE;
    w = Math.max(1, Math.round(w || 1));
    h = Math.max(1, Math.round(h || 1));
    var long = Math.max(w, h);
    if (long <= max) return { width: w, height: h };
    var k = max / long;
    return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
  }

  function newPhotoId() {
    var rnd = "";
    try {
      if (root.crypto && root.crypto.getRandomValues) {
        var a = new Uint8Array(6);
        root.crypto.getRandomValues(a);
        rnd = Array.prototype.map.call(a, function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");
      }
    } catch (err) {}
    if (!rnd) rnd = Math.random().toString(16).slice(2, 14);
    return "ph-" + Date.now().toString(36) + "-" + rnd;
  }

  function itemPhotoIds(item) {
    return item && Array.isArray(item.photoIds) ? item.photoIds.filter(function (x) { return typeof x === "string" && x; }) : [];
  }

  /** 还能加几张 */
  function roomFor(item) {
    return Math.max(0, MAX_PHOTOS_PER_ITEM - itemPhotoIds(item).length);
  }

  /** 所有行程里还在用的照片 id */
  function collectPhotoIds(trips) {
    var out = [];
    (trips || []).forEach(function (t) {
      (t && t.items || []).forEach(function (it) {
        itemPhotoIds(it).forEach(function (id) { if (out.indexOf(id) === -1) out.push(id); });
      });
    });
    return out;
  }

  /** 去掉对象里的照片字段（分享、备份用）；返回新对象，不改原来的 */
  function stripPhotos(payload) {
    var out = JSON.parse(JSON.stringify(payload || {}));
    (out.trips || []).forEach(function (t) {
      (t && t.items || []).forEach(function (it) {
        if (it && typeof it === "object") delete it.photoIds;
      });
    });
    return out;
  }

  /* ---------- IndexedDB ---------- */
  var dbPromise = null;
  function idb() { return root.indexedDB || null; }

  function open() {
    if (dbPromise) return dbPromise;
    var factory = idb();
    if (!factory) return Promise.reject(new Error("no-indexeddb"));
    dbPromise = new Promise(function (resolve, reject) {
      var req;
      try { req = factory.open(DB_NAME, 1); } catch (err) { reject(err); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("idb-open")); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(STORE, mode);
        var store = t.objectStore(STORE);
        var out;
        try { out = fn(store); } catch (err) { reject(err); return; }
        t.oncomplete = function () {
          resolve(out && typeof out === "object" && "result" in out && out.readyState ? out.result : out);
        };
        t.onerror = function () { reject(t.error || new Error("idb-tx")); };
        t.onabort = function () { reject(t.error || new Error("idb-abort")); };
      });
    });
  }

  function put(id, blob) {
    return tx("readwrite", function (s) { s.put(blob, id); return id; });
  }
  function get(id) {
    return tx("readonly", function (s) { return s.get(id); });
  }
  function remove(id) {
    return tx("readwrite", function (s) { s.delete(id); return true; });
  }
  function removeMany(ids) {
    ids = (ids || []).filter(Boolean);
    if (!ids.length) return Promise.resolve(0);
    return tx("readwrite", function (s) { ids.forEach(function (id) { s.delete(id); }); return ids.length; });
  }
  function allIds() {
    return tx("readonly", function (s) { return s.getAllKeys(); }).then(function (r) { return r || []; });
  }

  /** 删掉没有任何条目在用的照片；返回删了几张 */
  function gc(trips) {
    var live = collectPhotoIds(trips);
    return allIds().then(function (ids) {
      var dead = ids.filter(function (id) { return live.indexOf(id) === -1; });
      return removeMany(dead).then(function () { return dead.length; });
    }).catch(function () { return 0; });
  }

  /* ---------- 压缩 ---------- */
  function loadImage(file) {
    if (typeof root.createImageBitmap === "function") {
      return root.createImageBitmap(file).catch(function () { return loadViaImg(file); });
    }
    return loadViaImg(file);
  }
  function loadViaImg(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("bad-image")); };
      img.src = url;
    });
  }

  /** 文件 → 压缩后的 JPEG Blob（最长边 1280，质量 0.75） */
  function compress(file) {
    return loadImage(file).then(function (img) {
      var size = fitSize(img.width, img.height, MAX_SIDE);
      var canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.drawImage(img, 0, 0, size.width, size.height);
      if (img.close) try { img.close(); } catch (err) {}
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error("encode-failed"));
        }, "image/jpeg", QUALITY);
      });
    });
  }

  /**
   * 把选中的文件压缩后存进 IndexedDB，id 追加到 item.photoIds（最多 9 张）。
   * 返回 { added: [id...], skipped: 超出上限没存的张数, failed: 读不出来的张数 }
   */
  function addFiles(item, files) {
    var list = Array.prototype.slice.call(files || []);
    var room = roomFor(item);
    var take = list.slice(0, room);
    var skipped = list.length - take.length;
    var added = [];
    var failed = 0;
    var chain = Promise.resolve();
    take.forEach(function (f) {
      chain = chain.then(function () {
        return compress(f).then(function (blob) {
          var id = newPhotoId();
          return put(id, blob).then(function () { added.push(id); });
        }).catch(function () { failed += 1; });
      });
    });
    return chain.then(function () {
      if (!Array.isArray(item.photoIds)) item.photoIds = [];
      added.forEach(function (id) { if (item.photoIds.length < MAX_PHOTOS_PER_ITEM) item.photoIds.push(id); });
      return { added: added, skipped: skipped, failed: failed };
    });
  }

  /** 从条目上拿掉一张，并删掉存的图 */
  function removeFromItem(item, id) {
    if (item && Array.isArray(item.photoIds)) {
      item.photoIds = item.photoIds.filter(function (x) { return x !== id; });
      if (!item.photoIds.length) delete item.photoIds;
    }
    return remove(id).catch(function () { return false; });
  }

  var api = {
    DB_NAME: DB_NAME,
    STORE: STORE,
    MAX_SIDE: MAX_SIDE,
    QUALITY: QUALITY,
    MAX_PHOTOS_PER_ITEM: MAX_PHOTOS_PER_ITEM,
    COPY: COPY,
    fitSize: fitSize,
    newPhotoId: newPhotoId,
    itemPhotoIds: itemPhotoIds,
    roomFor: roomFor,
    collectPhotoIds: collectPhotoIds,
    stripPhotos: stripPhotos,
    open: open,
    put: put,
    get: get,
    remove: remove,
    removeMany: removeMany,
    allIds: allIds,
    gc: gc,
    compress: compress,
    addFiles: addFiles,
    removeFromItem: removeFromItem,
    _reset: function () { dbPromise = null; }
  };
  root.PhotoStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
