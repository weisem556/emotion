/* ============================================================
   DialogueForge · 应用层（state / 渲染 / 事件 / localStorage）
   ============================================================ */

(function () {
  "use strict";

  var Engine = window.DialogueForgeEngine;
  var SEED = window.DialogueForgeSeed || { setpieces: [], materials: [] };
  var STORE_KEY = "dialogueforge.v1";

  var VIEW_META = {
    corpus: { title: "对话素材库", sub: "录入视频字幕、文学或影视里的对话，蒸馏出语言指纹与情绪基调，供生成时参照。" },
    forge: { title: "情感对话工坊", sub: "选一个「局子」（情境），挑一种语言风格，生成有情绪温度的日常对话；每段都标注借鉴出处，可展开核对原文。" },
    setpieces: { title: "局子库", sub: "「局子」是让情感升华的情境容器：一个场景、几个桥段、一条情绪弧线。内置 10 个，也可自己加。" },
    skill: { title: "内化 Skill", sub: "把学到的语言指纹、局子与溯源规则打包成 SKILL.md，装进项目就能被模型自动加载。" },
    connect: { title: "接入与导出", sub: "可选接入任意 OpenAI 兼容大模型让生成更自然；不配置时用本地规则，同样可用。数据只存本机。" }
  };
  var PROVIDERS = {
    deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    moonshot: { baseUrl: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
    qwen: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
    openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    custom: null
  };
  var TYPE_LABEL = { video: "视频/影视", literature: "文学作品", sample: "原创示例", other: "其他" };

  var state = null;
  var currentOutput = null;
  var forgeBusy = false;
  var pendingVideo = null;
  var videoBusy = false;
  var lastSkillMd = "";

  /* ---------------- utils ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function uid(p) { return (p || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function splitTags(s) {
    return String(s || "").split(/[,，、\s]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function toast(msg, kind) {
    var el = $("#toast");
    el.textContent = msg;
    el.className = "toast show" + (kind === "err" ? " err" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = "toast"; }, 3600);
  }
  function download(filename, text, type) {
    var blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function copyText(text, ok) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(ok || "已复制"); }, function () { fbCopy(text, ok); });
    } else fbCopy(text, ok);
  }
  function fbCopy(text, ok) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(ok || "已复制"); } catch (e) { toast("复制失败，请手动选择", "err"); }
    document.body.removeChild(ta);
  }

  /* ---------------- state ---------------- */
  function defaultState() {
    return {
      materials: [], customSetpieces: [], outputs: [], view: "forge",
      settings: { provider: "deepseek", baseUrl: PROVIDERS.deepseek.baseUrl, model: PROVIDERS.deepseek.model, apiKey: "", persistKey: true }
    };
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      var p = JSON.parse(raw), s = defaultState();
      if (p && typeof p === "object") {
        s.materials = Array.isArray(p.materials) ? p.materials : [];
        s.customSetpieces = Array.isArray(p.customSetpieces) ? p.customSetpieces : [];
        s.outputs = Array.isArray(p.outputs) ? p.outputs.slice(0, 10) : [];
        s.view = VIEW_META[p.view] ? p.view : "corpus";
        if (p.settings && typeof p.settings === "object") s.settings = Object.assign(s.settings, p.settings);
      }
      return s;
    } catch (e) { return defaultState(); }
  }
  function save() {
    try {
      var data = JSON.parse(JSON.stringify(state));
      if (!data.settings.persistKey) data.settings.apiKey = "";
      data.outputs = data.outputs.slice(0, 10);
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { toast("本地存储不可用，刷新后数据会丢", "err"); }
  }
  function aiReady() { var s = state.settings; return !!(s.apiKey && s.baseUrl && s.model); }

  function allSetpieces() { return SEED.setpieces.concat(state.customSetpieces); }
  function getSetpiece(id) {
    var list = allSetpieces();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ---------------- view ---------------- */
  function switchView(name, opts) {
    if (!VIEW_META[name]) name = "corpus";
    state.view = name;
    if (!opts || !opts.silent) save();
    $$(".nav-item").forEach(function (b) { b.classList.toggle("active", b.dataset.view === name); });
    $$(".view").forEach(function (v) { v.hidden = v.id !== "view-" + name; });
    $("#viewTitle").textContent = VIEW_META[name].title;
    $("#viewSub").textContent = VIEW_META[name].sub;
    if (name === "corpus") renderMaterials();
    if (name === "forge") { renderStyleOptions(); renderSetpieceOptions(); renderSetpieceInfo(); }
    if (name === "setpieces") renderSetpieces();
    if (name === "skill") renderSkill();
    if (name === "connect") renderConnect();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderStatus() {
    var on = aiReady();
    var pill = $("#aiStatus");
    pill.classList.toggle("on", on);
    pill.innerHTML = "<i></i>" + (on ? "AI 已接入" : "规则模式");
    $("#railHint").textContent = on ? "AI 模式 · 失败自动回退规则" : "本地规则模式 · 无需 Key";
    $("#forgeMode").textContent = on ? "AI 模式" : "规则模式";
    $("#forgeHint").textContent = on
      ? "AI 模式：用你配置的模型生成；每段出处会逐句核对是否真在素材原文里。"
      : "未配置模型时用本地规则生成：按「局子模板 + 语言指纹」拼接，每段附可核对出处。配置模型后更自然。";
    var cfg = $("#cfgState"); if (cfg) cfg.textContent = on ? "已配置" : "未配置";
  }

  /* ---------------- corpus ---------------- */
  function updateMatChip() {
    var n = $("#matRaw").value.replace(/\s/g, "").length;
    $("#matChip").textContent = n + " 字";
  }
  function renderParsePreview(raw) {
    var box = $("#matParsePreview");
    var parsed = Engine.parseDialogue(raw);
    if (!parsed.turns.length) { box.textContent = "还没有可解析的内容。一行一句，形如「角色：台词」。"; return; }
    var mood = Engine.analyzeMood(parsed.turns);
    var speakers = parsed.speakers.length ? parsed.speakers.join("、") : "（无明确角色，按旁白处理）";
    box.innerHTML = "解析到 <b>" + parsed.turns.length + "</b> 行、<b>" + parsed.speakers.length + "</b> 位角色（" +
      esc(speakers) + "），情绪基调偏 <b>" + esc(mood.label) + "</b>（强度 " + mood.score +
      (mood.words.length ? "，命中：" + esc(mood.words.slice(0, 6).join("、")) : "") + "）。";
  }
  function readMaterialForm() {
    return {
      title: $("#matTitle").value.trim(),
      author: $("#matAuthor").value.trim(),
      mediaType: $("#matType").value,
      sceneTags: splitTags($("#matTags").value),
      raw: $("#matRaw").value.trim()
    };
  }
  function clearMaterialForm() {
    $("#matTitle").value = ""; $("#matAuthor").value = ""; $("#matTags").value = ""; $("#matRaw").value = "";
    $("#matParsePreview").textContent = "粘贴后点「解析预览」，这里会显示解析到的角色、轮数与情绪基调。";
    updateMatChip();
  }
  function saveMaterial() {
    var m = readMaterialForm();
    if (!m.title) { toast("给这段素材起个作品/出处名", "err"); $("#matTitle").focus(); return; }
    if (m.raw.replace(/\s/g, "").length < 10) { toast("对话太短，至少 10 字", "err"); $("#matRaw").focus(); return; }
    var parsed = Engine.parseDialogue(m.raw);
    if (!parsed.turns.length) { toast("没解析出对话，检查格式", "err"); return; }
    var id = uid("mat");
    var mat = { id: id, title: m.title, author: m.author, mediaType: m.mediaType, sceneTags: m.sceneTags, raw: m.raw, publicDomain: false };
    mat.style = Engine.distillStyle(mat);
    state.materials.unshift(mat);
    save();
    renderMaterials(); renderStyleOptions();
    clearMaterialForm();
    toast("已存入素材库并完成风格蒸馏");
  }
  function loadSamples() {
    var added = 0;
    SEED.materials.forEach(function (src) {
      if (state.materials.some(function (m) { return m.id === src.id; })) return;
      var mat = JSON.parse(JSON.stringify(src));
      mat.style = Engine.distillStyle(mat);
      state.materials.push(mat); added++;
    });
    save(); renderMaterials(); renderStyleOptions();
    toast(added ? "已载入 " + added + " 条内置示例" : "示例已在素材库里了");
  }
  function loadBookLibrary() {
    var lib = window.DialogueForgeLibrary || [];
    if (!lib.length) { toast("名著库没有加载成功，请检查 library/ 目录", "err"); return; }
    var added = 0;
    lib.forEach(function (b) {
      var mid = "lib_" + b.id;
      if (state.materials.some(function (m) { return m.id === mid; })) return;
      var raw = [
        "【对话特征】" + (b.traits || []).join("；"),
        "【常见手法】" + (b.devices || []).join("；"),
        b.quote ? "【原文摘录·" + b.quote.speaker + "】" + b.quote.text : "",
        "【可迁移】" + (b.learn || "")
      ].filter(Boolean).join("\n");

      var mat = {
        id: mid,
        title: "《" + b.title + "》",
        author: b.author + (b.country ? "（" + b.country + " · " + b.era + "）" : ""),
        mediaType: "literature",
        sceneTags: (b.tags || []).slice(),
        raw: raw,
        publicDomain: !!b.pd,
        builtin: true,
        note: b.learn || ""
      };
      mat.style = {
        fromMaterialId: mid,
        title: mat.title,
        mood: (b.tags && b.tags[0]) || "中性",
        summary: "对话特征：" + (b.traits || []).join("；") + "。常见手法：" + (b.devices || []).join("；") + "。",
        fingerprint: {
          avgSentenceLen: 0,
          shortRatio: 0,
          questionRatio: 0,
          pauseRatio: 0,
          addressForm: "你",
          catchphrases: (b.tags || []).slice(0, 4),
          punctuationStyle: "见原文"
        }
      };
      state.materials.push(mat);
      added++;
    });
    save();
    renderMaterials();
    renderStyleOptions();
    toast(added ? "已载入 " + added + " 部名著（共 " + lib.length + " 部）" : "名著库已全部载入");
  }

  function renderMaterials() {
    $("#matCount").textContent = state.materials.length + " 条";
    var list = $("#matList");
    if (!state.materials.length) {
      list.innerHTML = "";
      $("#matEmpty").hidden = false;
      return;
    }
    $("#matEmpty").hidden = true;
    list.innerHTML = state.materials.map(function (m) {
      var st = m.style || {};
      var tags = (m.sceneTags || []).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("");
      return '<div class="mat-item" data-id="' + esc(m.id) + '">' +
        '<div class="mat-top"><strong>' + esc(m.title) + '</strong><button class="linkbtn danger" data-del="' + esc(m.id) + '">删除</button></div>' +
        '<div class="mat-meta">' + (m.author ? esc(m.author) + " · " : "") + (TYPE_LABEL[m.mediaType] || "其他") + (m.publicDomain ? " · 公版" : "") + "</div>" +
        '<p class="mat-style">' + (st.summary ? esc(st.summary) : "—") + "</p>" +
        '<div class="mat-tags">' + tags + "</div>" +
        '<button class="linkbtn" data-use="' + esc(m.id) + '">用这种风格去工坊 →</button>' +
        "</div>";
    }).join("");
  }
  function deleteMaterial(id) {
    state.materials = state.materials.filter(function (m) { return m.id !== id; });
    save(); renderMaterials(); renderStyleOptions();
    toast("已删除素材");
  }
  function useMaterial(id) {
    switchView("forge");
    renderStyleOptions();
    $("#fgStyle").value = id;
  }

  /* ---------------- forge ---------------- */
  function renderStyleOptions() {
    var sel = $("#fgStyle");
    var cur = sel.value;
    var opts = ['<option value="">自由发挥（不参照特定风格）</option>'];
    state.materials.slice(0, 40).forEach(function (m) {
      opts.push('<option value="' + esc(m.id) + '">' + esc(m.title) + (m.style ? " · " + esc(m.style.mood) : "") + "</option>");
    });
    if (state.materials.length > 40) {
      opts.push('<option value="" disabled>…… 其余 ' + (state.materials.length - 40) + ' 条，请在素材库点「用这种风格去工坊」</option>');
    }
    sel.innerHTML = opts.join("");
    if (cur && state.materials.some(function (m) { return m.id === cur; })) sel.value = cur;
  }
  function renderSetpieceOptions() {
    var sel = $("#fgSetpiece");
    var cur = sel.value;
    sel.innerHTML = allSetpieces().map(function (sp) {
      return '<option value="' + esc(sp.id) + '">' + esc(sp.name) + " · " + esc(sp.category || "") + "</option>";
    }).join("");
    if (cur && getSetpiece(cur)) sel.value = cur;
  }
  function renderSetpieceInfo() {
    var sp = getSetpiece($("#fgSetpiece").value);
    var box = $("#fgSetpieceInfo");
    if (!sp) { box.innerHTML = ""; return; }
    var arc = (sp.arc || []).map(function (a) { return '<span class="arc-node sm">' + esc(a.label) + "</span>"; }).join("<i>→</i>");
    box.innerHTML = "<p>" + esc(sp.summary || "") + "</p>" +
      '<div class="arc-chain sm" style="margin-bottom:8px">' + arc + "</div>" +
      (sp.beats && sp.beats.length ? '<p class="si-beats">关键桥段：' + esc(sp.beats.join("；")) + "</p>" : "");
  }
  function readForgeInput() {
    var sp = getSetpiece($("#fgSetpiece").value);
    var styleId = $("#fgStyle").value;
    var smat = state.materials.filter(function (m) { return m.id === styleId; })[0];
    return {
      setpiece: sp,
      style: smat ? smat.style : null,
      characters: [{ name: $("#fgCharA").value.trim() || "她" }, { name: $("#fgCharB").value.trim() || "他" }],
      relationship: $("#fgRelation").value.trim(),
      goal: $("#fgGoal").value.trim(),
      materials: state.materials
    };
  }
  function setForgeLoading(on) {
    forgeBusy = on;
    var btn = $("#btnForge");
    btn.disabled = on;
    btn.classList.toggle("loading", on);
    btn.querySelector(".btn-label").textContent = on ? "生成中" : "开始生成";
  }
  async function runForge() {
    if (forgeBusy) return;
    if (!state.materials.length) { toast("先在素材库录入或载入示例素材", "err"); switchView("corpus"); return; }
    var input = readForgeInput();
    if (!input.setpiece) { toast("先选一个局子", "err"); return; }
    setForgeLoading(true);
    var out;
    if (aiReady()) {
      try { out = await Engine.aiForge(input, state.settings); }
      catch (e) { toast("AI 生成失败，已回退本地规则：" + (e && e.message ? e.message : ""), "err"); out = Engine.ruleForge(input); }
    } else {
      out = Engine.ruleForge(input);
    }
    out.id = uid("out");
    currentOutput = out;
    renderOutput(out);
    state.outputs.unshift(out); state.outputs = state.outputs.slice(0, 10); save();
    setForgeLoading(false);
  }
  function renderOutput(out) {
    $("#forgeEmpty").hidden = true;
    var body = $("#forgeResult");
    body.hidden = false;
    var h = '<div class="out-header"><h2>' + esc(out.title) + "</h2><div class=\"out-meta\">" +
      '<span class="chip">局子：' + esc(out.setpiece && out.setpiece.name || "—") + "</span>" +
      '<span class="chip">人物：' + esc((out.characters || []).map(function (c) { return c.name; }).join(" × ")) + "</span>" +
      (out.relationship ? '<span class="chip">关系：' + esc(out.relationship) + "</span>" : "") +
      '<span class="chip">' + (out.model === "ai" ? "AI 生成" : "本地规则生成") + "</span>" +
      "</div>";
    if (out.arc && out.arc.length) {
      h += '<div class="arc-chain">' + out.arc.map(function (a) { return '<span class="arc-node">' + esc(a.label) + "</span>"; }).join("<i>→</i>") + "</div>";
    }
    h += "</div>";
    h += '<div class="dialogue">';
    (out.turns || []).forEach(function (t) {
      if (t.narrate) {
        h += '<div class="turn narrate"><span class="turn-text">' + esc(t.text) + "</span></div>";
        return;
      }
      h += '<div class="turn dialog"><div class="turn-line"><span class="turn-speaker">' + esc(t.speaker || "？") +
        '</span><span class="turn-text">' + esc(t.text) + "</span>" +
        (t.stage ? '<span class="turn-stage">' + esc(t.stage) + "</span>" : "") + "</div>";
      if (t.source) {
        var vc = t.source.verified ? '<span class="vc ok">✅ 已核实</span>' : '<span class="vc warn">⚠ 未核实</span>';
        var rel = t.source.score ? " · 相关度 " + t.source.score : "";
        h += '<details class="turn-cite"><summary>借鉴出处《' + esc(t.source.title) + "》" + vc + rel + "</summary><p>「" +
          esc(t.source.quote) + "」" + (t.source.author ? " —— " + esc(t.source.author) : "") + "</p></details>";
      }
      h += "</div>";
    });
    h += "</div>";
    h += '<p class="out-note">' + esc(out.note || "") + "</p>";
    h += '<div class="out-actions"><button class="btn quiet" data-act="copy">复制对话</button><button class="btn quiet" data-act="md">导出 Markdown</button></div>';
    body.innerHTML = h;
    body.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function copyDialogue() {
    if (!currentOutput) return;
    copyText(Engine.toMarkdown(currentOutput), "对话稿已复制（Markdown）");
  }
  function exportDialogue() {
    if (!currentOutput) return;
    download("dialogue-" + new Date().toISOString().slice(0, 10) + ".md", Engine.toMarkdown(currentOutput), "text/markdown;charset=utf-8");
    toast("已导出 Markdown");
  }

  /* ---------------- 视频 / 文本导入 ---------------- */

  function setVideoNote(html, show) {
    var el = $("#matVideoNote");
    if (!el) return;
    el.innerHTML = html || "";
    el.hidden = !show;
  }

  async function handleVideoFile(file) {
    var V = window.DialogueForgeVideo;
    if (videoBusy) return;
    if (!V || !V.isVideo(file)) {
      toast("请选择视频文件（MP4 / MOV / WEBM）", "err");
      return;
    }
    videoBusy = true;
    pendingVideo = { name: file.name, size: file.size, frames: [], transcriptSource: "none" };
    setVideoNote("<span>读取视频中…</span>", true);

    try {
      var meta = await V.probe(file);
      pendingVideo = Object.assign(meta, { file: file, transcriptSource: "none" });
      var frames = (meta.frames || []).slice(0, 3).map(function (f) {
        return '<img src="' + esc(f) + '" alt="关键帧" />';
      }).join("");
      setVideoNote(
        '<span class="vn-frames">' + frames + "</span>" +
        "<span>" + esc(meta.name) + " · 时长 " + meta.duration + "s · " + meta.width + "×" + meta.height + "</span>",
        true
      );

      if (!$("#matTitle").value.trim()) {
        var guess = V.pickTitleFromFilename(file.name);
        if (guess) $("#matTitle").value = guess;
      }

      if (state.settings.asrModel && state.settings.apiKey && state.settings.baseUrl) {
        await transcribeVideo();
      } else {
        setVideoNote(
          '<span class="vn-frames">' + frames + "</span>" +
          "<span>已读取视频；未配置语音识别，字幕请手动粘贴或导入文本。</span>",
          true
        );
        toast("视频已读取。到「接入」填语音识别模型后可自动转写字幕。");
      }
    } catch (e) {
      setVideoNote("<span>" + esc(e && e.message ? e.message : "读取失败") + "</span>", true);
      toast(e && e.message ? e.message : "视频读取失败", "err");
    } finally {
      videoBusy = false;
    }
  }

  async function transcribeVideo() {
    var V = window.DialogueForgeVideo;
    if (!pendingVideo || !pendingVideo.file) { toast("没有可转写的视频", "err"); return; }
    if (!state.settings.asrModel) { toast("先在「接入」填语音识别模型，如 whisper-1", "err"); return; }
    setVideoNote("<span>正在识别字幕…</span>", true);
    try {
      var text = await V.transcribe(pendingVideo.file, state.settings);
      $("#matRaw").value = text;
      updateMatChip();
      renderParsePreview(text);
      setVideoNote(
        '<span class="vn-frames">' +
        (pendingVideo.frames || []).slice(0, 3).map(function (f) { return '<img src="' + esc(f) + '" alt="关键帧" />'; }).join("") +
        "</span><span>字幕已识别并填入下方原文；建议核对错别字，并补上说话人。</span>",
        true
      );
      toast("已转写字幕，可点「解析预览」检查格式");
    } catch (e) {
      setVideoNote("<span>" + esc(e && e.message ? e.message : "转写失败") + "</span>", true);
      toast(e && e.message ? e.message : "转写失败", "err");
    }
  }

  function importTextFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || "").trim();
      if (!text) { toast("文件是空的", "err"); return; }
      $("#matRaw").value = text;
      updateMatChip();
      renderParsePreview(text);
      if (!$("#matTitle").value.trim()) {
        $("#matTitle").value = file.name.replace(/\.[^.]+$/, "");
      }
      if ($("#matType").value === "video") $("#matType").value = "literature";
      toast("已导入文本；记得把「作品 / 出处名称」补成真实来源");
    };
    reader.readAsText(file);
  }

  /* ---------------- 内化 Skill ---------------- */

  function slug(s) {
    return String(s || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function renderSkill() {
    $("#skillReady").textContent = state.materials.length + " 条素材";
    if (!$("#skillName").value.trim()) $("#skillName").value = "my-dialogue-style";
    if (!$("#skillScene").value.trim() && state.materials[0] && state.materials[0].title) {
      $("#skillScene").value = state.materials[0].title;
    }
    $("#skillPath").textContent = ".codeartsdoer/skills/" + (slug($("#skillName").value) || "my-dialogue-style") + "/SKILL.md";
  }

  function buildSkill() {
    var name = slug($("#skillName").value) || "my-dialogue-style";
    var scene = $("#skillScene").value.trim();
    var arc = $("#skillArc").value;
    lastSkillMd = Engine.buildSkillMarkdown(state.materials, allSetpieces(), { name: name, scene: scene, arc: arc });
    $("#skillName").value = name;
    $("#skillPath").textContent = ".codeartsdoer/skills/" + name + "/SKILL.md";
    $("#skillPreview").textContent = lastSkillMd;
    toast("已生成 SKILL.md，可复制或下载");
  }

  function copySkill() {
    if (!lastSkillMd) buildSkill();
    if (lastSkillMd) copyText(lastSkillMd, "SKILL.md 已复制");
  }

  function downloadSkill() {
    if (!lastSkillMd) buildSkill();
    if (!lastSkillMd) return;
    var name = slug($("#skillName").value) || "my-dialogue-style";
    download(name + "-SKILL.md", lastSkillMd, "text/markdown;charset=utf-8");
    toast("已下载 SKILL.md");
  }

  function downloadStyleJson() {
    if (!state.materials.length) { toast("素材库为空", "err"); return; }
    var data = state.materials.map(function (m) {
      return { title: m.title, author: m.author, mediaType: m.mediaType, tags: m.sceneTags, style: m.style };
    });
    download("style-cards.json", JSON.stringify(data, null, 2), "application/json;charset=utf-8");
    toast("已导出风格卡 JSON");
  }

  function downloadSetpiecesJson() {
    download("setpieces.json", JSON.stringify(allSetpieces(), null, 2), "application/json;charset=utf-8");
    toast("已导出局子清单");
  }

  function downloadLibraryJson() {
    var lib = window.DialogueForgeLibrary || [];
    if (!lib.length) { toast("名著库没有加载成功", "err"); return; }
    download("great-books-100.json", JSON.stringify(lib, null, 2), "application/json;charset=utf-8");
    toast("已导出 100 部名著库，可放进 skill 的 references/");
  }

  /* ---------------- setpieces ---------------- */
  function renderSetpieces() {
    var grid = $("#spGrid");
    grid.innerHTML = allSetpieces().map(function (sp) {
      var arc = (sp.arc || []).map(function (a) { return '<span class="arc-node sm">' + esc(a.label) + "</span>"; }).join("<i>→</i>");
      return '<div class="sp-card" data-id="' + esc(sp.id) + '">' +
        '<div class="sp-card-head"><span class="sp-cat">' + esc(sp.category || "情境") + "</span>" + (sp.custom ? '<span class="tag custom">自定义</span>' : "") + "</div>" +
        "<h3>" + esc(sp.name) + "</h3>" +
        '<p class="sp-sum">' + esc(sp.summary || "") + "</p>" +
        '<div class="arc-chain sm">' + arc + "</div>" +
        (sp.beats && sp.beats.length ? '<p class="sp-beats"><b>桥段</b>' + esc(sp.beats.join("；")) + "</p>" : "") +
        (sp.techniques && sp.techniques.length ? '<p class="sp-tech"><b>升华</b>' + esc(sp.techniques.join("；")) + "</p>" : "") +
        '<button class="btn quiet full" data-use-sp="' + esc(sp.id) + '">用这个局子生成对话</button>' +
        "</div>";
    }).join("");
  }
  function useSetpiece(id) {
    switchView("forge");
    renderSetpieceOptions();
    $("#fgSetpiece").value = id;
    renderSetpieceInfo();
  }
  function defaultArc() {
    return [
      { stage: "起", label: "起", desc: "用一个具体场景或动作，把两个人放进这个局里。" },
      { stage: "承", label: "承", desc: "一句试探或暗示，推动情绪往前走。" },
      { stage: "转", label: "转", desc: "一个细节把情绪顶到临界。" },
      { stage: "合", label: "合", desc: "不把话说满，用动作或留白收尾。" }
    ];
  }
  function addCustomSetpiece() {
    var name = $("#spName").value.trim();
    if (!name) { toast("给局子起个名字", "err"); $("#spName").focus(); return; }
    var sp = {
      id: uid("sp"), name: name, category: $("#spCategory").value,
      summary: $("#spSummary").value.trim(),
      beats: splitTags($("#spBeats").value),
      techniques: splitTags($("#spTechniques").value),
      arc: defaultArc(), custom: true
    };
    state.customSetpieces.push(sp);
    save(); renderSetpieces(); renderSetpieceOptions();
    $("#spName").value = ""; $("#spSummary").value = ""; $("#spBeats").value = ""; $("#spTechniques").value = "";
    toast("已加入局子库");
  }

  /* ---------------- connect ---------------- */
  function renderConnect() {
    var s = state.settings;
    $("#setProvider").value = s.provider || "custom";
    $("#setBaseUrl").value = s.baseUrl || "";
    $("#setModel").value = s.model || "";
    $("#setKey").value = s.apiKey || "";
    if ($("#setAsrModel")) $("#setAsrModel").value = s.asrModel || "";
    $("#setPersist").checked = s.persistKey !== false;
    $("#testStatus").textContent = "";
    $("#testStatus").className = "modal-status";
    renderStatus();
  }
  function readSettings() {
    return {
      provider: $("#setProvider").value,
      baseUrl: $("#setBaseUrl").value.trim(),
      model: $("#setModel").value.trim(),
      apiKey: $("#setKey").value.trim(),
      asrModel: $("#setAsrModel") ? $("#setAsrModel").value.trim() : "",
      persistKey: $("#setPersist").checked
    };
  }
  function saveConfig() {
    var s = readSettings();
    if (s.apiKey && (!s.baseUrl || !s.model)) { toast("填了 Key 就要同时填 Base URL 和模型名", "err"); return; }
    if (s.baseUrl && !/^https?:\/\//i.test(s.baseUrl)) { toast("Base URL 要以 http:// 或 https:// 开头", "err"); return; }
    state.settings = s; save(); renderStatus();
    toast(s.apiKey ? "已保存，已切到 AI 模式" : "已保存，当前为规则模式");
  }
  async function testModel() {
    var s = readSettings(), st = $("#testStatus");
    if (!s.apiKey || !s.baseUrl || !s.model) { st.textContent = "三项都要填：Base URL、模型、Key"; st.className = "modal-status err"; return; }
    st.textContent = "正在连接…"; st.className = "modal-status";
    $("#btnTestAI").disabled = true;
    try {
      var res = await fetch(String(s.baseUrl).replace(/\/+$/, "") + "/chat/completions", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.apiKey },
        body: JSON.stringify({ model: s.model, messages: [{ role: "user", content: "回复两个字：可用" }], max_tokens: 20 })
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      st.textContent = "连接成功，保存后即可启用 AI 生成"; st.className = "modal-status ok";
    } catch (e) {
      st.textContent = "失败：" + (e && e.message ? e.message : "") + "（若为跨域，请换支持浏览器直连的服务商）"; st.className = "modal-status err";
    } finally { $("#btnTestAI").disabled = false; }
  }

  function exportMaterialMd() {
    if (!state.materials.length) { toast("素材库为空", "err"); return; }
    var out = ["# 对话素材与语言指纹", "", "共 " + state.materials.length + " 条", ""];
    state.materials.forEach(function (m) {
      out.push("## " + m.title + (m.author ? "（" + m.author + "）" : ""));
      out.push("");
      if (m.style) out.push("> 语言指纹：" + m.style.summary);
      out.push("");
      out.push("```");
      out.push(m.raw);
      out.push("```");
      out.push("");
    });
    download("corpus-" + new Date().toISOString().slice(0, 10) + ".md", out.join("\n"), "text/markdown;charset=utf-8");
    toast("已导出素材 Markdown");
  }
  function exportAll() {
    var data = JSON.parse(JSON.stringify(state));
    data.settings.apiKey = "";
    data.exportedAt = new Date().toISOString();
    download("dialogueforge-backup-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(data, null, 2), "application/json;charset=utf-8");
    toast("已导出，不含 API Key");
  }
  function normalizeImported(data) {
    var mats = (data.materials || []).map(function (m) {
      var mat = Object.assign({ id: uid("mat"), title: "未命名", author: "", mediaType: "other", sceneTags: [], raw: "", publicDomain: false }, m);
      if (!mat.style) mat.style = Engine.distillStyle(mat);
      return mat;
    });
    return { materials: mats, customSetpieces: Array.isArray(data.customSetpieces) ? data.customSetpieces : [] };
  }
  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        var norm = normalizeImported(data);
        if (!norm.materials.length && !norm.customSetpieces.length) throw new Error("没有可导入的数据");
        if (!confirm("导入会覆盖当前素材库（" + state.materials.length + " 条），继续？")) return;
        state.materials = norm.materials;
        state.customSetpieces = norm.customSetpieces;
        save(); renderMaterials(); renderSetpieces(); renderStyleOptions(); renderSetpieceOptions();
        toast("已导入 " + norm.materials.length + " 条素材");
      } catch (e) { toast("导入失败：不是有效的备份文件", "err"); }
    };
    reader.readAsText(file);
  }
  function clearAll() {
    if (!confirm("清空全部素材、局子与生成记录？此操作不可撤销。")) return;
    state.materials = []; state.customSetpieces = []; state.outputs = []; currentOutput = null;
    save(); renderMaterials(); renderSetpieces(); renderStyleOptions(); renderSetpieceOptions();
    $("#forgeResult").hidden = true; $("#forgeEmpty").hidden = false;
    toast("已清空");
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    $$(".nav-item").forEach(function (b) { b.addEventListener("click", function () { switchView(b.dataset.view); }); });
    $("#btnQuickForge").addEventListener("click", function () { switchView("forge"); });

    $("#matRaw").addEventListener("input", function () { updateMatChip(); renderParsePreview($("#matRaw").value); });
    $("#btnParse").addEventListener("click", function () { renderParsePreview($("#matRaw").value); });
    $("#btnSaveMaterial").addEventListener("click", saveMaterial);
    $("#btnLoadSamples").addEventListener("click", loadSamples);
    $("#btnLoadLibrary").addEventListener("click", loadBookLibrary);

    var vZone = $("#matVideoZone");
    var vInput = $("#matVideoFile");
    vZone.addEventListener("click", function (e) {
      if (e.target === vInput) return;
      vInput.click();
    });
    vZone.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); vInput.click(); }
    });
    ["dragenter", "dragover"].forEach(function (ev) {
      vZone.addEventListener(ev, function (e) { e.preventDefault(); vZone.classList.add("dragover"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      vZone.addEventListener(ev, function (e) { e.preventDefault(); vZone.classList.remove("dragover"); });
    });
    vZone.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleVideoFile(f);
    });
    vInput.addEventListener("change", function () {
      if (this.files && this.files[0]) { handleVideoFile(this.files[0]); this.value = ""; }
    });
    $("#btnImportText").addEventListener("click", function () { $("#matTextFile").click(); });
    $("#matTextFile").addEventListener("change", function () {
      if (this.files && this.files[0]) { importTextFile(this.files[0]); this.value = ""; }
    });
    $("#matList").addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]");
      if (del) { if (confirm("删除这条素材？")) deleteMaterial(del.dataset.del); return; }
      var use = e.target.closest("[data-use]");
      if (use) useMaterial(use.dataset.use);
    });

    $("#fgSetpiece").addEventListener("change", renderSetpieceInfo);
    $("#btnForge").addEventListener("click", runForge);
    $("#btnDemoForge").addEventListener("click", demoForge);
    $("#forgeResult").addEventListener("click", function (e) {
      var act = e.target.closest("[data-act]");
      if (!act) return;
      if (act.dataset.act === "copy") copyDialogue();
      if (act.dataset.act === "md") exportDialogue();
    });

    $("#btnAddSetpiece").addEventListener("click", addCustomSetpiece);
    $("#spGrid").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-use-sp]");
      if (btn) useSetpiece(btn.dataset.useSp);
    });

    $("#setProvider").addEventListener("change", function () {
      var p = PROVIDERS[this.value];
      if (p) { $("#setBaseUrl").value = p.baseUrl; $("#setModel").value = p.model; }
    });
    $("#btnSaveConfig").addEventListener("click", saveConfig);
    $("#btnTestAI").addEventListener("click", testModel);

    $("#btnExportMaterials").addEventListener("click", exportMaterialMd);
    $("#btnDownloadAll").addEventListener("click", exportAll);
    $("#btnExportAll").addEventListener("click", exportAll);
    $("#btnImportAll").addEventListener("click", function () { $("#fileImportAll").click(); });
    $("#fileImportAll").addEventListener("change", function () { if (this.files && this.files[0]) { importFile(this.files[0]); this.value = ""; } });
    $("#btnClearAll").addEventListener("click", clearAll);

    $("#btnBuildSkill").addEventListener("click", buildSkill);
    $("#btnCopySkill").addEventListener("click", copySkill);
    $("#btnDownloadSkill").addEventListener("click", downloadSkill);
    $("#btnDownloadStyle").addEventListener("click", downloadStyleJson);
    $("#btnDownloadSetpieces").addEventListener("click", downloadSetpiecesJson);
    $("#btnDownloadLibrary").addEventListener("click", downloadLibraryJson);
  }

  /* ---------------- demo ---------------- */
  function prefillForgeDemo() {
    renderStyleOptions();
    var spSel = $("#fgSetpiece");
    if (getSetpiece("sp_farewell_rain")) spSel.value = "sp_farewell_rain";
    if (state.materials[0]) $("#fgStyle").value = state.materials[0].id;
    $("#fgCharA").value = "她"; $("#fgCharB").value = "他";
    if (!$("#fgRelation").value) $("#fgRelation").value = "分手前夜，雨还没停";
    if (!$("#fgGoal").value) $("#fgGoal").value = "想留住对方，又知道留不住";
    renderSetpieceInfo();
  }

  function demoForge() {
    if (!state.materials.length) loadSamples();
    switchView("forge");
    renderStyleOptions();
    var spSel = $("#fgSetpiece");
    var prefer = ["sp_farewell_rain", "sp_last_call", "sp_reunion_station"];
    for (var i = 0; i < prefer.length; i++) { if (getSetpiece(prefer[i])) { spSel.value = prefer[i]; break; } }
    if (state.materials[0]) $("#fgStyle").value = state.materials[0].id;
    $("#fgCharA").value = "她"; $("#fgCharB").value = "他";
    $("#fgRelation").value = "分手前夜，雨还没停";
    $("#fgGoal").value = "想留住对方，又知道留不住";
    renderSetpieceInfo();
    runForge();
  }

  /* ---------------- boot ---------------- */
  function boot() {
    var firstRun = !state.materials.length;
    if (firstRun) loadSamples();
    renderStatus();
    updateMatChip();
    renderMaterials();
    renderStyleOptions();
    renderSetpieceOptions();
    renderSetpieceInfo();
    renderSetpieces();
    renderConnect();
    renderSkill();
    switchView(state.view || "forge", { silent: true });
    if (firstRun && state.view === "forge") prefillForgeDemo();

    var demo = null;
    try { demo = new URLSearchParams(location.search).get("demo"); } catch (e) {}
    if (demo === "forge") { setTimeout(demoForge, 60); }
    else if (demo === "corpus") { loadSamples(); switchView("corpus"); }
    else if (demo === "setpieces") { switchView("setpieces"); }
    else if (demo === "skill") { switchView("skill"); buildSkill(); }
    else if (demo === "library") { loadBookLibrary(); switchView("corpus"); }
  }

  function init() {
    if (!Engine) { document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">引擎加载失败，请确认 engine.js 与页面在同一目录。</p>'; return; }
    state = loadState();
    bindEvents();
    boot();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();