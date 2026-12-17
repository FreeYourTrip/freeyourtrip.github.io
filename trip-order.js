/**
 * v7.0「我的行程」排序：自由拖动 + 置顶。置顶的永远在最上面（置顶组内部、未置顶组内部各自保持用户拖出来的顺序）。
 * 顺序就是 trips 数组本身的顺序，跟着行程一起存进 localStorage。
 */
(function (root) {
  "use strict";

  var COPY = {
    pin: "置顶",
    unpin: "取消置顶",
    rename: "改名",
    remove: "删除",
    delTitle: function (name) { return "删掉「" + (name || "我的行程") + "」？删了找不回"; },
    delOk: "删除",
    delCancel: "先不删",
    more: "更多操作"
  };

  function isPinned(t) { return !!(t && t.pinned); }

  /** 置顶的放前面，其余顺序不变（稳定） */
  function normalize(trips) {
    var list = (trips || []).slice();
    return list.filter(isPinned).concat(list.filter(function (t) { return !isPinned(t); }));
  }

  function indexOfId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return i;
    return -1;
  }

  /** 置顶 / 取消置顶：置顶的放到置顶组最上面；取消的放到未置顶组最上面 */
  function togglePin(trips, id) {
    var list = normalize(trips);
    var i = indexOfId(list, id);
    if (i === -1) return list;
    var t = list.splice(i, 1)[0];
    if (isPinned(t)) delete t.pinned;
    else t.pinned = true;
    var pinnedCount = list.filter(isPinned).length;
    list.splice(isPinned(t) ? 0 : pinnedCount, 0, t);
    return list;
  }

  /**
   * 把 id 挪到显示顺序里的 toIndex（按挪走之后的列表算）。置顶的只能在置顶组里挪，没置顶的只能在下面挪。
   */
  function move(trips, id, toIndex) {
    var list = normalize(trips);
    var i = indexOfId(list, id);
    if (i === -1) return list;
    var t = list.splice(i, 1)[0];
    var pinnedCount = list.filter(isPinned).length;
    var lo = isPinned(t) ? 0 : pinnedCount;
    var hi = isPinned(t) ? pinnedCount : list.length;
    var at = Math.max(lo, Math.min(hi, Number(toIndex) || 0));
    list.splice(at, 0, t);
    return list;
  }

  function sameOrder(a, b) {
    if ((a || []).length !== (b || []).length) return false;
    for (var i = 0; i < a.length; i++) if (a[i].id !== b[i].id) return false;
    return true;
  }

  var api = { COPY: COPY, isPinned: isPinned, normalize: normalize, togglePin: togglePin, move: move, sameOrder: sameOrder };
  root.TripOrder = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
