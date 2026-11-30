/* ============================================================
   听屿 TinV · 素材库（投喂接口）
   - 投喂：文学作品（粘贴/上传 .txt/.md）与视频（链接/文件名，仅存档不抓取）
   - 本地存储：localStorage "tingyu.feed.v1"
   - 公开 API（预留给后续/外部接入，如视频转写、文学抓取）：
       window.FeedLibrary.list(type?)        列出素材
       window.FeedLibrary.get(id)            取单条
       window.FeedLibrary.add({type,title,text,url,note})  新增，返回 id
       window.FeedLibrary.attachTranscript(id, text)       给视频补充字幕/转写文本（预留）
       window.FeedLibrary.remove(id) / clear() / render()
       window.FeedLibrary.onAdd(fn)          订阅新增
   ============================================================ */

(function (global) {
  "use strict";

  var KEY = "tingyu.feed.v1";
  var listeners = [];

  function uid(p) { return (p || "f") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(ts) { var d = new Date(ts || Date.now()); return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }

  function load() { try { var a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function save(list) {
    try {
      var trimmed = list.map(function (x) {
        var c = Object.assign({}, x);
        if (c.text && c.text.length > 20000) c.text = c.text.slice(0, 20000);
        return c;
      });
      localStorage.setItem(KEY, JSON.stringify(trimmed));
    } catch (e) { toast("本地存储已满，建议删除部分素材"); }
  }

  function toast(msg) {
    var el = document.getElementById("toast"); if (!el) return;
    el.textContent = msg; el.className = "toast show";
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.className = "toast"; }, 3000);
  }

  function add(obj) {
    obj = obj || {};
    var item = {
      id: uid("fd"),
      type: obj.type === "video" ? "video" : "literature",
      title: String(obj.title || "").trim() || (obj.type === "video" ? "未命名视频" : "未命名素材"),
      text: String(obj.text || ""),
      url: String(obj.url || ""),
      note: String(obj.note || ""),
      at: Date.now()
    };
    var list = load(); list.unshift(item); save(list);
    listeners.forEach(function (fn) { try { fn(item); } catch (e) {} });
    return item.id;
  }
  function get(id) { return load().filter(function (x) { return x.id === id; })[0] || null; }
  function remove(id) { var l = load().filter(function (x) { return x.id !== id; }); save(l); }
  function clear() { save([]); }
  function attachTranscript(id, text) {
    var l = load();
    var it = l.filter(function (x) { return x.id === id; })[0];
    if (it) { it.text = String(text || ""); it.transcribed = true; save(l); }
    return !!it;
  }
  function onAdd(fn) { if (typeof fn === "function") listeners.push(fn); }

  var SEED_FLAG = "tingyu.feed.seeded.v1";
  function seededSet() { try { var a = JSON.parse(localStorage.getItem(SEED_FLAG)); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function markSeeded(slug) { var s = seededSet(); if (s.indexOf(slug) < 0) { s.push(slug); try { localStorage.setItem(SEED_FLAG, JSON.stringify(s)); } catch (e) {} } }
  function seedIfNeeded() {
    var seeds = global.TINGYU_FEED_SEED;
    if (!Array.isArray(seeds) || !seeds.length) return;
    var done = seededSet();
    var list = load();
    var changed = false;
    seeds.forEach(function (s) {
      if (!s || !s.slug || done.indexOf(s.slug) >= 0) return;
      list.push({ id: uid("fd"), type: s.type === "video" ? "video" : "literature", title: String(s.title || ""), text: String(s.text || ""), url: String(s.url || ""), note: String(s.note || ""), at: Date.now(), seed: s.slug });
      markSeeded(s.slug);
      changed = true;
    });
    if (changed) save(list);
  }

  function typeLabel(t) { return t === "video" ? "🎬 视频" : "📖 文学"; }

  function render() {
    var box = document.getElementById("feedList");
    var empty = document.getElementById("feedEmpty");
    if (!box) return;
    var list = load();
    if (empty) empty.hidden = list.length > 0;
    box.innerHTML = list.map(function (it) {
      var preview = (it.text || it.url || it.note || "").replace(/\s+/g, " ").slice(0, 80);
      var canUse = !!(it.text && it.text.trim());
      return '<div class="feed-item">' +
        '<div class="feed-item-head"><span class="feed-type">' + typeLabel(it.type) + '</span><strong>' + esc(it.title) + '</strong></div>' +
        '<div class="feed-preview">' + esc(preview || "（暂无正文，仅记录）") + '</div>' +
        (it.url ? '<div class="feed-src">🔗 ' + esc(it.url) + '</div>' : '') +
        '<div class="feed-meta"><span>' + fmt(it.at) + (it.note ? " · " + esc(it.note) : "") + '</span>' +
        '<span class="feed-ops">' +
        (canUse ? '<button class="linkbtn" data-use="' + esc(it.id) + '">用于人物速写</button>' : '') +
        '<button class="linkbtn danger" data-del="' + esc(it.id) + '">删除</button></span></div></div>';
    }).join("");
  }

  function switchTo(view) {
    var btn = document.querySelector('.nav-item[data-view="' + view + '"]');
    if (btn) btn.click();
  }

  function bind() {
    var view = document.getElementById("view-feed");
    if (!view || view.getAttribute("data-bound")) return;
    view.setAttribute("data-bound", "1");

    var typeSel = document.getElementById("feedType");
    var urlWrap = document.getElementById("feedUrlWrap");
    function syncType() { if (urlWrap) urlWrap.style.display = (typeSel && typeSel.value === "video") ? "" : "none"; }
    if (typeSel) { typeSel.addEventListener("change", syncType); syncType(); }

    var fileEl = document.getElementById("feedFile");
    var pendingText = "";
    if (fileEl) {
      fileEl.addEventListener("change", function () {
        var f = fileEl.files && fileEl.files[0];
        pendingText = "";
        if (!f) return;
        if (/\.(txt|md|markdown|text)$/i.test(f.name) || (f.type && f.type.indexOf("text") === 0)) {
          var r = new FileReader();
          r.onload = function () { pendingText = String(r.result || ""); toast("已读取文本：" + f.name); };
          r.readAsText(f);
        } else {
          var titleEl = document.getElementById("feedTitle");
          if (titleEl && !titleEl.value) titleEl.value = f.name;
          toast("视频文件仅记录名称/大小，不抓取解析");
        }
      });
    }

    var submit = document.getElementById("feedSubmit");
    if (submit) submit.addEventListener("click", function () {
      var type = typeSel ? typeSel.value : "literature";
      var title = (document.getElementById("feedTitle") || {}).value || "";
      var text = (document.getElementById("feedText") || {}).value || "";
      var url = (document.getElementById("feedUrl") || {}).value || "";
      var note = (document.getElementById("feedNote") || {}).value || "";
      if (pendingText) text = (text ? text + "\n" : "") + pendingText;
      if (!title.trim() && !text.trim() && !url.trim()) { toast("至少填标题、正文或链接之一", "err"); return; }
      add({ type: type, title: title, text: text, url: url, note: note });
      ["feedTitle", "feedText", "feedUrl", "feedNote"].forEach(function (id) { var e = document.getElementById(id); if (e) e.value = ""; });
      if (fileEl) fileEl.value = ""; pendingText = "";
      render(); toast("已投喂到素材库");
    });

    var listBox = document.getElementById("feedList");
    if (listBox) listBox.addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]");
      if (del) { remove(del.getAttribute("data-del")); render(); return; }
      var use = e.target.closest("[data-use]");
      if (use) {
        var it = get(use.getAttribute("data-use"));
        if (!it) return;
        var ta = document.getElementById("dCorpus");
        if (ta) { ta.value = it.text; ta.dispatchEvent(new Event("input")); }
        switchTo("distill");
        toast("已填入「人物速写」的语料，可直接提炼");
      }
    });

    render();
  }

  function init() { bind(); seedIfNeeded(); render(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  global.FeedLibrary = {
    list: function (type) { var l = load(); return type ? l.filter(function (x) { return x.type === type; }) : l; },
    get: get, add: add, remove: remove, clear: clear, attachTranscript: attachTranscript,
    render: render, onAdd: onAdd,
    version: "1.0.0"
  };
})(window);