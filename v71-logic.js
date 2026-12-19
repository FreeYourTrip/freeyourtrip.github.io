/**
 * v7.1 核心纯逻辑：7 个固定分类、导入去重、收藏筛选与分组、足迹自动汇总、
 * 加完交通/酒店后的同城收藏勾选列表匹配与距离排序、粘贴文字存收藏。
 * 无 DOM 依赖，浏览器挂 window.V71Logic，Node 下可 require 做单元测试。
 */
(function (root) {
  "use strict";

  var CATEGORIES = ["餐厅", "外卖", "咖啡甜点酒吧", "景点", "街道", "购物", "其他"];

  var COPY = {
    addTransport: "加交通",
    addTransportSub: "飞机、火车、轮船、大巴都能加",
    transportTypes: [
      { value: "flight", label: "飞机" },
      { value: "train", label: "火车高铁" },
      { value: "boat", label: "轮船" },
      { value: "bus", label: "大巴班车" }
    ],
    dupAll: "这些已经在行程里了，没有重复加",
    dupPartial: function (added, skipped) {
      return "已加进 " + added + " 个，另外 " + skipped + " 个已经有了，没有重复加";
    },
    tabs: { trip: "行程", fav: "收藏", foot: "足迹" },
    searchPlaceholder: "搜店名、城市",
    filters: { region: "按地区", time: "按时间", category: "按分类" },
    missingRegion: "待补位置",
    missingCitySub: "还没写城市",
    favEmpty: "还没收藏。看到想去的店，点『＋ 收藏』存下来",
    favNoMatch: "没找到相关的收藏",
    favAddBtn: "＋ 收藏",
    favPasteBtn: "粘贴文字存收藏",
    favNamePlaceholder: "店名或景点名",
    favNameHelper: "只填名字就能存，其他以后再补",
    starredToast: "已收藏",
    unstarredToast: "已取消收藏",
    addToTripBtn: "加进这趟",
    addedOneToast: "已加进这趟",
    addedNToast: function (n) { return "已加进 " + n + " 个"; },
    undo: "撤销",
    footEmpty: "还没有去过的地方。行程里标了『去过了』的，会出现在这里",
    footNoMatch: "没找到相关的足迹",
    pickerTitle: function (city) {
      return city ? "你在" + city + "收藏的地方" : "附近你收藏的地方";
    },
    pickerNever: "这趟别再问"
  };

  /* 常见城市 → 国家映射，仅用于「中国 · 成都」这类展示和从地址里认出明确城市，不瞎猜 */
  var CITY_COUNTRY = {
    "成都": "中国", "北京": "中国", "上海": "中国", "广州": "中国", "深圳": "中国",
    "杭州": "中国", "重庆": "中国", "西安": "中国", "南京": "中国", "苏州": "中国",
    "厦门": "中国", "青岛": "中国", "大理": "中国", "丽江": "中国", "昆明": "中国",
    "三亚": "中国", "武汉": "中国", "长沙": "中国", "天津": "中国", "哈尔滨": "中国",
    "香港": "中国", "澳门": "中国", "台北": "中国", "高雄": "中国",
    "东京": "日本", "大阪": "日本", "京都": "日本", "札幌": "日本", "福冈": "日本",
    "名古屋": "日本", "横滨": "日本", "奈良": "日本", "冲绳": "日本", "箱根": "日本",
    "伦敦": "英国", "爱丁堡": "英国", "曼彻斯特": "英国", "牛津": "英国", "剑桥": "英国",
    "巴黎": "法国", "尼斯": "法国", "里昂": "法国",
    "首尔": "韩国", "釜山": "韩国", "济州": "韩国",
    "曼谷": "泰国", "清迈": "泰国", "普吉": "泰国",
    "新加坡": "新加坡",
    "纽约": "美国", "洛杉矶": "美国", "旧金山": "美国", "西雅图": "美国",
    "罗马": "意大利", "米兰": "意大利", "威尼斯": "意大利", "佛罗伦萨": "意大利",
    "巴塞罗那": "西班牙", "马德里": "西班牙",
    "悉尼": "澳大利亚", "墨尔本": "澳大利亚"
  };

  var EN_CITY_MAP = {
    "chengdu": "成都", "beijing": "北京", "shanghai": "上海", "guangzhou": "广州",
    "shenzhen": "深圳", "hangzhou": "杭州", "chongqing": "重庆", "xian": "西安",
    "xi'an": "西安", "hong kong": "香港", "taipei": "台北",
    "tokyo": "东京", "osaka": "大阪", "kyoto": "京都", "sapporo": "札幌", "fukuoka": "福冈",
    "london": "伦敦", "edinburgh": "爱丁堡", "manchester": "曼彻斯特", "oxford": "牛津", "cambridge": "剑桥",
    "paris": "巴黎", "seoul": "首尔", "busan": "釜山", "bangkok": "曼谷", "singapore": "新加坡",
    "new york": "纽约", "los angeles": "洛杉矶", "san francisco": "旧金山",
    "rome": "罗马", "milan": "米兰", "barcelona": "巴塞罗那", "sydney": "悉尼"
  };

  var AIRPORT_CITY = {
    "CTU": "成都", "TFU": "成都", "PEK": "北京", "PKX": "北京", "PVG": "上海", "SHA": "上海",
    "CAN": "广州", "SZX": "深圳", "HGH": "杭州", "CKG": "重庆", "XIY": "西安", "HKG": "香港",
    "TPE": "台北", "HND": "东京", "NRT": "东京", "KIX": "大阪", "ITM": "大阪", "CTS": "札幌",
    "FUK": "福冈", "LHR": "伦敦", "LGW": "伦敦", "STN": "伦敦", "LTN": "伦敦", "LCY": "伦敦",
    "EDI": "爱丁堡", "MAN": "曼彻斯特", "CDG": "巴黎", "ORY": "巴黎", "ICN": "首尔", "GMP": "首尔",
    "BKK": "曼谷", "DMK": "曼谷", "SIN": "新加坡", "JFK": "纽约", "EWR": "纽约", "LAX": "洛杉矶",
    "SFO": "旧金山", "FCO": "罗马", "BCN": "巴塞罗那", "SYD": "悉尼"
  };

  function str(v) {
    return v == null ? "" : String(v);
  }

  function normName(s) {
    return str(s)
      .toLowerCase()
      .replace(/[\s\u3000·•.,，。!?！？:：;；'"“”‘’()（）\[\]【】\-_—–/]+/g, "")
      .trim();
  }

  function hasCoords(o) {
    return !!o && typeof o.lat === "number" && typeof o.lng === "number" && isFinite(o.lat) && isFinite(o.lng);
  }

  function haversineKm(a, b) {
    if (!hasCoords(a) || !hasCoords(b)) return null;
    var R = 6371;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var lat1 = a.lat * Math.PI / 180;
    var lat2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function normalizeCategory(raw) {
    var s = str(raw).trim();
    if (!s) return "其他";
    if (CATEGORIES.indexOf(s) !== -1) return s;
    var lower = s.toLowerCase();
    if (/外卖|打包|takeaway|takeout|delivery/.test(lower)) return "外卖";
    if (/咖啡|甜点|甜品|酒吧|茶馆|奶茶|bakery|cafe|coffee|bar|pub|dessert|tea/.test(lower)) return "咖啡甜点酒吧";
    if (/餐厅|饭店|火锅|拉面|美食|小吃|烧烤|日料|面馆|小馆|餐馆|food|restaurant|dining/.test(lower)) return "餐厅";
    if (/景点|古寺|寺|庙|博物馆|美术馆|公园|景区|地标|塔|城|宫|sight|attraction|museum|park|temple/.test(lower)) return "景点";
    if (/街道|老街|巷|胡同|步行街|大道|路|street|alley|lane/.test(lower)) return "街道";
    if (/购物|商场|百货|免税|市集|书店|买|shop|mall|market|store/.test(lower)) return "购物";
    return "其他";
  }

  function categoryFromItem(item) {
    if (!item || typeof item !== "object") return "其他";
    if (item.category) return normalizeCategory(item.category);
    if (item.subtype) return normalizeCategory(item.subtype);
    if (item.tags && item.tags.length) {
      for (var i = 0; i < item.tags.length; i++) {
        var c = normalizeCategory(item.tags[i]);
        if (c !== "其他") return c;
      }
    }
    if (item.type === "food") return "餐厅";
    if (item.type === "sight") return "景点";
    if (item.type === "street") return "街道";
    return "其他";
  }

  function extractCityFromText(text) {
    var s = str(text).trim();
    if (!s) return "";
    /* 1) 三字码机场 */
    var codeMatch = s.match(/\b([A-Z]{3})\b/);
    if (codeMatch && AIRPORT_CITY[codeMatch[1]]) return AIRPORT_CITY[codeMatch[1]];
    /* 2) 已知中文城市名 */
    var cities = Object.keys(CITY_COUNTRY);
    for (var i = 0; i < cities.length; i++) {
      if (s.indexOf(cities[i]) !== -1) return cities[i];
    }
    /* 3) 英文城市名 */
    var low = s.toLowerCase();
    var enKeys = Object.keys(EN_CITY_MAP);
    for (var j = 0; j < enKeys.length; j++) {
      if (low.indexOf(enKeys[j]) !== -1) return EN_CITY_MAP[enKeys[j]];
    }
    /* 4) 中文「XX市」明确行政区 */
    var m = s.match(/([\u4e00-\u9fff]{2,4})市/);
    if (m && m[1] && !/^(超市|夜市|早市|菜市|集市|门市|城中)$/.test(m[1])) {
      return m[1];
    }
    return "";
  }

  function cleanCity(raw) {
    var s = str(raw).trim();
    if (!s) return "";
    var low = s.toLowerCase();
    if (EN_CITY_MAP[low]) return EN_CITY_MAP[low];
    s = s.replace(/市$/, "");
    return s;
  }

  function extractLocation(place) {
    if (!place || typeof place !== "object") {
      return { city: "", country: "", regionLabel: COPY.missingRegion };
    }
    var city = cleanCity(place.city);
    if (!city && place.address) city = extractCityFromText(place.address);
    var country = str(place.country).trim();
    if (!country && city && CITY_COUNTRY[city]) country = CITY_COUNTRY[city];
    if (!city) {
      return { city: "", country: country, regionLabel: COPY.missingRegion };
    }
    var regionLabel = country ? (country + " · " + city) : city;
    return { city: city, country: country, regionLabel: regionLabel };
  }

  function isTransitType(t) {
    return t === "flight" || t === "train" || t === "boat" || t === "bus";
  }

  function transitKey(it) {
    var type = str(it.type || "place");
    var num = normName(it.flightNo || it.number || "");
    var from = normName(it.fromCode || it.fromNameZh || it.from || "");
    var to = normName(it.toCode || it.nameZh || it.to || "");
    var day = str(it.departDate || it.date || "");
    var time = str(it.departTime || it.time || "");
    if (num) return type + "|num|" + num + "|" + day + "|" + time;
    return type + "|rt|" + from + ">" + to + "|" + day + "|" + time;
  }

  function isSameTripItem(a, b) {
    if (!a || !b) return false;
    var ta = str(a.type || "place");
    var tb = str(b.type || "place");
    if (ta !== tb) return false;
    if (isTransitType(ta)) {
      return transitKey(a) === transitKey(b);
    }
    var na = normName(a.nameZh || a.nameEn || a.address);
    var nb = normName(b.nameZh || b.nameEn || b.address);
    if (!na || !nb) return false;
    var sameName = na === nb;
    if (!sameName) return false;
    if (ta === "hotel") {
      var inA = str(a.checkIn || a.date || "");
      var inB = str(b.checkIn || b.date || "");
      var outA = str(a.checkOut || "");
      var outB = str(b.checkOut || "");
      if (inA === inB && outA === outB) return true;
      var dkH = haversineKm(a, b);
      if (dkH != null && dkH <= 0.1 && inA === inB) return true;
      return false;
    }
    /* place */
    var dA = str(a.date || "");
    var dB = str(b.date || "");
    var tmA = str(a.time || "");
    var tmB = str(b.time || "");
    if (dA === dB && tmA === tmB) return true;
    var dk = haversineKm(a, b);
    if (dk != null && dk <= 0.1 && dA === dB) return true;
    return false;
  }

  function dedupTripItems(existing, incoming) {
    var base = Array.isArray(existing) ? existing.slice() : [];
    var inc = Array.isArray(incoming) ? incoming : [];
    var added = [];
    var skipped = 0;
    for (var i = 0; i < inc.length; i++) {
      var it = inc[i];
      if (!it || typeof it !== "object") continue;
      var dup = false;
      for (var j = 0; j < base.length; j++) {
        if (isSameTripItem(base[j], it)) { dup = true; break; }
      }
      if (dup) {
        skipped += 1;
      } else {
        added.push(it);
        base.push(it);
      }
    }
    var allDup = added.length === 0 && skipped > 0;
    var message = "";
    if (allDup) message = COPY.dupAll;
    else if (skipped > 0) message = COPY.dupPartial(added.length, skipped);
    return { added: added, skipped: skipped, allDup: allDup, message: message };
  }

  function isSameFavorite(a, b) {
    if (!a || !b) return false;
    var na = normName(a.name || a.nameZh || a.nameEn);
    var nb = normName(b.name || b.nameZh || b.nameEn);
    if (!na || !nb || na !== nb) return false;
    var ca = extractLocation(a).city;
    var cb = extractLocation(b).city;
    if (ca && cb && ca !== cb) return false;
    var dk = haversineKm(a, b);
    if (dk != null && dk > 0.5) return false;
    return true;
  }

  function dedupFavorites(existing, incoming) {
    var base = Array.isArray(existing) ? existing.slice() : [];
    var inc = Array.isArray(incoming) ? incoming : [];
    var added = [];
    var skipped = 0;
    for (var i = 0; i < inc.length; i++) {
      var it = inc[i];
      if (!it || typeof it !== "object") continue;
      var dup = false;
      for (var j = 0; j < base.length; j++) {
        if (isSameFavorite(base[j], it)) { dup = true; break; }
      }
      if (dup) skipped += 1;
      else {
        added.push(it);
        base.push(it);
      }
    }
    return { added: added, skipped: skipped, allDup: added.length === 0 && skipped > 0 };
  }

  function monthLabel(iso) {
    var m = /^(\d{4})-(\d{2})/.exec(str(iso));
    if (!m) return "更早";
    return m[1] + "年" + Number(m[2]) + "月";
  }

  function formatMdZh(iso) {
    var m = /^\d{4}-(\d{2})-(\d{2})/.exec(str(iso));
    if (!m) return "";
    return Number(m[1]) + "月" + Number(m[2]) + "日";
  }

  function matchesQuery(rec, query) {
    var q = str(query).trim().toLowerCase();
    if (!q) return true;
    var hay = [rec.name, rec.city, rec.country, rec.address, rec.note, rec.category, rec.regionLabel]
      .filter(Boolean).join(" ").toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  function filterAndGroupFavorites(favs, opts) {
    opts = opts || {};
    var mode = opts.mode || "region";
    var query = str(opts.query || "").trim();
    var enriched = (Array.isArray(favs) ? favs : []).filter(function (p) {
      return p && p.wish;
    }).map(function (p) {
      var loc = extractLocation(p);
      var cat = categoryFromItem(p);
      var savedAt = (p.wish && p.wish.savedAt) || p.createdAt || "";
      return {
        id: p.id,
        place: p,
        name: str(p.name || p.nameZh || p.nameEn).trim() || "未命名地点",
        city: loc.city,
        country: loc.country,
        regionLabel: loc.regionLabel,
        address: str(p.address),
        note: str(p.note),
        category: cat,
        savedAt: savedAt,
        lat: p.lat,
        lng: p.lng
      };
    }).filter(function (r) { return matchesQuery(r, query); });

    var groupsMap = {};
    var order = [];
    function pushTo(label, rec) {
      if (!groupsMap[label]) {
        groupsMap[label] = [];
        order.push(label);
      }
      groupsMap[label].push(rec);
    }

    if (mode === "time") {
      enriched.sort(function (a, b) {
        return str(b.savedAt).localeCompare(str(a.savedAt));
      });
      enriched.forEach(function (r) { pushTo(monthLabel(r.savedAt), r); });
    } else if (mode === "category") {
      var byCat = {};
      enriched.forEach(function (r) {
        if (!byCat[r.category]) byCat[r.category] = [];
        byCat[r.category].push(r);
      });
      CATEGORIES.forEach(function (c) {
        if (byCat[c] && byCat[c].length) {
          byCat[c].forEach(function (r) { pushTo(c, r); });
        }
      });
    } else {
      /* region: 待补位置放最下面 */
      var missing = [];
      enriched.forEach(function (r) {
        if (r.regionLabel === COPY.missingRegion) missing.push(r);
        else pushTo(r.regionLabel, r);
      });
      missing.forEach(function (r) { pushTo(COPY.missingRegion, r); });
    }

    return order.map(function (label) {
      return { label: label, items: groupsMap[label] };
    });
  }

  function itemVisitDate(it) {
    if (!it) return "";
    if (it.type === "hotel") return str(it.checkIn || it.checkOut || it.date || "");
    return str(it.date || "");
  }

  function aggregateFootprints(trips, places, now) {
    var Vis = root.Visited || (typeof require === "function" ? require("./visited.js") : null);
    var placeById = {};
    (Array.isArray(places) ? places : []).forEach(function (p) {
      if (p && p.id) placeById[p.id] = p;
    });
    var buckets = {};
    var order = [];

    (Array.isArray(trips) ? trips : []).forEach(function (trip) {
      (trip && trip.items || []).forEach(function (it) {
        if (!it || isTransitType(it.type)) return;
        var visited = Vis ? Vis.isVisited(it, now) : !!it.visitedManual;
        if (!visited) return;
        var linked = it.placeId && placeById[it.placeId] ? placeById[it.placeId] : null;
        var name = str((linked && linked.name) || it.nameZh || it.nameEn).trim();
        if (!name) return;
        var loc = extractLocation({
          city: it.city || (linked && linked.city) || "",
          country: it.country || (linked && linked.country) || "",
          address: it.address || (linked && linked.address) || ""
        });
        var key = linked ? ("pl:" + linked.id) : ("nm:" + normName(name) + "|" + loc.city);
        if (!buckets[key]) {
          buckets[key] = {
            id: key,
            placeId: linked ? linked.id : "",
            name: name,
            city: loc.city,
            country: loc.country,
            regionLabel: loc.regionLabel,
            address: str(it.address || (linked && linked.address) || ""),
            note: str(it.note || (linked && linked.note) || ""),
            category: categoryFromItem(linked || it) !== "其他" ? categoryFromItem(linked || it) : categoryFromItem(it),
            dates: [],
            count: 0,
            latestDate: ""
          };
          order.push(key);
        }
        var b = buckets[key];
        var d = itemVisitDate(it);
        b.count += 1;
        if (d && b.dates.indexOf(d) === -1) b.dates.push(d);
        if (d && (!b.latestDate || d > b.latestDate)) b.latestDate = d;
        if (b.category === "其他") {
          var c = categoryFromItem(it);
          if (c !== "其他") b.category = c;
        }
      });
    });

    return order.map(function (k) {
      var b = buckets[k];
      b.dates.sort().reverse();
      var parts = [];
      if (b.city) parts.push(b.city);
      parts.push("去过 " + b.count + " 次");
      if (b.latestDate) {
        var md = formatMdZh(b.latestDate);
        if (md) parts.push(md + " 去过");
      }
      b.subText = parts.join(" · ");
      return b;
    });
  }

  function filterAndGroupFootprints(footprints, opts) {
    opts = opts || {};
    var mode = opts.mode || "time";
    var query = str(opts.query || "").trim();
    var list = (Array.isArray(footprints) ? footprints : []).filter(function (r) {
      return matchesQuery(r, query);
    });

    var groupsMap = {};
    var order = [];
    function pushTo(label, rec) {
      if (!groupsMap[label]) {
        groupsMap[label] = [];
        order.push(label);
      }
      groupsMap[label].push(rec);
    }

    if (mode === "time") {
      list.sort(function (a, b) {
        return str(b.latestDate).localeCompare(str(a.latestDate));
      });
      list.forEach(function (r) {
        pushTo(r.latestDate ? monthLabel(r.latestDate) : "日期未填", r);
      });
    } else if (mode === "category") {
      var byCat = {};
      list.forEach(function (r) {
        if (!byCat[r.category]) byCat[r.category] = [];
        byCat[r.category].push(r);
      });
      CATEGORIES.forEach(function (c) {
        if (byCat[c] && byCat[c].length) {
          byCat[c].forEach(function (r) { pushTo(c, r); });
        }
      });
    } else {
      var missing = [];
      list.forEach(function (r) {
        if (r.regionLabel === COPY.missingRegion) missing.push(r);
        else pushTo(r.regionLabel, r);
      });
      missing.forEach(function (r) { pushTo(COPY.missingRegion, r); });
    }

    return order.map(function (label) {
      return { label: label, items: groupsMap[label] };
    });
  }

  function formatHotelDistance(km) {
    if (typeof km !== "number" || !isFinite(km) || km < 0) return "";
    if (km >= 1) return "离酒店 " + km.toFixed(1) + " 公里";
    var m = Math.max(10, Math.round((km * 1000) / 10) * 10);
    return "离酒店 " + m + " 米";
  }

  function triggerCityOf(item) {
    if (!item || typeof item !== "object") return "";
    if (isTransitType(item.type)) {
      return cleanCity(item.toCity) ||
        extractCityFromText(item.toCode) ||
        extractCityFromText(item.nameZh) ||
        extractCityFromText(item.to) ||
        extractCityFromText(item.address) ||
        cleanCity(item.city);
    }
    return cleanCity(item.city) ||
      extractCityFromText(item.address) ||
      extractCityFromText(item.nameZh);
  }

  function matchFavoritesForTrigger(triggerItem, places, currentTripItems) {
    if (!triggerItem) return { city: "", title: "", items: [] };
    var isHotel = triggerItem.type === "hotel";
    var isTransit = isTransitType(triggerItem.type);
    if (!isHotel && !isTransit) return { city: "", title: "", items: [] };

    var city = triggerCityOf(triggerItem);
    var existing = Array.isArray(currentTripItems) ? currentTripItems : [];
    var existingNames = {};
    var existingPlaceIds = {};
    existing.forEach(function (it) {
      if (!it) return;
      if (it.placeId) existingPlaceIds[it.placeId] = true;
      var n = normName(it.nameZh || it.nameEn);
      if (n) existingNames[n] = true;
    });

    var hotelCoords = isHotel && hasCoords(triggerItem) ? { lat: triggerItem.lat, lng: triggerItem.lng } : null;
    var favs = (Array.isArray(places) ? places : []).filter(function (p) { return p && p.wish; });

    var matched = [];
    favs.forEach(function (p) {
      if (existingPlaceIds[p.id]) return;
      var pn = normName(p.name || p.nameZh || p.nameEn);
      if (pn && existingNames[pn]) return;

      var loc = extractLocation(p);
      var distKm = hotelCoords && hasCoords(p) ? haversineKm(hotelCoords, p) : null;
      var sameCity = !!(city && loc.city && loc.city === city);
      var nearHotel = distKm != null && distKm <= 5;

      if (!sameCity && !nearHotel) return;
      var cat = categoryFromItem(p);
      var distText = distKm != null ? formatHotelDistance(distKm) : "";
      var subText = distText ? (cat + " · " + distText) : (cat + (loc.city ? " · " + loc.city : ""));
      matched.push({
        id: p.id,
        place: p,
        name: str(p.name || p.nameZh || p.nameEn).trim(),
        category: cat,
        city: loc.city,
        distanceKm: distKm,
        isNear: nearHotel,
        distText: distText,
        subText: subText
      });
    });

    if (isHotel) {
      matched.sort(function (a, b) {
        var aNear = a.isNear ? 0 : 1;
        var bNear = b.isNear ? 0 : 1;
        if (aNear !== bNear) return aNear - bNear;
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm != null) return -1;
        if (b.distanceKm != null) return 1;
        return 0;
      });
    }

    return {
      city: city,
      title: COPY.pickerTitle(city),
      items: matched
    };
  }

  function parseFavoritesText(text, importUtil) {
    var raw = str(text).trim();
    if (!raw) return [];
    var out = [];
    /* 1) 如果包含 | 结构化行，优先用 ImportUtil */
    if (raw.indexOf("|") !== -1 && importUtil && typeof importUtil.parseImport === "function") {
      var res = importUtil.parseImport(raw);
      if (res && Array.isArray(res.items) && res.items.length) {
        res.items.forEach(function (it) {
          if (isTransitType(it.type)) return;
          var loc = extractLocation(it);
          out.push({
            name: str(it.nameZh || it.nameEn || it.address).trim(),
            city: loc.city,
            country: loc.country,
            address: str(it.address),
            category: categoryFromItem(it),
            note: str(it.note),
            lat: it.lat,
            lng: it.lng
          });
        });
        if (out.length) return out.filter(function (x) { return x.name; });
      }
    }
    /* 2) 普通微信/备忘录文字：一行一个店名，可选「店名 - 城市 - 备注」或「店名（城市）」 */
    var lines = raw.split(/\r?\n/);
    lines.forEach(function (line) {
      var s = line.trim().replace(/^([\d]+[.、)）]|[-•*·▪︎▶︎])\s*/, "").trim();
      if (!s) return;
      var city = extractCityFromText(s);
      var name = s;
      var note = "";
      var parts = s.split(/\s*[-—–|｜]\s*/);
      if (parts.length >= 2) {
        name = parts[0].trim();
        note = parts.slice(1).join(" · ").trim();
      }
      var paren = name.match(/^(.+?)[（(]([^）)]+)[）)]$/);
      if (paren) {
        name = paren[1].trim();
        if (!city) city = extractCityFromText(paren[2]);
        if (!note && paren[2].trim() !== city) note = paren[2].trim();
      }
      if (!name) return;
      var loc = extractLocation({ city: city, address: note || s });
      out.push({
        name: name,
        city: loc.city,
        country: loc.country,
        address: "",
        category: normalizeCategory((name || "") + " " + (note || "")),
        note: note
      });
    });
    return out;
  }

  var api = {
    CATEGORIES: CATEGORIES,
    COPY: COPY,
    normName: normName,
    haversineKm: haversineKm,
    normalizeCategory: normalizeCategory,
    categoryFromItem: categoryFromItem,
    extractCityFromText: extractCityFromText,
    extractLocation: extractLocation,
    isSameTripItem: isSameTripItem,
    dedupTripItems: dedupTripItems,
    isSameFavorite: isSameFavorite,
    dedupFavorites: dedupFavorites,
    filterAndGroupFavorites: filterAndGroupFavorites,
    aggregateFootprints: aggregateFootprints,
    filterAndGroupFootprints: filterAndGroupFootprints,
    formatHotelDistance: formatHotelDistance,
    triggerCityOf: triggerCityOf,
    matchFavoritesForTrigger: matchFavoritesForTrigger,
    parseFavoritesText: parseFavoritesText
  };

  root.V71Logic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
