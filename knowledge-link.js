/* ============================================================
   听屿 TinV · 知识链接（前端）
   - 本地有后端(?dev=1/ localhost)：贴 URL → /api/learn 抓取+蒸馏+入库；/api/knowledge 拉取
   - 纯静态部署(如 GitHub Pages)：自动降级为只读，从静态 knowledge-dynamic.js 的
     window.EXTRA_KNOWLEDGE 读取已学知识并展示，RAG 也用它；学习按钮置「在线只读」
   ============================================================ */
(function (global) {
  "use strict";

  function apiBase() { return global.__API_BASE || ""; }
  function backendEnabled() {
    try {
      var p = new URLSearchParams(location.search);
      return p.get("dev") === "1" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    } catch (e) { return false; }
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(msg, type) {
    var el = document.getElementById("toast"); if (!el) return;
    el.textContent = msg; el.className = "toast show" + (type === "err" ? " err" : "");
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.className = "toast"; }, 3200);
  }
  function staticData() { return Array.isArray(global.EXTRA_KNOWLEDGE) ? global.EXTRA_KNOWLEDGE : null; }

  function applyList(list) {
    if (Array.isArray(list) && list.length) global.__extraKnowledge = list;
    else if (staticData()) global.__extraKnowledge = staticData();
    render();
  }

  function loadKnowledge() {
    var sd = staticData();
    if (!backendEnabled()) { applyList(sd); return; }
    fetch(apiBase() + "/api/knowledge", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (list) { applyList(list || sd); })
      .catch(function () { applyList(sd); });
  }

  function render() {
    var box = document.getElementById("kbList"); if (!box) return;
    var list = Array.isArray(global.__extraKnowledge) ? global.__extraKnowledge : [];
    var empty = document.getElementById("kbEmpty"); if (empty) empty.hidden = list.length > 0;
    box.innerHTML = list.map(function (it) {
      var preview = String(it.text || "").replace(/[#>*`|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
      return '<div class="feed-item">' +
        '<div class="feed-item-head"><span class="feed-type">🔗 链接</span><strong>' + esc(it.title) + '</strong></div>' +
        '<div class="feed-preview">' + esc(preview || "（已学习）") + '</div>' +
        (it.url ? '<div class="feed-src">🔗 ' + esc(it.url) + '</div>' : '') +
        '<div class="feed-meta"><span>已学习 · ' + (it.source === "learn" ? "链接蒸馏" : "知识库") + '</span></div></div>';
    }).join("");
  }

  function learn(url) {
    url = String(url || "").trim();
    var status = document.getElementById("kbStatus");
    var btn = document.getElementById("kbLearn");
    if (!backendEnabled()) {
      toast("在线版为只读知识库；学习新链接需本地运行 node emotion/server.js 后访问 ?dev=1", "err");
      return;
    }
    if (!/^https?:\/\//i.test(url)) { toast("请贴一个 http(s) 链接", "err"); return; }
    if (btn) { btn.disabled = true; btn.textContent = "学习中…"; }
    if (status) { status.textContent = "正在抓取正文并蒸馏，可能需要十几秒…"; status.className = "mode-hint"; }
    fetch(apiBase() + "/api/learn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url })
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (o) {
        if (!o.ok || !o.j.ok) throw new Error((o.j && o.j.error) || "HTTP 请求失败");
        toast("已学习：" + ((o.j.item && o.j.item.title) || url));
        var inp = document.getElementById("kbUrl"); if (inp) inp.value = "";
        if (status) { status.textContent = "已入库，对话时会被检索引用"; status.className = "mode-hint"; }
        loadKnowledge();
      })
      .catch(function (e) {
        if (status) { status.textContent = "失败：" + (e && e.message ? e.message : e) + "（确认已 node emotion/server.js 且配置了 AI）"; status.className = "mode-hint err"; }
        toast("学习失败：" + (e && e.message ? e.message : e), "err");
      })
      .then(function () { if (btn) { btn.disabled = false; btn.textContent = "学习"; } });
  }

  function bind() {
    var view = document.getElementById("view-feed");
    if (!view) return;
    if (!view.getAttribute("data-kb-bound")) {
      view.setAttribute("data-kb-bound", "1");
      var btn0 = document.getElementById("kbLearn");
      if (btn0) btn0.addEventListener("click", function () { learn((document.getElementById("kbUrl") || {}).value || ""); });
      var inp = document.getElementById("kbUrl");
      if (inp) inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); learn(inp.value || ""); } });
    }
    if (!backendEnabled()) {
      var btn = document.getElementById("kbLearn");
      if (btn) { btn.disabled = true; btn.textContent = "在线只读"; }
      var status = document.getElementById("kbStatus");
      if (status) { status.textContent = "在线版为只读知识库（已加载 " + (staticData() ? staticData().length : 0) + " 条已学知识）；学习新链接需本地 node emotion/server.js。"; status.className = "mode-hint"; }
    }
    loadKnowledge();
  }

  function init() { bind(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  global.KnowledgeLink = { load: loadKnowledge, learn: learn, render: render };
})(window);
