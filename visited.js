/**
 * v7.0「去过了」：按日期自动判断 + 手动改（手动永远优先，自动不会覆盖）。
 * 规则（旅行顾问 / IT老板 定）：
 *   - 有日期的地点：过了那天的 23:59:59（本机日期晚于那天）才算去过；
 *   - 酒店：本机日期晚于退房日（没有退房日就用入住日）；
 *   - 机票 / 火车 / 船 / 大巴：本机时间过了到达时间（没有到达时间就按到达日，过了那天才算）；
 *   - 没日期的、「待确认日期」里的：永远不自动标。
 *   - item.visitedManual === true / false：用户手动点过，以它为准。
 */
(function (root) {
  "use strict";

  var TRANSIT = ["flight", "train", "boat", "bus"];
  var YMD = /^\d{4}-\d{2}-\d{2}$/;
  var HM = /^(\d{1,2}):(\d{2})$/;

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /** 本机当前日期 / 时间：{ ymd: "2026-12-17", hm: "19:30" } */
  function nowParts(now) {
    var d = now instanceof Date ? now : (now != null ? new Date(now) : new Date());
    return {
      ymd: d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()),
      hm: pad2(d.getHours()) + ":" + pad2(d.getMinutes())
    };
  }

  function okYmd(s) { return typeof s === "string" && YMD.test(s); }
  function normHm(s) {
    var m = HM.exec(String(s || "").trim());
    if (!m) return "";
    var h = Number(m[1]), mi = Number(m[2]);
    if (h > 23 || mi > 59) return "";
    return pad2(h) + ":" + mi.toString().padStart(2, "0");
  }

  function isPending(item) {
    return !!(item && (item.pendingDate || item.pendingKind));
  }

  /** 自动判断（不看手动） */
  function autoVisited(item, now) {
    if (!item || isPending(item)) return false;
    var n = nowParts(now);
    var type = item.type || "place";
    if (TRANSIT.indexOf(type) !== -1) {
      var day = okYmd(item.arriveDate) ? item.arriveDate : (okYmd(item.departDate) ? item.departDate : "");
      if (!day) return false;
      var t = okYmd(item.arriveDate) ? normHm(item.arriveTime) : "";
      if (!t) return n.ymd > day;
      return (n.ymd + "T" + n.hm) > (day + "T" + t);
    }
    if (type === "hotel") {
      var end = okYmd(item.checkOut) ? item.checkOut : (okYmd(item.checkIn) ? item.checkIn : "");
      if (!end) return false;
      return n.ymd > end;
    }
    var d = okYmd(item.date) ? item.date : "";
    if (!d) return false;
    return n.ymd > d;
  }

  function hasManual(item) {
    return !!item && typeof item.visitedManual === "boolean";
  }

  function isVisited(item, now) {
    if (!item) return false;
    if (hasManual(item)) return item.visitedManual;
    return autoVisited(item, now);
  }

  /** "manual" | "auto" | ""（没去过） */
  function visitedSource(item, now) {
    if (!isVisited(item, now)) return "";
    return hasManual(item) ? "manual" : "auto";
  }

  /** 点一下：切到相反状态；切回和日期推算一样时去掉手动标记（回到「按日期自动标的」），返回新状态 */
  function toggle(item, now) {
    if (!item) return false;
    var next = !isVisited(item, now);
    if (next === autoVisited(item, now)) delete item.visitedManual;
    else item.visitedManual = next;
    return next;
  }

  var COPY = {
    mark: "标成去过",
    done: "✓ 去过了",
    auto: "按日期自动标的"
  };

  var api = {
    COPY: COPY,
    nowParts: nowParts,
    autoVisited: autoVisited,
    isVisited: isVisited,
    hasManual: hasManual,
    visitedSource: visitedSource,
    toggle: toggle
  };
  root.Visited = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
