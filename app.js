/* ============================================================
   听屿 TinV · 应用层
   ============================================================ */

(function () {
  "use strict";

  var Engine = window.EmotionEngine;
  var SEED = window.ExpertLibrarySeed || [];
  var STORE_KEY = "xinyu.v1";

  var VIEW_META = {
    chat: { title: "陪伴对谈", sub: "说点什么吧。它会读懂你的情绪，在该深入的时候轻轻问你一句。" },
    experts: { title: "专家库", sub: "100 位心理学家的陪伴视角。挑一个，让 TA 陪你聊聊。" },
    distill: { title: "人物速写", sub: "把某个你欣赏的人，提炼成一张可对话的视角卡。" },
    history: { title: "会话回看", sub: "回看走过的情绪，你会发现自己比想象中更有力量。" },
    forge: { title: "对话工坊", sub: "从视频/文学学对话、蒸馏语言指纹、用「局子」把情感推到升华；工坊是内嵌的独立子应用。" },
    notebook: { title: "小话本", sub: "把对话里打动你的句子收进这里，低落时翻一翻。" },
    feed: { title: "素材库", sub: "投喂文学作品与视频，作为人物速写与对话学习的语料。" }
  };

  var PROVIDERS = {
    deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    moonshot: { baseUrl: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
    qwen: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
    openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    custom: null
  };

  var EMO_COLOR = {
    anxiety: "#ffcf7a", sadness: "#8fb4ff", anger: "#ff6b81", fear: "#b79cff",
    shame: "#ff9f76", loneliness: "#9fb3c8", fatigue: "#a99baf", joy: "#7fe3c4",
    hope: "#8fe3a0", calm: "#9fb3c8", neutral: "#85808c"
  };

  var state = null;
  var currentSchool = "全部";
  var currentCategory = "psychology";

  /* ---------------- 基础工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function uid(p) { return (p || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function fmtDate(ts) {
    var d = new Date(ts || Date.now());
    return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function short(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; }
  function initial(name) { return esc(String(name || "心").trim().slice(0, 1) || "心"); }

  function toast(msg, kind) {
    var el = $("#toast");
    el.textContent = msg;
    el.className = "toast show" + (kind === "err" ? " err" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = "toast"; }, 3400);
  }

  var VOICE_ENABLED = true; /* 语音已启用；自动优选中文自然语音（Edge 晓晓/云希等） */
  function voiceScore(v) { var n = ((v && v.name) || "") + " " + ((v && v.voiceURI) || ""); var s = 0; if (/^zh/i.test((v && v.lang) || "")) s += 100; else if (/chinese|中文|普通话/i.test(n)) s += 80; if (/natural|online|neural/i.test(n)) s += 50; if (/xiaoxiao|xiaoyi|yunxi|yunyang|yunxia|xiaomo|晓晓|晓伊|云希|云扬|晓墨/i.test(n)) s += 40; if (/google/i.test(n)) s += 20; if (/huihui|kangkang|yaoyao|default|compact|espeak/i.test(n)) s -= 20; return s; }
  function pickBestVoice(voices) { voices = (voices || []).slice(); if (!voices.length) return null; voices.sort(function (a, b) { return voiceScore(b) - voiceScore(a); }); return voices[0]; }
  /* ---------------- 语音合成（浏览器原生 TTS） ---------------- */
  var TTS = (function () {
    var synth = window.speechSynthesis;
    var supported = !!synth;
    function listVoices() { try { return supported ? synth.getVoices() : []; } catch (e) { return []; } }
    function speak(text, opts) {
      if (!supported || !VOICE_ENABLED) return false;
      try {
        synth.cancel();
        var u = new SpeechSynthesisUtterance(String(text || ""));
        var voices = listVoices();
        var v = null;
        if (opts && opts.uri) v = voices.filter(function (x) { return x.voiceURI === opts.uri; })[0] || null;
        if (!v) v = pickBestVoice(voices);
        if (v) u.voice = v;
        u.lang = (v && v.lang) || "zh-CN";
        u.rate = (opts && opts.rate) || 1;
        u.pitch = (opts && opts.pitch) || 1;
        synth.speak(u);
        return true;
      } catch (e) { return false; }
    }
    function stop() { if (supported) { try { synth.cancel(); } catch (e) {} } }
    return { supported: supported, listVoices: listVoices, speak: speak, stop: stop };
  })();

  /* ---------------- 状态 ---------------- */
  function defaultState() {
    return {
      sessions: [],
      activeSessionId: null,
      customExperts: [],
      currentExpertId: "",
      settings: {
        provider: "deepseek",
        baseUrl: PROVIDERS.deepseek.baseUrl,
        model: PROVIDERS.deepseek.model,
        apiKey: "",
        persistKey: true,
        memoryOn: true,
        compressOn: true,
        keepRecent: 12,
        compressAt: 24
      },
      voice: { uri: "", rate: 1, pitch: 1, auto: false },
      chatRef: { styleId: "", setpieceId: "", tone: "warm" },
      memory: [],
      notebook: [],
      view: "chat"
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      var p = JSON.parse(raw);
      var s = defaultState();
      if (p && typeof p === "object") {
        s.sessions = Array.isArray(p.sessions) ? p.sessions : [];
        s.activeSessionId = p.activeSessionId || null;
        s.customExperts = Array.isArray(p.customExperts) ? p.customExperts : [];
        s.currentExpertId = p.currentExpertId || "";
        s.view = VIEW_META[p.view] ? p.view : "chat";
        if (p.settings && typeof p.settings === "object") s.settings = Object.assign(s.settings, p.settings);
        if (p.voice && typeof p.voice === "object") s.voice = Object.assign(s.voice, p.voice);
        if (p.chatRef && typeof p.chatRef === "object") s.chatRef = Object.assign(s.chatRef, p.chatRef);
        if (Array.isArray(p.notebook)) s.notebook = p.notebook;
        if (Array.isArray(p.memory)) s.memory = p.memory;
      }
      return s;
    } catch (e) { return defaultState(); }
  }

  function save() {
    try {
      var data = JSON.parse(JSON.stringify(state));
      if (!data.settings.persistKey) data.settings.apiKey = "";
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { toast("本地存储不可用，刷新后记录会丢失", "err"); }
  }

  function allExperts() { return state.customExperts.concat(SEED); }
  function findExpert(id) {
    if (!id) return null;
    return allExperts().filter(function (e) { return e.id === id; })[0] || null;
  }
  function currentExpert() { return findExpert(state.currentExpertId); }
  function aiReady() { var s = state.settings; return !!(s.apiKey && s.baseUrl && s.model); }

  /* ---------------- 会话 ---------------- */
  function currentSession() {
    if (!state.activeSessionId) return null;
    return state.sessions.filter(function (s) { return s.id === state.activeSessionId; })[0] || null;
  }
  function newSession() {
    var s = {
      id: uid("s"), title: "新的对话", createdAt: Date.now(), updatedAt: Date.now(),
      expertId: state.currentExpertId, messages: []
    };
    state.sessions.unshift(s);
    state.activeSessionId = s.id;
    if (typeof window !== "undefined") window.__sessionId = s.id;
    save();
    return s;
  }
  function getOrCreateSession() { return currentSession() || newSession(); }

  /* ---------------- 视图切换 ---------------- */
  function switchView(name) {
    if (!VIEW_META[name]) name = "chat";
    state.view = name; save();
    $$(".nav-item").forEach(function (b) { b.classList.toggle("active", b.dataset.view === name); });
    $$(".view").forEach(function (v) { v.hidden = v.id !== "view-" + name; });
    $("#viewTitle").textContent = VIEW_META[name].title;
    $("#viewSub").textContent = VIEW_META[name].sub;

    if (name === "chat") { renderChat(); renderEmotion(); renderSideExpert(); }
    if (name === "experts") renderExperts();
    if (name === "distill") renderDistillHint();
    if (name === "history") renderHistory();
    if (name === "forge") mountForge();
    if (name === "notebook") renderNotebook();
    if (name === "feed" && window.FeedLibrary && window.FeedLibrary.render) window.FeedLibrary.render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function mountForge() {
    var f = $("#forgeFrame");
    if (!f) return;
    var want = "../dialogue-forge/index.html";
    if (!f.getAttribute("src") || f.getAttribute("src") === "about:blank") f.setAttribute("src", want);
  }

  function renderStatus() {
    var on = aiReady();
    var pill = $("#aiStatus");
    pill.classList.toggle("on", on);
    pill.innerHTML = "<i></i>" + (on ? "AI 陪伴 · " + esc(state.settings.model) : "本地共情");
    $("#railHint").textContent = on ? "AI 模式 · 失败自动回退本地" : "简易模式 · 非专业诊断，不替代治疗";
    var hint = $("#chatHint");
    if (hint) hint.textContent = on ? "AI 陪伴模式：更自然、追问更贴合；调用失败会自动回退本地。" : "简易模式（离线）· 本产品非专业诊断、不替代治疗；接入 AI 会更懂你。";
  }

  /* ============================================================
     陪伴对谈
     ============================================================ */
  function messageHtml(m, idx, withTools) {
    if (m.role === "assistant") {
      var av = m.expertName ? initial(m.expertName) : "心";
      var src = m.source === "ai" ? "AI 生成" : "本地共情";
      var h = '<div class="msg assistant">' +
        '<div class="avatar">' + av + "</div>" +
        '<div class="bubble-wrap"><div class="bubble">' + esc(m.text) + "</div>" +
        '<div class="msg-meta">' +
        (m.expertName ? '<span class="emo-tag-pill">' + esc(m.expertName) + " 视角</span>" : "") +
        '<span class="src-tag">' + src + "</span>";
      if (withTools) {
        h += '<span class="bubble-tools">' + (VOICE_ENABLED ? '<button data-act="speak" data-idx="' + idx + '">🔊 朗读</button>' : '') + '<button data-act="copy" data-idx="' + idx + '">复制</button><button data-act="note" data-idx="' + idx + '">♡ 收藏</button></span>';
      }
      h += "</div>";
      if (m.hints && m.hints.length) {
        h += '<div class="hint-row">' + m.hints.map(function (x) { return '<button class="hint-chip" data-act="' + esc(x.act || "") + '" data-arg="' + esc(x.arg || "") + '">' + esc(x.label) + '</button>'; }).join("") + '</div>';
      }
      h += "</div></div>";
      return h;
    }
    var tag = m.analysis ? '<span class="emo-tag-pill">' + esc(Engine.emotionTag(m.analysis)) + "</span>" : "";
    var utools = withTools ? '<span class="bubble-tools"><button data-act="note" data-idx="' + idx + '">♡ 收藏</button></span>' : "";
    return '<div class="msg user"><div class="avatar">你</div><div class="bubble-wrap"><div class="bubble">' +
      esc(m.text) + '</div><div class="msg-meta">' + tag + utools + "</div></div></div>";
  }

  function renderChat() {
    var s = currentSession();
    var stream = $("#chatStream");
    var hasMsgs = s && s.messages.length;
    $("#chatEmpty").hidden = !!hasMsgs;

    // 保留 empty 节点，重建消息区
    var html = "";
    if (hasMsgs) {
      html = s.messages.map(function (m, i) { return messageHtml(m, i, true); }).join("");
    }
    // 移除旧消息（保留 #chatEmpty）
    $$(".msg, .typing", stream).forEach(function (el) { el.remove(); });
    if (hasMsgs) {
      stream.insertAdjacentHTML("beforeend", html);
      stream.scrollTop = stream.scrollHeight;
    }
    var turn = s ? s.messages.filter(function (m) { return m.role === "user"; }).length : 0;
    $("#chatTurnChip").textContent = turn + " 轮";
    renderSideExpert();
  }

  function renderSideExpert() {
    var e = currentExpert();
    $("#chatExpertAv").textContent = e ? initial(e.name) : "心";
    $("#chatExpertName").textContent = e ? e.name : "通用陪伴";
    $("#sideExpertAv").textContent = e ? initial(e.name) : "心";
    $("#sideExpertName").textContent = e ? e.name : "通用陪伴";
    $("#sideExpertLine").textContent = e ? (e.oneLine || e.stance || "借 TA 的视角陪你聊聊。") : "以倾听与共情为主，不预设流派。";
  }

  function computeMoodValue(s) {
    if (!s || !s.messages) return 50;
    var vals = [];
    for (var i = s.messages.length - 1; i >= 0 && vals.length < 4; i--) {
      var m = s.messages[i];
      if (m && m.role === "user" && m.analysis) vals.push(m.analysis);
    }
    if (!vals.length) return 50;
    var sum = 0, wsum = 0;
    for (var j = 0; j < vals.length; j++) { var w = Math.pow(0.65, j); sum += vals[j].valence * w; wsum += w; }
    return Math.max(0, Math.min(100, 50 + (sum / wsum) * 50));
  }
  function shareMoodCard() {
    var s2 = currentSession();
    var val = computeMoodValue(s2);
    var mode = val < 45 ? "rain" : (val < 65 ? "sun" : "rainbow");
    var W = 840, H = 1040;
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var g = cv.getContext("2d");
    var bg = g.createLinearGradient(0, 0, 0, H);
    if (mode === "rain") { bg.addColorStop(0, "#1b2438"); bg.addColorStop(1, "#0d121c"); }
    else if (mode === "sun") { bg.addColorStop(0, "#3a3320"); bg.addColorStop(1, "#14110c"); }
    else { bg.addColorStop(0, "#233240"); bg.addColorStop(1, "#0f1720"); }
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (mode === "rain") {
      g.strokeStyle = "rgba(160,195,255,0.5)"; g.lineWidth = 2;
      for (var i = 0; i < 90; i++) { var x = Math.random() * W, y = Math.random() * H * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 24); g.stroke(); }
    } else {
      g.fillStyle = "rgba(255,211,107,0.16)"; g.beginPath(); g.arc(W * 0.74, H * 0.2, 110, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffd36b"; g.beginPath(); g.arc(W * 0.74, H * 0.2, 62, 0, Math.PI * 2); g.fill();
    }
    if (mode === "rainbow") {
      var cols = ["#ff6b6b", "#ffb84d", "#ffe066", "#6bd47a", "#5aa9e6", "#9a8ff5"];
      cols.forEach(function (c, j) { g.strokeStyle = c; g.lineWidth = 15; g.beginPath(); g.arc(W / 2, H * 0.74, 150 - j * 14, Math.PI, 2 * Math.PI); g.stroke(); });
    }
    g.textAlign = "center";
    g.fillStyle = "#f3ecef"; g.font = "600 36px 'Segoe UI','Microsoft YaHei',sans-serif";
    g.fillText("听屿 TinV · 小屿", W / 2, 96);
    var line = mode === "rain" ? "今天，我和小屿一起淋了会儿雨" : (mode === "sun" ? "有阳光，也有小屿在" : "雨过天晴，见到了彩虹");
    g.fillStyle = "#ffffff"; g.font = "700 46px 'Segoe UI','Microsoft YaHei',sans-serif";
    g.fillText(line, W / 2, H * 0.46);
    g.fillStyle = "#c3b8c0"; g.font = "400 25px 'Segoe UI','Microsoft YaHei',sans-serif";
    g.fillText("陪伴不是把情绪变好，而是有人陪你待着", W / 2, H * 0.52);
    g.fillStyle = "#8a8a93"; g.font = "22px 'Segoe UI','Microsoft YaHei',sans-serif";
    var d = new Date();
    g.fillText(d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate() + " · 听屿给的小小纪念", W / 2, H - 72);
    try {
      var a = document.createElement("a");
      a.download = "听屿-心情明信片.png";
      a.href = cv.toDataURL("image/png");
      a.click();
      toast("心情明信片已生成，可在下载里保存/分享");
    } catch (e) { toast("生成失败：" + (e && e.message || e), "err"); }
  }

  function updateWeather() {
    var layer = document.getElementById("weatherLayer");
    var mi = document.getElementById("moodIndicator");
    if (!layer) return;
    if (typeof riskState !== "undefined" && riskState) {
      layer.className = "weather-layer wx-idle"; layer.innerHTML = "";
      if (mi) mi.hidden = true;
      if (window.Mascot && window.Mascot.setWeather) window.Mascot.setWeather("normal");
      return;
    }
    var s = currentSession();
    var hasData = !!(s && s.messages && s.messages.some(function (m) { return m.role === "user" && m.analysis; }));
    var val = computeMoodValue(s);
    if (!hasData) {
      layer.className = "weather-layer wx-idle"; layer.innerHTML = "";
      if (mi) mi.hidden = true;
      window.__pendWeather = "normal";
    if (window.Mascot && window.Mascot.setWeather) window.Mascot.setWeather("normal");
      return;
    }
    var mode = val < 45 ? "rain" : (val < 65 ? "sun" : "rainbow");
    layer.className = "weather-layer wx-" + mode;
    if (mode === "rain") {
      var n = Math.max(18, Math.min(140, Math.round(45 + (50 - val) / 50 * 100)));
      var html = "";
      for (var i = 0; i < n; i++) {
        html += '<span class="rain-drop" style="left:' + (Math.random() * 100).toFixed(1) + '%;animation-duration:' + (0.5 + Math.random() * 0.7).toFixed(2) + 's;animation-delay:' + (-Math.random() * 1.6).toFixed(2) + 's;opacity:' + (0.35 + Math.random() * 0.5).toFixed(2) + '"></span>';
      }
      layer.innerHTML = html;
    } else {
      layer.innerHTML = '<div class="wx-sun"></div><div class="wx-cloud c1"></div><div class="wx-cloud c2"></div>' + (mode === "rainbow" ? '<div class="wx-rainbow"></div>' : "");
    }
    if (mi) { mi.hidden = false; var t = mi.querySelector(".mi-text"); var _lb = mode === "rain" ? "陪你待一会儿" : (mode === "sun" ? "有阳光，也在" : "慢慢亮起来了"); if (t) t.textContent = _lb; mi.setAttribute("data-mode", mode); mi.title = "天气只是陪着你，不是给你的心情打分；不用为了变晴而假装好起来。"; }
    window.__pendWeather = mode;
    if (window.Mascot && window.Mascot.setWeather) window.Mascot.setWeather(mode);
  }
  function renderEmotion() {
    updateWeather();
    updateAiNudge();
    var s = currentSession();
    var last = null;
    if (s) {
      for (var i = s.messages.length - 1; i >= 0; i--) {
        if (s.messages[i].role === "user" && s.messages[i].analysis) { last = s.messages[i]; break; }
      }
    }
    var badge = $("#emoBadge");
    if (!last) {
      if ($("#emoEmpty")) $("#emoEmpty").hidden = false;
      if ($("#emoPanel")) $("#emoPanel").hidden = true;
      if ($("#emoDot")) $("#emoDot").style.background = "var(--muted)";
      if (badge) { badge.dataset.emotion = "neutral"; var bt = badge.querySelector(".eb-text"); if (bt) bt.textContent = "待聊"; }
      return;
    }
    var a = last.analysis;
    if ($("#emoEmpty")) $("#emoEmpty").hidden = true;
    if ($("#emoPanel")) $("#emoPanel").hidden = false;
    if ($("#emoDot")) $("#emoDot").style.background = EMO_COLOR[a.emotion] || "var(--warm)";
    if ($("#emoLabel")) $("#emoLabel").textContent = a.emotionLabel;
    if ($("#emoTag")) $("#emoTag").textContent = "强度 " + a.intensity;
    if (badge) { badge.dataset.emotion = a.emotion; var bt2 = badge.querySelector(".eb-text"); if (bt2) bt2.textContent = a.emotionLabel + " · " + a.intensity; }

    var vf = $("#emoValenceFill");
    var vw = Math.abs(a.valence) * 50;
    vf.style.left = (a.valence >= 0 ? 50 : 50 - vw) + "%";
    vf.style.width = vw + "%";
    $("#emoArousalFill").style.left = "0";
    $("#emoArousalFill").style.width = a.arousal * 100 + "%";
    $("#emoIntensityFill").style.left = "0";
    $("#emoIntensityFill").style.width = a.intensity + "%";

    $("#emoThemes").innerHTML = a.themes.length
      ? a.themes.map(function (t) { return '<span class="t">' + esc(t) + "</span>"; }).join("")
      : '<span class="t">暂无明显主题</span>';

    var sum = Engine.summarizeConversation(s.messages);
    $("#emoTrendText").textContent = sum.trend;
    renderTrendSvg(sum.valenceSeries);
    $("#emoNote").textContent = buildEmoNote(a, sum);
  }

  function buildEmoNote(a, sum) {
    if (a.risk.level >= 2) return "你此刻的话让我很担心你。请一定看看下方的支持渠道，别一个人扛。";
    if (a.risk.level === 1) return "听起来你正经历很沉的一段。如果愿意，可以试着把感受说给信任的人听。";
    if (a.emotion === "joy" || a.emotion === "hope") return "能感觉到你状态在变好，这份轻松值得多停留一会儿。";
    if (sum.trend === "回暖") return "你的情绪整体在回升，这是很不容易的一步。";
    if (a.intensity >= 55) return "此刻情绪比较强烈，先慢一点，我陪你一起。";
    return "我在认真听你说，你可以慢慢来。";
  }

  function renderTrendSvg(series) {
    var svg = $("#emoTrendSvg");
    if (!series || series.length < 2) {
      svg.innerHTML = '<line x1="0" y1="28" x2="240" y2="28" stroke="rgba(255,255,255,0.14)" stroke-dasharray="3 5"/>';
      return;
    }
    var n = series.length;
    var pts = series.map(function (v, i) {
      var x = n === 1 ? 0 : (i / (n - 1)) * 240;
      var y = 28 - v * 22;
      return [Math.round(x), Math.round(y)];
    });
    var line = pts.map(function (p) { return p[0] + "," + p[1]; }).join(" ");
    var dots = pts.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.6" fill="#ff9f76"/>'; }).join("");
    svg.innerHTML =
      '<polyline points="' + line + '" fill="none" stroke="url(#trendGrad)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<defs><linearGradient id="trendGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9a7ff"/><stop offset="1" stop-color="#ff9f76"/></linearGradient></defs>' +
      dots;
  }

  function appendTyping() {
    var stream = $("#chatStream");
    var el = document.createElement("div");
    el.className = "msg assistant typing";
    el.innerHTML = '<div class="avatar">' + (currentExpert() ? initial(currentExpert().name) : "心") + '</div>' +
      '<div class="bubble-wrap"><div class="bubble">正在体会你的话…</div></div>';
    stream.appendChild(el);
    stream.scrollTop = stream.scrollHeight;
  }
  function removeTyping() { $$(".typing").forEach(function (el) { el.remove(); }); }

  var TONES = [
    { key: "warm", label: "温柔陪伴", hint: "先接住情绪，语气柔和、不评判、不催促；这是默认风格。" },
    { key: "calm", label: "理性清晰", hint: "简短、有条理，少铺垫，直接点出关键与一个可思考的问题。" },
    { key: "direct", label: "直白坦诚", hint: "不绕弯子，真诚说出你看到的，但仍保持尊重与温度。" },
    { key: "poetic", label: "诗意留白", hint: "用意象、短句和留白表达，克制而有余味，不堆砌辞藻。" },
    { key: "humor", label: "轻幽默", hint: "适度用轻松或自嘲化解紧绷，但不轻佻、不消解对方的痛苦。" },
    { key: "philo", label: "哲思", hint: "借一点哲学视角（可控/不可控、意义、无常），把问题往更深处带一层。" },
    { key: "action", label: "行动导向", hint: "在共情之后，给一个很小、马上能做的一步，不列长计划。" }
  ];

  function buildRefPayload() {
    var out = { style: null, setpiece: null, tone: TONES[0] };
    try {
      out.tone = TONES.filter(function (t) { return t.key === (state.chatRef && state.chatRef.tone); })[0] || TONES[0];
      if (state.chatRef && state.chatRef.styleId) {
        out.style = (window.DialogueForgeLibrary || []).filter(function (x) { return x.id === state.chatRef.styleId; })[0] || null;
      }
      if (state.chatRef && state.chatRef.setpieceId) {
        out.setpiece = ((window.DialogueForgeSeed || {}).setpieces || []).filter(function (x) { return x.id === state.chatRef.setpieceId; })[0] || null;
      }
    } catch (e) {}
    return out;
  }

  function renderRefOptions() {
    var toneSel = $("#refTone"), styleSel = $("#refStyle"), spSel = $("#refSetpiece");
    if (!toneSel || !styleSel || !spSel) return;
    var lib = window.DialogueForgeLibrary || [];
    var sps = (window.DialogueForgeSeed || {}).setpieces || [];
    toneSel.innerHTML = TONES.map(function (t) {
      return '<option value="' + esc(t.key) + '">' + esc(t.label) + "</option>";
    }).join("");
    styleSel.innerHTML = '<option value="">不参照（默认共情）</option>' + lib.map(function (x) {
      return '<option value="' + esc(x.id) + '">' + esc(x.title) + " · " + esc(x.author || "") + "</option>";
    }).join("");
    spSel.innerHTML = '<option value="">不参照</option>' + sps.map(function (x) {
      return '<option value="' + esc(x.id) + '">' + esc(x.name) + " · " + esc(x.category || "") + "</option>";
    }).join("");
    toneSel.value = (state.chatRef && state.chatRef.tone) || "warm";
    styleSel.value = (state.chatRef && state.chatRef.styleId) || "";
    spSel.value = (state.chatRef && state.chatRef.setpieceId) || "";
  }

  function sendMessage() {
    var input = $("#chatInput");
    var text = input.value.trim();
    if (!text) return;
    window.__chatRef = buildRefPayload();
    window.__chatMemory = state.settings.memoryOn ? (state.memory || []).map(function (m) { return "- " + m.text; }) : [];
    var session = getOrCreateSession(); if (!session) session = newSession();
    window.__chatSummary = (session && session.summary) || "";
    window.__chatRecent = state.settings.keepRecent || 12;

    var expert = currentExpert();
    var analysis = Engine.analyzeEmotion(text);

    session.messages.push({ role: "user", text: text, at: Date.now(), analysis: analysis });
    if (session.messages.filter(function (m) { return m.role === "user"; }).length === 1) {
      session.title = short(text, 24);
    }
    session.updatedAt = Date.now();
    input.value = "";
    autoGrow();
    save();
    renderChat();
    renderEmotion();

    var cmd = tryCommand(text, session, expert);
    if (cmd) {
      session.messages.push({ role: "assistant", text: cmd.text, at: Date.now(), source: "local", expertName: "", hints: cmd.hints || [] });
      session.updatedAt = Date.now();
      save(); renderChat(); renderEmotion();
      return;
    }

    if (riskState) { handleRiskTurn(text); return; }
    var risk = analysis.risk.level;

    if (risk >= 2) {
      riskState = "check";
      var ask = "我听到你现在真的很痛苦，谢谢你愿意说出来。我想认真地陪你确认一件事：这段时间，你心里有没有过伤害自己、或者不想活了的念头？";
      session.messages.push({ role: "assistant", text: ask, at: Date.now(), source: "local", expertName: "", hints: [{ label: "有，我很难受", act: "riskYes" }, { label: "没有，只是很累", act: "riskNo" }] });
      session.updatedAt = Date.now();
      save(); renderChat(); renderEmotion();
      var _wl = document.getElementById("weatherLayer"); if (_wl) { _wl.className = "weather-layer wx-idle"; _wl.innerHTML = ""; } var _mi = document.getElementById("moodIndicator"); if (_mi) _mi.hidden = true;
      TTS.speak(ask, voiceOpts());
      return;
    }

    setSending(true);
    appendTyping();

    function finish(reply) {
      removeTyping();
      session.messages.push({
        role: "assistant", text: reply.text, at: Date.now(), source: reply.source,
        expertName: reply.expertName || "", question: reply.question || "", questionFrom: reply.questionFrom || "",
        refs: reply.refs || [], hints: buildReplyHints(reply, analysis, text)
      });
      session.updatedAt = Date.now();
      save(); renderChat(); renderEmotion();
      if (state.settings.memoryOn) maybeMemorize(session);
      if (state.settings.compressOn) maybeCompress(session);
      setSending(false);
      if (state.voice.auto && reply.text) TTS.speak(reply.text, voiceOpts());
      if (risk === 1) toast("如果你正处在很沉的时刻，别独自扛：心理援助热线 12356");
    }

    if (!backendMode() && aiReady()) {
      Engine.aiReply(session.messages.slice(0, -0), analysis, expert, state.settings).then(function (reply) {
        finish(reply);
      }).catch(function (err) {
        removeTyping();
        var local = Engine.buildLocalReply(text, analysis, expert, { tone: state.chatRef.tone, prevUser: prevUserText(session) });
        toast("AI 调用失败，已回退本地共情：" + (err && err.message ? err.message : ""), "err");
        finish(local);
      });
    } else if (backendMode()) {
      var _msgs = Engine.buildChatMessages(session.messages.slice(0, -0), analysis, expert);
      fetch(apiBase() + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: _msgs }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.ok && j.text) { finish({ text: j.text, source: "ai", expertName: expert ? expert.name : "", hints: autoHints(analysis) }); }
        else { throw new Error((j && j.error) || "后端未返回"); }
      }).catch(function (err) {
        removeTyping();
        toast("后端 AI 失败，回退本地：" + (err && err.message ? err.message : ""), "err");
        finish(Engine.buildLocalReply(text, analysis, expert, { tone: state.chatRef.tone, prevUser: prevUserText(session) }));
      });
    } else {
      setTimeout(function () {
        finish(Engine.buildLocalReply(text, analysis, expert, { tone: state.chatRef.tone, prevUser: prevUserText(session) }));
      }, 420);
    }
  }

  function maybeMemorize(session) {
    if (!state.settings.memoryOn) return;
    if (!session || !session.messages) return;
    var userTurns = session.messages.filter(function (m) { return m.role === "user"; }).length;
    if (userTurns < 2 || userTurns % 2 !== 0) return;
    var pts = Engine.extractMemory(session.messages);
    if (pts.length) {
      state.memory = state.memory || [];
      pts.forEach(function (p) { if (!state.memory.some(function (x) { return x.text === p; })) state.memory.unshift({ id: uid("m"), text: p, at: Date.now() }); });
      if (state.memory.length > 30) state.memory = state.memory.slice(0, 30);
      save();
    }
    if (aiReady() && Engine.distillMemoryAI) {
      Engine.distillMemoryAI(session.messages, state.settings).then(function (list) {
        if (!list || !list.length) return;
        state.memory = state.memory || [];
        list.forEach(function (t) { if (!state.memory.some(function (x) { return x.text === t; })) state.memory.unshift({ id: uid("m"), text: t, at: Date.now() }); });
        if (state.memory.length > 30) state.memory = state.memory.slice(0, 30);
        save();
      }).catch(function () {});
    }
  }

  function maybeCompress(session) {
    if (!state.settings.compressOn) return;
    if (!session || !session.messages) return;
    var at = state.settings.compressAt || 24;
    if (session.messages.length <= at) return;
    var keep = state.settings.keepRecent || 12;
    var older = session.messages.slice(0, session.messages.length - keep);
    if (older.length < 4) return;
    session.summary = Engine.compressLocal(older);
    session.summaryUpTo = older.length;
    save();
    if (aiReady() && Engine.compressAI) {
      Engine.compressAI(older, state.settings).then(function (sum) { if (sum) { session.summary = sum; save(); } }).catch(function () {});
    }
  }

  function setSending(on) {
    var btn = $("#btnSend");
    btn.disabled = on;
    btn.classList.toggle("loading", on);
    btn.querySelector(".btn-label").textContent = on ? "体会中" : "发送";
  }

  function voiceOpts() { return { uri: state.voice.uri, rate: state.voice.rate, pitch: state.voice.pitch }; }

  function autoGrow() {
    var ta = $("#chatInput");
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
  }

  /* ============================================================
     专家库
     ============================================================ */
  function schoolsOf(cat) {
    return cat === "philosophy" ? (window.PHILO_SCHOOLS || []) : (window.EXPERT_SCHOOLS || []);
  }

  function countByCategory(cat) {
    return allExperts().filter(function (e) { return (e.category || "psychology") === cat; }).length;
  }

  function renderCategoryTabs() {
    var cats = window.EXPERT_CATEGORIES || [{ key: "psychology", label: "心理" }, { key: "philosophy", label: "哲学" }];
    var el = $("#categoryTabs");
    if (!el) return;
    el.innerHTML = cats.map(function (c) {
      return '<button class="cat-tab' + (c.key === currentCategory ? " active" : "") + '" data-cat="' + esc(c.key) + '">' + esc(c.label) + '<span class="ct-num">' + countByCategory(c.key) + "</span></button>";
    }).join("");
  }

  function renderSchoolFilters() {
    var schools = ["全部"].concat(schoolsOf(currentCategory));
    if (currentCategory === "psychology") schools = schools.concat(["自定义提炼"]);
    $("#schoolFilters").innerHTML = schools.map(function (s) {
      return '<button class="sf' + (s === currentSchool ? " active" : "") + '" data-school="' + esc(s) + '">' + esc(s) + "</button>";
    }).join("");
  }

  function expertCardHtml(e) {
    var isCur = e.id === state.currentExpertId;
    var isMine = e.source === "distilled";
    return '<div class="expert-card">' +
      '<div class="ec-head"><div class="ec-av">' + initial(e.name) + '</div>' +
      '<div><div class="ec-name">' + esc(e.name) + '</div>' +
      '<div class="ec-sub">' + esc(e.school || "") + (e.era ? " · " + esc(e.era) : "") + "</div></div></div>" +
      '<div class="ec-oneline">' + esc(e.oneLine || e.stance || "借 TA 的视角陪你聊聊。") + "</div>" +
      '<div class="ec-tags">' + (e.tags || e.bestFor || []).slice(0, 3).map(function (t) { return '<span class="t">' + esc(t) + "</span>"; }).join("") + "</div>" +
      '<div class="ec-foot"><span class="src">' + (isMine ? "我的提炼" : "基于公开理论提炼") + "</span>" +
      '<span style="display:flex;gap:8px">' + (isMine ? '<button class="linkbtn danger" data-del="' + esc(e.id) + '">删除</button>' : "") +
      '<button class="btn primary mini" data-use="' + esc(e.id) + '">' + (isCur ? "当前视角" : "用它陪伴") + "</button></span></div></div>";
  }
  function scoreExpertFor(e, analysis, text) {
    var hay = [e.name, e.school, e.oneLine, e.stance, (e.tags || []).join(" "), (e.bestFor || []).join(" ")].join(" ").toLowerCase();
    var t = String(text || ""), sc = 0;
    (e.bestFor || []).concat(e.tags || []).forEach(function (k) { if (k && k.length >= 2 && t.indexOf(k) >= 0) sc += 3; });
    ((analysis && analysis.themes) || []).forEach(function (th) { if (th && hay.indexOf(th) >= 0) sc += 2; });
    var bonus = EMO_SCHOOL_BONUS[(analysis && analysis.emotion) || ""] || [];
    if (bonus.indexOf(e.school) >= 0) sc += 2;
    return sc;
  }
  function lastUserAnalysis() {
    var s2 = currentSession(); if (!s2 || !s2.messages) return null;
    for (var i = s2.messages.length - 1; i >= 0; i--) if (s2.messages[i].role === "user") return { text: s2.messages[i].text || "", analysis: s2.messages[i].analysis || null };
    return null;
  }
  function renderExperts() {
    renderCategoryTabs();
    renderSchoolFilters();
    var kw = ($("#expertSearch").value || "").trim().toLowerCase();
    var cat = currentCategory;
    var base = allExperts().filter(function (e) { return (e.category || "psychology") === cat; });
    function matchKw(e) { if (!kw) return true; var hay = [e.name, e.school, e.oneLine, e.stance, (e.tags || []).join(" "), (e.bestFor || []).join(" ")].join(" ").toLowerCase(); return hay.indexOf(kw) !== -1; }
    var browsing = !kw && currentSchool === "全部";
    var grid = $("#expertGrid"), emptyEl = $("#expertEmpty");
    if (browsing) {
      var lu = lastUserAnalysis();
      var recHtml = "";
      if (lu && lu.analysis) {
        var rec = base.map(function (e) { return { e: e, sc: scoreExpertFor(e, lu.analysis, lu.text) }; }).filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 6).map(function (x) { return x.e; });
        if (rec.length) recHtml = '<details class="expert-group" open><summary>✨ 为本次对话推荐（' + rec.length + '）</summary><div class="expert-grid">' + rec.map(expertCardHtml).join("") + "</div></details>";
      }
      var bySchool = {};
      base.forEach(function (e) { var k = e.school || "其他"; (bySchool[k] = bySchool[k] || []).push(e); });
      var schools = Object.keys(bySchool).map(function (sc) { return '<details class="expert-group"><summary>' + esc(sc) + ' · ' + bySchool[sc].length + ' 位</summary><div class="expert-grid">' + bySchool[sc].map(expertCardHtml).join("") + "</div></details>"; }).join("");
      grid.innerHTML = '<div class="experts-browse">' + recHtml + schools + "</div>";
      emptyEl.hidden = true;
    } else {
      var list = base.filter(function (e) {
        if (currentSchool === "自定义提炼") { if (e.source !== "distilled") return false; }
        else if (currentSchool !== "全部") { if (e.school !== currentSchool) return false; }
        return matchKw(e);
      });
      grid.innerHTML = list.map(expertCardHtml).join("");
      emptyEl.hidden = list.length > 0;
    }
    var catLabel = cat === "philosophy" ? "哲学" : "心理";
    $("#expertCount").textContent = "「" + catLabel + "」共 " + countByCategory(cat) + " 位 · 全部 " + allExperts().length + " 位";
  }

  function useExpert(id) {
    state.currentExpertId = id; save();
    var e = findExpert(id);
    renderSideExpert(); renderExperts();
    switchView("chat");
    toast((e ? e.name : "通用陪伴") + " 已就位，开始聊聊吧");
    setTimeout(function () { var i = $("#chatInput"); if (i) i.focus(); }, 200);
  }

  /* ============================================================
     人物速写
     ============================================================ */
  function renderDistillHint() {
    $("#distillHint").textContent = aiReady()
      ? "AI 已接入。语料越真实，提炼出的陪伴视角越像 TA。"
      : "提炼需要 AI 接口：先点左下「AI 接口配置」填入 Key；没配置时也可以直接在专家库挑一个内置视角。";
  }
  function updateCorpusChip() {
    var n = ($("#dCorpus").value || "").replace(/\s/g, "").length;
    $("#corpusChip").textContent = n + " 字";
  }

  function setDistillLoading(on) {
    var b = $("#btnDistill");
    b.disabled = on; b.classList.toggle("loading", on);
    b.querySelector(".btn-label").textContent = on ? "提炼中" : "开始提炼";
  }

  function runDistill() {
    var name = $("#dName").value.trim();
    var corpus = $("#dCorpus").value.trim();
    if (!name) { toast("先给这个人物起个名字", "err"); $("#dName").focus(); return; }
    if (corpus.replace(/\s/g, "").length < 40) { toast("语料太少了，至少 40 字，最好 800 字以上", "err"); $("#dCorpus").focus(); return; }
    if (!aiReady()) { toast("提炼需要 AI 接口：先在左下配置 Key，或去专家库选内置视角", "err"); return; }

    var meta = {
      id: uid("dx"), name: name,
      identity: $("#dIdentity").value.trim(),
      school: "自定义提炼",
      corpus: corpus,
      bestFor: $("#dBestFor").value.trim(),
      createdAt: Date.now()
    };
    setDistillLoading(true);
    $("#distillResultCard").hidden = false;
    $("#distillResultCard").innerHTML = '<div class="mode-hint">正在把 TA 的陪伴方式提炼成一张卡…</div>';

    Engine.distillExpert(meta, state.settings, $("#dDepth").value).then(function (expert) {
      if (meta.bestFor) {
        expert.bestFor = meta.bestFor.split(/[、,，\s]+/).filter(Boolean).concat(expert.bestFor || []);
      }
      if (meta.identity && /咨询|治疗|心理|流派/.test(meta.identity)) expert.school = meta.identity.slice(0, 10) || expert.school;
      state.customExperts.unshift(expert);
      save();
      renderDistillResult(expert);
      renderDistillHint();
      toast("提炼完成，人物卡已存入「自定义提炼」");
    }).catch(function (err) {
      $("#distillResultCard").innerHTML = '<div class="mode-hint">提炼失败：' + esc(err && err.message ? err.message : "未知错误") + "。可稍后重试。</div>";
      toast("提炼失败：" + (err && err.message ? err.message : ""), "err");
    }).finally(function () { setDistillLoading(false); });
  }

  function renderDistillResult(e) {
    var h = '<div class="preview-card"><div class="pv-head"><div class="pv-av">' + initial(e.name) + "</div>" +
      '<div><h3>' + esc(e.name) + '</h3><div class="pv-sub">' + esc(e.school || "自定义提炼") + (e.corpusChars ? " · 语料 " + e.corpusChars + " 字" : "") + " · 基于语料提炼</div></div></div>";
    if (e.oneLine) h += '<div class="preview-sec"><h4>一句话信条</h4><p>' + esc(e.oneLine) + "</p></div>";
    if (e.stance) h += '<div class="preview-sec"><h4>核心立场</h4><p>' + esc(e.stance) + "</p></div>";
    if (e.mentalModels && e.mentalModels.length) {
      h += '<div class="preview-sec"><h4>心智模型</h4><ul>' + e.mentalModels.map(function (m) { return "<li><b>" + esc(m.name) + "</b>：" + esc(m.desc) + "</li>"; }).join("") + "</ul></div>";
    }
    if (e.askStyle && e.askStyle.length) {
      h += '<div class="preview-sec"><h4>惯用提问</h4><ul>' + e.askStyle.map(function (q) { return "<li>" + esc(q) + "</li>"; }).join("") + "</ul></div>";
    }
    if (e.voice && e.voice.signature && e.voice.signature.length) {
      h += '<div class="preview-sec"><h4>语言指纹</h4><p>' + e.voice.signature.map(esc).join("、") + (e.voice.taboo && e.voice.taboo.length ? "（绝不说：" + e.voice.taboo.map(esc).join("、") + "）" : "") + "</p></div>";
    }
    if (e.antiPatterns && e.antiPatterns.length) {
      h += '<div class="preview-sec"><h4>反感</h4><p>' + e.antiPatterns.map(esc).join("；") + "</p></div>";
    }
    h += '<div class="composer-foot" style="margin-top:16px"><button class="btn primary full" data-use="' + esc(e.id) + '">用它陪我聊聊</button></div></div>';
    $("#distillResultCard").innerHTML = h;
  }

  /* ============================================================
     会话回看
     ============================================================ */
  var MOODS = [
    { key: "joy", label: "开心", emoji: "🌤️", color: "#7fe3c4" },
    { key: "sadness", label: "难过", emoji: "🌧️", color: "#8fb4ff" },
    { key: "anxiety", label: "焦虑", emoji: "🌀", color: "#ffcf7a" },
    { key: "anger", label: "生气", emoji: "🔥", color: "#ff6b81" },
    { key: "loneliness", label: "孤独", emoji: "🌙", color: "#9fb3c8" },
    { key: "fatigue", label: "疲惫", emoji: "☕", color: "#a99baf" },
    { key: "hope", label: "希望", emoji: "🌱", color: "#8fe3a0" },
    { key: "calm", label: "平静", emoji: "🍃", color: "#9fb3c8" },
    { key: "neutral", label: "随笔", emoji: "✍️", color: "#b9a7ff" }
  ];
  var noteFilter = "全部";

  function moodMeta(key) {
    for (var i = 0; i < MOODS.length; i++) if (MOODS[i].key === key) return MOODS[i];
    return MOODS[MOODS.length - 1];
  }
  function moodKeyOfLabel(label) {
    for (var i = 0; i < MOODS.length; i++) if (MOODS[i].label === label) return MOODS[i].key;
    return "neutral";
  }

  function addNote(text, meta) {
    text = String(text || "").trim();
    if (!text) return false;
    meta = meta || {};
    var key = meta.moodKey || "neutral";
    var m = moodMeta(key);
    state.notebook = state.notebook || [];
    state.notebook.unshift({
      id: uid("n"), text: text, at: Date.now(),
      source: meta.source || "手写",
      mood: meta.mood || "",
      moodKey: key, emoji: meta.emoji || m.emoji, color: meta.color || m.color,
      kind: meta.kind || "note", title: meta.title || ""
    });
    save();
    return true;
  }

  function exportNotes() {
    var list = state.notebook || [];
    if (!list.length) { toast("小话本还是空的", "err"); return; }
    var txt = list.map(function (n) {
      var head = (n.kind === "page" && n.title) ? "【" + n.title + "】\n" : "";
      return head + "· " + n.text + (n.mood ? "  [" + n.mood + "]" : "") + "  — " + fmtDate(n.at);
    }).join("\n\n");
    var blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "小话本-" + new Date().toISOString().slice(0, 10) + ".txt";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast("已导出小话本");
  }

  function renderNotebookFilters() {
    var box = $("#noteFilters");
    if (!box) return;
    var chips = [{ key: "全部", label: "全部" }].concat(MOODS.map(function (m) { return { key: m.key, label: m.emoji + " " + m.label }; }));
    box.innerHTML = chips.map(function (c) {
      return '<button class="nf-chip' + (noteFilter === c.key ? " active" : "") + '" data-nfilter="' + esc(c.key) + '">' + esc(c.label) + "</button>";
    }).join("");
  }

  function renderNotebook() {
    renderNotebookFilters();
    var all = state.notebook || [];
    var list = noteFilter === "全部" ? all : all.filter(function (n) { return n.moodKey === noteFilter; });
    var empty = $("#noteEmpty"), box = $("#noteList");
    if (!box) return;
    if (empty) empty.hidden = list.length > 0;
    box.innerHTML = list.map(function (n) {
      var m = moodMeta(n.moodKey);
      var tag = '<span class="note-mood" style="color:' + m.color + '">' + m.emoji + " " + esc(n.mood || m.label) + "</span>";
      var del = '<button class="linkbtn danger" data-del-note="' + esc(n.id) + '">删除</button>';
      if (n.kind === "page") {
        return '<div class="note-item note-page" style="--nc:' + m.color + '">' +
          '<div class="note-page-head"><span class="note-sticker">' + m.emoji + "</span><strong>" + esc(n.title || "一页话本") + "</strong></div>" +
          '<div class="note-text">' + esc(n.text) + "</div>" +
          '<div class="note-meta">' + tag + '<span class="note-src">' + esc(n.source || "") + " · " + fmtDate(n.at) + "</span>" + del + "</div></div>";
      }
      return '<div class="note-item" style="--nc:' + m.color + '">' +
        '<div class="note-text"><span class="note-sticker">' + m.emoji + " </span>" + esc(n.text) + "</div>" +
        '<div class="note-meta">' + tag + '<span class="note-src">' + esc(n.source || "") + " · " + fmtDate(n.at) + "</span>" + del + "</div></div>";
    }).join("");
  }

  function buildNotebookPage(s) {
    var sum = Engine.summarizeConversation(s.messages);
    var quotes = [];
    s.messages.forEach(function (msg) {
      if (msg.role === "assistant" && msg.text) {
        var firstLine = String(msg.text).split("\n")[0].trim();
        if (firstLine) quotes.push("· " + firstLine);
      }
    });
    var text = "对话 " + sum.turns + " 轮，主要情绪：" + (sum.dominantEmotion || "—") + "，走向：" + sum.trend + "。\n" + quotes.slice(0, 4).join("\n");
    var ok = addNote(text, { source: "对话回看", mood: sum.dominantEmotion, moodKey: moodKeyOfLabel(sum.dominantEmotion), kind: "page", title: s.title || "一段对话" });
    if (ok) toast("已生成一页话本");
  }

  function renderHistory() {
    var list = state.sessions.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    $("#sessionEmpty").hidden = list.length > 0;
    $("#sessionList").innerHTML = list.map(function (s) {
      var turn = s.messages.filter(function (m) { return m.role === "user"; }).length;
      var sum = Engine.summarizeConversation(s.messages);
      return '<div class="session-item' + (s.id === state.activeSessionId ? " active" : "") + '" data-sid="' + esc(s.id) + '">' +
        '<div class="si-title">' + esc(s.title || "新的对话") + "</div>" +
        '<div class="si-meta"><span>' + turn + " 轮 · " + esc(sum.dominantEmotion) + "</span><span>" + fmtDate(s.updatedAt) + "</span></div></div>";
    }).join("");
    var active = currentSession();
    if (active && active.messages.length) renderSessionDetail(active);
    else $("#sessionDetail").innerHTML = '<div class="detail-empty"><h3>选择左侧的一段对话</h3><p>回看当时的情绪走向，以及你走过了哪些心情。</p></div>';
  }

  function renderSessionDetail(s) {
    var sum = Engine.summarizeConversation(s.messages);
    var h = '<div class="sd-head"><div><span class="eyebrow">REPLAY</span><h2 style="margin:6px 0 0;font-size:16px">' + esc(s.title || "新的对话") + "</h2></div>" +
      '<div class="sd-head-actions"><button class="btn quiet mini" data-make-page="' + esc(s.id) + '">生成话本</button><button class="linkbtn danger" data-del-session="' + esc(s.id) + '">删除这段</button></div></div>';
    h += '<div class="sd-summary">' +
      '<div class="sd-stat"><div class="k">对话轮次</div><div class="v">' + sum.turns + " 轮</div></div>" +
      '<div class="sd-stat"><div class="k">主导情绪</div><div class="v">' + esc(sum.dominantEmotion) + "</div></div>" +
      '<div class="sd-stat"><div class="k">情绪走向</div><div class="v">' + esc(sum.trend) + "</div></div>" +
      "</div>";
    h += '<div class="sd-msgs">' + s.messages.map(function (m, i) { return messageHtml(m, i, false); }).join("") + "</div>";
    $("#sessionDetail").innerHTML = h;
  }

  function openSession(id) {
    state.activeSessionId = id; save();
    renderHistory();
  }
  function deleteSession(id) {
    if (!confirm("删除这段对话记录？删除后无法恢复。")) return;
    state.sessions = state.sessions.filter(function (s) { return s.id !== id; });
    if (state.activeSessionId === id) state.activeSessionId = state.sessions.length ? state.sessions[0].id : null;
    save();
    renderHistory();
    toast("已删除");
  }

  /* ============================================================
     语音设置
     ============================================================ */
  function populateVoices() {
    var voices = TTS.listVoices();
    var zh = voices.filter(function (v) { return /^zh/i.test(v.lang); });
    var use = (zh.length ? zh : voices).slice().sort(function (a, b) { return voiceScore(b) - voiceScore(a); });
    var sel = $("#voiceSelect");
    if (!use.length) {
      sel.innerHTML = '<option value="">（未检测到可用音色）</option>';
      $("#voiceEmptyHint").hidden = false;
      return;
    }
    $("#voiceEmptyHint").hidden = zh.length > 0;
    sel.innerHTML = use.map(function (v) {
      return '<option value="' + esc(v.voiceURI) + '">' + esc(v.name) + " · " + esc(v.lang) + "</option>";
    }).join("");
    if (state.voice.uri) sel.value = state.voice.uri;
    if (!sel.value) sel.value = use[0].voiceURI;
  }

  function openVoice() {
    populateVoices();
    $("#voiceRate").value = state.voice.rate || 1;
    $("#voicePitch").value = state.voice.pitch || 1;
    $("#voiceRateVal").textContent = (state.voice.rate || 1).toFixed(2).replace(/0$/, "") + "×";
    $("#voicePitchVal").textContent = (state.voice.pitch || 1).toFixed(2);
    $("#voiceAuto").checked = !!state.voice.auto;
    $("#voiceModal").hidden = false;
  }
  function saveVoice() {
    state.voice = {
      uri: $("#voiceSelect").value,
      rate: num($("#voiceRate").value) || 1,
      pitch: num($("#voicePitch").value) || 1,
      auto: $("#voiceAuto").checked
    };
    save();
    $("#voiceModal").hidden = true;
    toast("语音设置已保存");
  }
  function testVoice() {
    var text = "你好，我在这里。你可以慢慢说，我会认真听。";
    var ok = TTS.speak(text, { uri: $("#voiceSelect").value, rate: num($("#voiceRate").value) || 1, pitch: num($("#voicePitch").value) || 1 });
    if (!ok) toast("当前浏览器不支持语音合成", "err");
  }

  /* ============================================================
     设置 / 危机
     ============================================================ */
  function openSettings() {
    var s = state.settings;
    $("#setProvider").value = s.provider || "custom";
    $("#setBaseUrl").value = s.baseUrl || "";
    $("#setModel").value = s.model || "";
    $("#setKey").value = s.apiKey || "";
    $("#setPersist").checked = s.persistKey !== false;
    if ($("#setMemoryOn")) $("#setMemoryOn").checked = s.memoryOn !== false;
    if ($("#setCompressOn")) $("#setCompressOn").checked = s.compressOn !== false;
    if ($("#setKeepRecent")) $("#setKeepRecent").value = s.keepRecent || 12;
    if ($("#setCompressAt")) $("#setCompressAt").value = s.compressAt || 24;
    renderMemList();
    $("#testStatus").textContent = ""; $("#testStatus").className = "modal-status";
    $("#settingsModal").hidden = false;
  }
  function renderMemList() {
    var box = $("#memList"); if (!box) return;
    var list = state.memory || [];
    if (!list.length) { box.innerHTML = '<div class="mem-empty">还没有记忆。多聊几次，TA 会自动记住你的近况。</div>'; return; }
    box.innerHTML = list.map(function (m) {
      return '<div class="mem-item"><span>' + esc(m.text) + '</span><button class="linkbtn danger" data-del-mem="' + esc(m.id) + '">×</button></div>';
    }).join("");
  }
  function saveSettings() {
    var s = Object.assign({}, state.settings, {
      provider: $("#setProvider").value,
      baseUrl: $("#setBaseUrl").value.trim(),
      model: $("#setModel").value.trim(),
      apiKey: $("#setKey").value.trim(),
      persistKey: $("#setPersist").checked,
      memoryOn: $("#setMemoryOn") ? $("#setMemoryOn").checked : true,
      compressOn: $("#setCompressOn") ? $("#setCompressOn").checked : true,
      keepRecent: $("#setKeepRecent") ? Math.max(4, Math.min(40, parseInt($("#setKeepRecent").value, 10) || 12)) : 12,
      compressAt: $("#setCompressAt") ? Math.max(8, Math.min(80, parseInt($("#setCompressAt").value, 10) || 24)) : 24
    });
    if (s.apiKey && (!s.baseUrl || !s.model)) { toast("填了 Key 就要同时填 Base URL 和模型名", "err"); return; }
    if (s.baseUrl && !/^https?:\/\//i.test(s.baseUrl)) { toast("Base URL 要以 http:// 或 https:// 开头", "err"); return; }
    state.settings = s; save(); renderStatus();
    $("#settingsModal").hidden = true;
    toast(s.apiKey ? "已切到 AI 陪伴模式" : "已保存，当前为本地共情模式");
  }
  function testAI() {
    var s = {
      baseUrl: $("#setBaseUrl").value.trim(), model: $("#setModel").value.trim(), apiKey: $("#setKey").value.trim()
    };
    var st = $("#testStatus");
    if (!s.apiKey || !s.baseUrl || !s.model) { st.textContent = "三项都要填：Base URL、模型、Key。"; st.className = "modal-status err"; return; }
    st.textContent = "正在连接…"; st.className = "modal-status";
    $("#btnTestAI").disabled = true;
    Engine.testConnection(s).then(function () {
      st.textContent = "连接成功，保存后即可启用 AI 陪伴。"; st.className = "modal-status ok";
    }).catch(function (e) {
      st.textContent = "失败：" + (e && e.message ? e.message : "未知错误") + "（若为跨域错误，请换支持浏览器直连的服务商）";
      st.className = "modal-status err";
    }).finally(function () { $("#btnTestAI").disabled = false; });
  }

  var riskState = null; /* 危机安全流程：null / check / help */
  function handleRiskTurn(text) {
    var s2 = currentSession(); if (!s2) return;
    var t = String(text || "");
    var deny = /没有|不会|没想过|不想死|不至于|从没|从未|只是很累|就是累/.test(t);
    var yes = !deny && /是|有|嗯|对|想过|想死|不想活|撑不住|有过|有时候|会/.test(t);
    var reply = "", hints = [];
    if (riskState === "check") {
      if (yes) {
        riskState = "help";
        reply = "谢谢你愿意告诉我这些，这需要很大的勇气。你现在不是一个人——此刻你身边，有没有可以马上联系、能陪着你的人？如果愿意，我先把紧急求助的方式整理给你，请你现在就联系，好吗？";
        hints = [{ label: "帮我联系/求助", act: "crisis" }, { label: "我身边有人", act: "riskSafe" }];
        showCrisis();
      } else {
        riskState = null;
        reply = "谢谢你告诉我。就算现在没有那样的念头，你这样一直撑着也真的很不容易。如果哪天那种感觉又冒出来，请一定找人陪你，或拨打 12356。我会在这儿陪着你。";
      }
    } else {
      riskState = null;
      reply = "好。请你现在就做一件事：给身边一个信任的人打个电话，说「我现在很不好，需要你陪着我」；或者直接拨打 12356（24 小时）。如果此刻有立即的危险，请马上拨 120 或 110。你不是一个人，我会一直在这儿。";
      hints = [{ label: "我知道了", act: "focus" }];
      showCrisis();
    }
    s2.messages.push({ role: "assistant", text: reply, at: Date.now(), source: "local", expertName: "", hints: hints });
    s2.updatedAt = Date.now();
    var _wl2 = document.getElementById("weatherLayer"); if (_wl2) { _wl2.className = "weather-layer wx-idle"; _wl2.innerHTML = ""; } var _mi2 = document.getElementById("moodIndicator"); if (_mi2) _mi2.hidden = true;
    save(); renderChat(); renderEmotion();
  }
  function showCrisis() { $("#crisisModal").hidden = false; }

  /* ============================================================
     备份
     ============================================================ */
  function exportData() {
    var data = JSON.parse(JSON.stringify(state));
    data.settings.apiKey = "";
    data.exportedAt = new Date().toISOString();
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tingyu-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast("已导出（不含 API Key）");
  }
  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var p = JSON.parse(String(reader.result));
        if (!p || !Array.isArray(p.sessions)) throw new Error("格式不对");
        if (!confirm("导入会覆盖当前对话、自定义人物与设置，继续？")) return;
        var imported = defaultState();
        imported.sessions = p.sessions;
        imported.customExperts = Array.isArray(p.customExperts) ? p.customExperts : [];
        imported.currentExpertId = p.currentExpertId || "";
        imported.activeSessionId = p.activeSessionId || null;
        imported.view = VIEW_META[p.view] ? p.view : "chat";
        imported.voice = Object.assign(imported.voice, p.voice || {});
        imported.settings = Object.assign(imported.settings, state.settings);
        state = imported; save(); bootUI();
        toast("导入完成");
      } catch (e) { toast("导入失败：文件不是听屿备份", "err"); }
    };
    reader.readAsText(file);
  }

  /* ============================================================
     事件绑定
     ============================================================ */
  function bindEvents() {
    $$(".nav-item").forEach(function (b) {
      b.addEventListener("click", function () { switchView(b.dataset.view); });
    });

    $("#btnSend").addEventListener("click", sendMessage);
    $("#chatInput").addEventListener("input", autoGrow);
    $("#chatInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    $("#chatStarters").addEventListener("click", function (e) {
      var b = e.target.closest("[data-starter]");
      if (!b) return;
      $("#chatInput").value = b.dataset.starter;
      autoGrow(); $("#chatInput").focus();
    });
    $("#btnNewChat").addEventListener("click", function () { newSession(); switchView("chat"); toast("已开启新对话"); setTimeout(function(){ $("#chatInput").focus(); }, 150); setTimeout(function () { if (window.Mascot && window.Mascot.greet) window.Mascot.greet(); }, 320); });
    if ($("#noteMoodPick")) $("#noteMoodPick").innerHTML = MOODS.map(function (m) { return '<option value="' + m.key + '">' + m.emoji + " " + m.label + "</option>"; }).join("");
    if ($("#noteFilters")) $("#noteFilters").addEventListener("click", function (e) { var b = e.target.closest("[data-nfilter]"); if (!b) return; noteFilter = b.getAttribute("data-nfilter"); renderNotebook(); });
    if ($("#btnAddNote")) $("#btnAddNote").addEventListener("click", function () {
      var v = $("#noteInput").value;
      if (!v.trim()) { toast("先写一句吧", "err"); return; }
      var pick = $("#noteMoodPick") ? $("#noteMoodPick").value : "neutral";
      addNote(v, { source: "手写", moodKey: pick, mood: moodMeta(pick).label });
      $("#noteInput").value = "";
      renderNotebook();
      toast("已记进小话本");
    });
    if ($("#noteInput")) $("#noteInput").addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("#btnAddNote").click(); } });
    if ($("#btnExportNotes")) $("#btnExportNotes").addEventListener("click", exportNotes);
    if ($("#btnClearNotes")) $("#btnClearNotes").addEventListener("click", function () {
      if (!(state.notebook || []).length) return;
      if (!confirm("清空小话本？")) return;
      state.notebook = []; save(); renderNotebook(); toast("已清空");
    });
    if ($("#noteList")) $("#noteList").addEventListener("click", function (e) {
      var d = e.target.closest("[data-del-note]"); if (!d) return;
      state.notebook = (state.notebook || []).filter(function (n) { return n.id !== d.getAttribute("data-del-note"); });
      save(); renderNotebook(); toast("已删除");
    });

    $("#chatStream").addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      if (b.dataset.act === "know") {
        var kd = document.querySelector('.knowledge-detail[data-know="' + b.dataset.idx + '"]');
        if (kd) kd.hidden = !kd.hidden;
        return;
      }
      var s = currentSession(); if (!s) return;
      var m = s.messages[+b.dataset.idx]; if (!m) return;
      if (b.dataset.act === "speak") {
        var ok = TTS.speak(m.text, voiceOpts());
        if (!ok) toast("当前浏览器不支持语音合成", "err");
      } else if (b.dataset.act === "copy") {
        copyText(m.text);
      } else if (b.dataset.act === "note") {
        var nmood = m.analysis ? Engine.emotionTag(m.analysis) : "";
        var nsrc = m.role === "assistant" ? (m.expertName ? m.expertName + " 视角" : "助手") : "我";
        if (addNote(m.text, { source: nsrc, mood: nmood })) toast("已收藏到小话本");
      }
    });

    $("#btnMic").addEventListener("click", startMic);
    $("#refStyle").addEventListener("change", function () {
      state.chatRef.styleId = this.value; save();
    });
    $("#refTone").addEventListener("change", function () {
      state.chatRef.tone = this.value; save();
    });
    $("#refSetpiece").addEventListener("change", function () {
      state.chatRef.setpieceId = this.value; save();
    });
    $("#btnPickExpert").addEventListener("click", function () { switchView("experts"); });
    var openDrawer = function () { var d = $("#chatSide"); if (d) d.classList.add("open"); var m = $("#drawerMask"); if (m) m.hidden = false; };
    var closeDrawer = function () { var d = $("#chatSide"); if (d) d.classList.remove("open"); var m = $("#drawerMask"); if (m) m.hidden = true; };
    if ($("#btnOpenDrawer")) $("#btnOpenDrawer").addEventListener("click", openDrawer);
    if ($("#btnCloseDrawer")) $("#btnCloseDrawer").addEventListener("click", closeDrawer);
    if ($("#drawerMask")) $("#drawerMask").addEventListener("click", closeDrawer);
    if ($("#emoBadge")) $("#emoBadge").addEventListener("click", openDrawer);
    $("#btnChangeExpert").addEventListener("click", function () { switchView("experts"); });
    $("#btnGoExperts").addEventListener("click", function () { switchView("experts"); });

    $("#expertSearch").addEventListener("input", renderExperts);
    $("#categoryTabs").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cat]");
      if (!b || b.dataset.cat === currentCategory) return;
      currentCategory = b.dataset.cat;
      currentSchool = "全部";
      renderExperts();
    });
    $("#schoolFilters").addEventListener("click", function (e) {
      var b = e.target.closest("[data-school]");
      if (!b) return;
      currentSchool = b.dataset.school;
      renderExperts();
    });
    $("#expertGrid").addEventListener("click", function (e) {
      var use = e.target.closest("[data-use]");
      if (use) { useExpert(use.dataset.use); return; }
      var del = e.target.closest("[data-del]");
      if (del) {
        if (!confirm("删除这张自定义人物卡？")) return;
        state.customExperts = state.customExperts.filter(function (x) { return x.id !== del.dataset.del; });
        if (state.currentExpertId === del.dataset.del) state.currentExpertId = "";
        save(); renderExperts(); toast("已删除");
      }
    });

    $("#dCorpus").addEventListener("input", updateCorpusChip);
    $("#btnDistill").addEventListener("click", runDistill);
    $("#distillResultCard").addEventListener("click", function (e) {
      var use = e.target.closest("[data-use]");
      if (use) useExpert(use.dataset.use);
    });

    $("#btnNewSession").addEventListener("click", function () { newSession(); switchView("chat"); });
    $("#sessionList").addEventListener("click", function (e) {
      var it = e.target.closest("[data-sid]");
      if (it) openSession(it.dataset.sid);
    });
    $("#sessionDetail").addEventListener("click", function (e) {
      var del = e.target.closest("[data-del-session]");
      if (del) { deleteSession(del.dataset.delSession || del.getAttribute("data-del-session")); return; }
      var mk = e.target.closest("[data-make-page]");
      if (mk) { var ss = (state.sessions || []).filter(function (x) { return x.id === mk.getAttribute("data-make-page"); })[0]; if (ss) buildNotebookPage(ss); }
    });

    $("#btnVoice").addEventListener("click", openVoice);
    $("#voiceRate").addEventListener("input", function () { $("#voiceRateVal").textContent = num(this.value).toFixed(2).replace(/0$/, "") + "×"; });
    $("#voicePitch").addEventListener("input", function () { $("#voicePitchVal").textContent = num(this.value).toFixed(2); });
    $("#btnVoiceTest").addEventListener("click", testVoice);
    $("#btnStopVoice").addEventListener("click", function () { TTS.stop(); });
    $("#btnSaveVoice").addEventListener("click", saveVoice);
    $$("[data-vclose]").forEach(function (el) { el.addEventListener("click", function () { TTS.stop(); $("#voiceModal").hidden = true; }); });

    $("#btnSettings").addEventListener("click", openSettings);
    $("#btnSaveSettings").addEventListener("click", saveSettings);
    if ($("#btnClearMemory")) $("#btnClearMemory").addEventListener("click", function () {
      if (!(state.memory || []).length) return;
      if (!confirm("清空所有记忆？")) return;
      state.memory = []; save(); renderMemList(); toast("记忆已清空");
    });
    if ($("#memList")) $("#memList").addEventListener("click", function (e) {
      var d = e.target.closest("[data-del-mem]"); if (!d) return;
      state.memory = (state.memory || []).filter(function (m) { return m.id !== d.getAttribute("data-del-mem"); });
      save(); renderMemList();
    });
    $("#btnTestAI").addEventListener("click", testAI);
    $("#setProvider").addEventListener("change", function () {
      var p = PROVIDERS[this.value];
      if (p) { $("#setBaseUrl").value = p.baseUrl; $("#setModel").value = p.model; }
    });
    $$("[data-close]").forEach(function (el) { el.addEventListener("click", function () { $("#settingsModal").hidden = true; }); });

    $$("[data-cclose]").forEach(function (el) { el.addEventListener("click", function () { $("#crisisModal").hidden = true; }); });
    $("#btnCrisisContinue").addEventListener("click", function () { $("#crisisModal").hidden = true; $("#chatInput").focus(); });

    $("#btnExport").addEventListener("click", exportData);
    var _mi = document.getElementById("moodIndicator");
    if (_mi && !_mi._shareBound) { _mi._shareBound = 1; _mi.style.cursor = "pointer"; _mi.title = "点我保存这张心情明信片"; _mi.addEventListener("click", shareMoodCard); }
    $("#btnImport").addEventListener("click", function () { $("#fileImport").click(); });
    var _clr = $("#btnClearAll"); if (_clr) _clr.addEventListener("click", function () { if (!confirm("将清空本机所有对话、设置与知识，且不可恢复。确定吗？")) return; try { localStorage.clear(); } catch (e) {} location.reload(); });
    $("#fileImport").addEventListener("change", function () { if (this.files && this.files[0]) { importData(this.files[0]); this.value = ""; } });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!$("#settingsModal").hidden) $("#settingsModal").hidden = true;
        if (!$("#voiceModal").hidden) { TTS.stop(); $("#voiceModal").hidden = true; }
        if (!$("#crisisModal").hidden) $("#crisisModal").hidden = true;
      }
    });

    if (window.speechSynthesis) {
      try { window.speechSynthesis.onvoiceschanged = function () { if (!$("#voiceModal").hidden) populateVoices(); }; } catch (e) {}
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("已复制"); }).catch(function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
      toast("已复制");
    } catch (e) { toast("复制失败", "err"); }
  }

  /* 语音输入（可选增强，Chrome/Edge） */
  var recog = null, recording = false;
  function startMic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast("当前浏览器不支持语音输入，可换 Chrome / Edge", "err"); return; }
    if (recording) { try { recog.stop(); } catch (e) {} return; }
    try {
      recog = new SR();
      recog.lang = "zh-CN"; recog.interimResults = true; recog.continuous = false;
      recording = true; $("#btnMic").classList.add("recording");
      var base = $("#chatInput").value;
      recog.onresult = function (ev) {
        var txt = "";
        for (var i = ev.resultIndex; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
        $("#chatInput").value = base + txt; autoGrow();
      };
      recog.onerror = function () { toast("语音识别出错，可重试或直接打字", "err"); };
      recog.onend = function () { recording = false; $("#btnMic").classList.remove("recording"); };
      recog.start();
    } catch (e) { recording = false; $("#btnMic").classList.remove("recording"); toast("语音输入启动失败", "err"); }
  }

  /* ============================================================
     启动
     ============================================================ */
  function bootUI() {
    renderStatus();
    renderCategoryTabs();
    renderSchoolFilters();
    renderChat();
    renderEmotion();
    renderSideExpert();
    renderRefOptions();
    renderDistillHint();
    switchView(state.view || "chat");
  }

  function seedDemoChat() {
    if (state.sessions.length) { switchView("chat"); return; }
    var expert = SEED.filter(function (e) { return e.id === "rogers"; })[0];
    state.currentExpertId = expert ? expert.id : "";
    var s = newSession();
    s.title = "最近总觉得很累，又不敢停下来";
    var u1 = "最近总是很累，明明什么都没做也提不起劲。晚上还会想很多，觉得自己好像哪里都不对。";
    var a1 = Engine.analyzeEmotion(u1);
    s.messages.push({ role: "user", text: u1, at: Date.now() - 60000, analysis: a1 });
    var local = Engine.buildLocalReply(u1, a1, expert);
    s.messages.push({ role: "assistant", text: local.text, at: Date.now() - 55000, source: "local", expertName: expert ? expert.name : "", question: local.question, questionFrom: local.questionFrom });
    var u2 = "嗯…可能是怕一停下来，就发现其实我并没有那么重要吧。";
    var a2 = Engine.analyzeEmotion(u2);
    s.messages.push({ role: "user", text: u2, at: Date.now() - 30000, analysis: a2 });
    s.messages.push({ role: "assistant", text: "能说出这句话，其实需要很大的勇气。\n「怕自己没那么重要」——这份担心，是从什么时候开始跟着你的？", at: Date.now() - 25000, source: "local", expertName: expert ? expert.name : "" });
    s.updatedAt = Date.now();
    save();
    switchView("chat");
  }

  function runDemo(mode) {
    if (mode === "chat" || mode === "chat-demo") { seedDemoChat(); return; }
    if (mode === "experts") { switchView("experts"); return; }
    if (mode === "distill") { switchView("distill"); return; }
    if (mode === "history") { seedDemoChat(); switchView("history"); return; }
    if (mode === "forge") { switchView("forge"); return; }
    if (mode === "notebook") { if (!(state.notebook || []).length) addNote("今天很累，但我还是好好吃了一顿饭。", { source: "我", mood: "疲惫 · 微弱" }); switchView("notebook"); return; }
    if (mode === "settings") { switchView("chat"); openSettings(); return; }
    if (mode === "feed") { switchView("feed"); return; }
    seedDemoChat();
  }

  function init() {
    state = loadState();
    if (typeof window !== "undefined") window.__sessionId = state.activeSessionId || "";
    var cat = null;
    try { cat = new URLSearchParams(location.search).get("cat"); } catch (e) {}
    if (cat === "philosophy" || cat === "psychology") currentCategory = cat;
    bindEvents();
    bootUI();
    var demo = null;
    try { demo = new URLSearchParams(location.search).get("demo"); } catch (e) {}
    if (demo) { runDemo(demo); return; }
    if (!state.sessions.length) {
      setTimeout(function () { toast("第一次来？点下面的示例说说，或直接开始聊。"); }, 700);
    }
  }

  /* ===== 对话即入口：功能调度 + 情境提示 ===== */
  function apiBase() { return window.__API_BASE || ""; }
  function backendMode() { try { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || !!window.__API_BASE || new URLSearchParams(location.search).get("dev") === "1"; } catch (e) { return false; } }
  function prevUserText(s2) { if (!s2 || !s2.messages) return ""; var c = 0; for (var i = s2.messages.length - 1; i >= 0; i--) { if (s2.messages[i].role === "user") { c++; if (c === 2) return s2.messages[i].text || ""; } } return ""; }
  function updateAiNudge() {
    var n = document.getElementById("aiNudge");
    if (!n) return;
    try { n.hidden = aiReady() || backendMode(); } catch (e) { n.hidden = false; }
    if (!n._bound) {
      n._bound = 1;
      var b = document.getElementById("aiNudgeBtn");
      if (b) b.addEventListener("click", function () { if (typeof openSettings === "function") openSettings(); });
    }
  }
  function autoHints(a) {
    var emo = (a && a.emotion) || "neutral";
    if (/sadness|anxiety|anger|fear|shame|loneliness|fatigue/.test(emo)) {
      return [{ label: "换个更理性的视角", act: "tone", arg: "calm" }, { label: "总结这段", act: "summarize" }, { label: "收藏这句", act: "note" }];
    }
    if (/joy|hope/.test(emo)) {
      return [{ label: "记住这份心情", act: "note" }, { label: "总结这段", act: "summarize" }];
    }
    return [{ label: "换个专家陪我聊", act: "view", arg: "experts" }, { label: "总结这段", act: "summarize" }];
  }
  var EMO_SCHOOL_BONUS = { anxiety: ["认知行为·行为", "人本·存在"], sadness: ["人本·存在", "精神分析·心理动力"], anger: ["认知行为·行为", "家庭·系统"], fear: ["认知行为·行为", "精神分析·心理动力"], shame: ["人本·存在", "精神分析·心理动力"], loneliness: ["人本·存在", "发展·依恋·神经"], fatigue: ["人本·存在", "积极·社会·沟通"], joy: ["积极·社会·沟通"], hope: ["人本·存在", "积极·社会·沟通"] };
  function recommendExpert(analysis, text) {
    var list = allExperts(), best = null, bestScore = 0, t = String(text || "");
    var themes = (analysis && analysis.themes) || [];
    var bonus = EMO_SCHOOL_BONUS[(analysis && analysis.emotion) || ""] || [];
    list.forEach(function (e) {
      var hay = [e.name, e.school, e.oneLine, e.stance, (e.tags || []).join(" "), (e.bestFor || []).join(" ")].join(" ").toLowerCase();
      var sc = 0;
      (e.bestFor || []).concat(e.tags || []).forEach(function (k) { if (k && k.length >= 2 && t.indexOf(k) >= 0) sc += 3; });
      themes.forEach(function (th) { if (th && hay.indexOf(th) >= 0) sc += 2; });
      if (bonus.indexOf(e.school) >= 0) sc += 2;
      if (sc > bestScore) { bestScore = sc; best = e; }
    });
    return { expert: best, score: bestScore };
  }
  function buildReplyHints(reply, analysis, text) {
    if (reply.hints && reply.hints.length) return reply.hints;
    var hs = autoHints(analysis).slice();
    var rec = recommendExpert(analysis, text);
    if (rec.expert && rec.score >= 3) {
      var nm = rec.expert.name || "";
      hs.unshift({ label: "换成「" + (nm.length > 6 ? nm.slice(0, 6) : nm) + "」的视角", act: "expert", arg: rec.expert.id });
    } else {
      hs.push({ label: "帮我找更贴合的角度", act: "findExpert" });
    }
    return hs;
  }
  function findOnline() {
    var s2 = currentSession(), q = "";
    if (s2 && s2.messages) for (var i = s2.messages.length - 1; i >= 0; i--) { if (s2.messages[i].role === "user") { q = s2.messages[i].text || ""; break; } }
    q = q.slice(0, 40);
    var isBackend = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || !!window.__API_BASE || new URLSearchParams(location.search).get("dev") === "1";
    if (!isBackend) { toast("联网寻找需本地后端：node emotion/server.js"); switchView("experts"); return; }
    var base = (window.__API_BASE || "");
    toast("去网上帮你找找更贴合的思路…");
    fetch(base + "/api/find?q=" + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && j.results && j.results.length) {
        var lines = j.results.map(function (x) { return "· " + x.title + "\n  " + x.url; }).join("\n");
        pushAssistantText("我在网上找到一些可能相关的思路，看看有没有用：\n" + lines + "\n（想让我用上的话，把链接贴进「素材库」，我学完就能自然用。）");
      } else { toast("没找到合适的，先看看专家库吧"); switchView("experts"); }
    }).catch(function () { toast("联网失败，先看看专家库"); switchView("experts"); });
  }
  function lastAssistantText() {
    var s2 = currentSession();
    if (!s2) return "";
    for (var i = s2.messages.length - 1; i >= 0; i--) if (s2.messages[i].role === "assistant" && s2.messages[i].text) return s2.messages[i].text;
    return "";
  }
  function pushAssistantText(text, hints) {
    var s2 = getOrCreateSession();
    s2.messages.push({ role: "assistant", text: text, at: Date.now(), source: "local", expertName: "", hints: hints || [] });
    s2.updatedAt = Date.now();
    var _wl2 = document.getElementById("weatherLayer"); if (_wl2) { _wl2.className = "weather-layer wx-idle"; _wl2.innerHTML = ""; } var _mi2 = document.getElementById("moodIndicator"); if (_mi2) _mi2.hidden = true;
    save(); renderChat(); renderEmotion();
  }
  function toneLabel(k) { var t = TONES.filter(function (x) { return x.key === k; })[0]; return t ? t.label : k; }
  function setTone(k) { state.chatRef.tone = k; save(); toast("好，我换个「" + toneLabel(k) + "」的方式陪你"); }
  function runSummarize() {
    var s2 = currentSession();
    if (!s2 || !s2.messages.length) { pushAssistantText("我们还没怎么聊呢，说点什么我就能帮你回顾。"); return; }
    var sum = Engine.summarizeConversation(s2.messages);
    if (!sum.turns) { pushAssistantText("我们才刚开始，多说说，我就能帮你回顾。"); return; }
    var txt = "我们一起聊了 " + sum.turns + " 轮，情绪多是「" + sum.dominantEmotion + "」，整体" + sum.trend + "。";
    txt += sum.trend === "走低" ? "别急，我陪着你慢慢来。" : (sum.trend === "回暖" ? "能感觉到你在变好，真好。" : "我在，慢慢说。");
    pushAssistantText(txt, [{ label: "收藏这段", act: "note" }, { label: "继续聊", act: "focus" }]);
  }
  function tryCommand(text, session, expert) {
    var t = String(text || "");
    if (/(怎么用|能做什么|你能干|会做什么|帮助|有什么功能|怎么使用)/.test(t)) {
      return { text: "我一直都在，直接跟我说就行：\n·「换个更理性的视角」换陪伴方式\n·「换个专家」「用XX的视角」换陪你的人\n·「总结一下」回顾我们聊的\n·「收藏这句」收进小话本\n·「帮我提炼一个说话方式」去人物速写\n·「我想让你学这个」投喂素材\n想从哪开始都行。", hints: [{ label: "总结这段", act: "summarize" }, { label: "换个视角", act: "tone", arg: "calm" }] };
    }
    if (/(总结|回顾|复盘|聊了啥|聊了什么|概括一下|梳理一下)/.test(t)) {
      var sum = Engine.summarizeConversation((session && session.messages) || []);
      if (!sum || !sum.turns) return { text: "我们还没聊几句呢，多说说，我才能帮你回顾。" };
      var x = "我们一起聊了 " + sum.turns + " 轮，情绪多是「" + sum.dominantEmotion + "」，整体" + sum.trend + "。";
      x += sum.trend === "走低" ? "别急，我陪着你慢慢来。" : (sum.trend === "回暖" ? "能感觉到你在变好，真好。" : "我在，慢慢说。");
      return { text: x, hints: [{ label: "收藏这段", act: "note" }, { label: "换个视角", act: "tone", arg: "calm" }] };
    }
    var toneMap = [[/(理性|冷静|清晰|客观)/, "calm"], [/(温柔|暖心|柔和)/, "warm"], [/(诗意|文艺|留白)/, "poetic"], [/(幽默|轻松|搞笑)/, "humor"], [/(哲理|哲思|深刻)/, "philo"], [/(行动|建议|方法|步骤|办法)/, "action"], [/(直接|坦诚|直白)/, "direct"]];
    if (/(换.*(方式|语气|风格|调|说|聊)|温柔点|理性点|直接点|换个说法)/.test(t)) {
      for (var i = 0; i < toneMap.length; i++) if (toneMap[i][0].test(t)) { setTone(toneMap[i][1]); return { text: "好，我换成「" + toneLabel(toneMap[i][1]) + "」的方式陪你。" }; }
      return { text: "想让我怎么陪你？可以更理性、更温柔、更直接、更诗意，或更行动一点。", hints: [{ label: "更理性", act: "tone", arg: "calm" }, { label: "更温柔", act: "tone", arg: "warm" }, { label: "更直接", act: "tone", arg: "direct" }] };
    }
    if (/(换.*专家|换个人陪|换个人聊|用(.+?)的视角|切换到?(.+?)视角)/.test(t)) {
      var m = t.match(/用(.+?)的视角|切换到?(.+?)视角/);
      if (m) { var nm = (m[1] || m[2] || "").trim(); var e = allExperts().filter(function (xx) { return nm && xx.name && xx.name.indexOf(nm) >= 0; })[0]; if (e) { useExpert(e.id); return { text: "好，我换成「" + e.name + "」的视角来陪你。" }; } }
      return { text: "我可以换不同的人陪你。去专家库挑一个，或告诉我想以谁的视角聊。", hints: [{ label: "打开专家库", act: "view", arg: "experts" }] };
    }
    if (/(提炼|速写|人物卡|学.*(说话|语气|表达|风格)|模仿.*说话)/.test(t)) {
      return { text: "想提炼一个人的说话方式呀，我带你到「人物速写」，那里的提炼器几秒就能出一张人物卡。", hints: [{ label: "去人物速写", act: "view", arg: "distill" }] };
    }
    if (/(投喂|喂给|学这篇|学这个|学一下|补充知识|让你学|学习素材)/.test(t)) {
      return { text: "想让我学新东西，我带你去「素材库」——贴文章或视频链接就能自动抓取蒸馏，学完我就能自然用上。", hints: [{ label: "去素材库", act: "view", arg: "feed" }] };
    }
    if (/(收藏|记到.*话本|收进话本|记住这句|保存这句|存下来)/.test(t)) {
      var lt = lastAssistantText();
      var okn = lt ? addNote(lt, { source: "对话收藏", kind: "note" }) : false;
      return { text: okn ? "好，我刚说的那句已经收进小话本了。" : "还没什么可收藏的，我们再多聊聊。" };
    }
    return null;
  }
  function hintAction(act, arg) {
    if (act === "view") switchView(arg);
    else if (act === "expert") { useExpert(arg); toast("已切换到该视角陪你"); }
    else if (act === "findExpert") { findOnline(); }
    else if (act === "riskYes") { handleRiskTurn("是"); }
    else if (act === "riskNo") { handleRiskTurn("没有"); }
    else if (act === "riskSafe") { handleRiskTurn("我身边有人"); }
    else if (act === "crisis") { showCrisis(); }
    else if (act === "tone") setTone(arg);
    else if (act === "summarize") runSummarize();
    else if (act === "note") { var tx = lastAssistantText(); if (tx) { addNote(tx, { source: "对话收藏", kind: "note" }); toast("已收进小话本"); } }
    else if (act === "focus") { var inp = document.getElementById("chatInput"); if (inp) inp.focus(); }
  }
  document.addEventListener("click", function (e) {
    var chip = e.target && e.target.closest ? e.target.closest(".hint-chip") : null;
    if (!chip) return;
    hintAction(chip.getAttribute("data-act"), chip.getAttribute("data-arg"));
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
