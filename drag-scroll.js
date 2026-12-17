/**
 * v7.0 拖动时的边缘自动滚动（时间线卡片和「我的行程」共用）：
 * 手指拖到滚动区域上下 64px 以内，用 requestAnimationFrame 平滑滚动，越靠边越快；每一帧滚完都回调一次，好让落点跟着更新。
 * 拖动期间给 <html> 加 .is-drag-scrolling，CSS 用 overscroll-behavior / touch-action 挡住手机的下拉刷新和回弹。
 */
(function (root) {
  "use strict";

  var EDGE_PX = 64;
  var MAX_SPEED = 18; /* 每帧最多滚多少 px（约 60fps） */
  var LOCK_CLASS = "is-drag-scrolling";

  /** 指针在 y，可视范围 [top, bottom]：返回这一帧该滚多少（负 = 往上） */
  function speedFor(y, top, bottom, edge, max) {
    edge = edge || EDGE_PX;
    max = max || MAX_SPEED;
    if (!(bottom > top)) return 0;
    var span = Math.min(edge, (bottom - top) / 2);
    if (y < top + span) {
      var k = Math.min(1, (top + span - y) / span);
      return -Math.max(1, Math.round(max * k));
    }
    if (y > bottom - span) {
      var k2 = Math.min(1, (y - (bottom - span)) / span);
      return Math.max(1, Math.round(max * k2));
    }
    return 0;
  }

  function isWindow(el) { return !el || el === root || (typeof window !== "undefined" && el === window); }

  function boundsOf(el, topInset) {
    if (isWindow(el)) {
      var h = (typeof window !== "undefined" && window.innerHeight) || 0;
      return { top: topInset || 0, bottom: h };
    }
    var r = el.getBoundingClientRect();
    return { top: Math.max(r.top, topInset || 0), bottom: r.bottom };
  }

  function scrollBy(el, dy) {
    if (isWindow(el)) {
      var before = window.scrollY || window.pageYOffset || 0;
      window.scrollBy(0, dy);
      return (window.scrollY || window.pageYOffset || 0) - before;
    }
    var b = el.scrollTop;
    el.scrollTop = b + dy;
    return el.scrollTop - b;
  }

  function lockOverscroll(on) {
    if (typeof document === "undefined") return;
    var de = document.documentElement;
    if (de && de.classList) de.classList.toggle(LOCK_CLASS, !!on);
  }

  /**
   * opts.container(): 滚动容器（window 或元素）
   * opts.point(): 当前指针 { x, y }
   * opts.topInset(): 可选，上面被吸顶条挡住的高度
   * opts.onScroll(dy): 每次真的滚动之后调用
   */
  function create(opts) {
    opts = opts || {};
    var raf = root.requestAnimationFrame ? root.requestAnimationFrame.bind(root) : function (fn) { return setTimeout(fn, 16); };
    var caf = root.cancelAnimationFrame ? root.cancelAnimationFrame.bind(root) : clearTimeout;
    var handle = null;
    var running = false;
    function frame() {
      if (!running) return;
      var el = opts.container ? opts.container() : null;
      var p = opts.point ? opts.point() : null;
      if (p) {
        var b = boundsOf(el, opts.topInset ? opts.topInset() : 0);
        var v = speedFor(p.y, b.top, b.bottom, opts.edge, opts.max);
        if (v) {
          var moved = scrollBy(el, v);
          if (moved && opts.onScroll) opts.onScroll(moved);
        }
      }
      handle = raf(frame);
    }
    return {
      start: function () {
        if (running) return;
        running = true;
        lockOverscroll(true);
        handle = raf(frame);
      },
      stop: function () {
        running = false;
        if (handle != null) caf(handle);
        handle = null;
        lockOverscroll(false);
      },
      isRunning: function () { return running; }
    };
  }

  var api = { EDGE_PX: EDGE_PX, MAX_SPEED: MAX_SPEED, LOCK_CLASS: LOCK_CLASS, speedFor: speedFor, create: create, lockOverscroll: lockOverscroll };
  root.EdgeScroll = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
