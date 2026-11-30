/* ============================================================
   DialogueForge · 引擎（纯逻辑，不碰 DOM，可在 Node 里直接跑）
   能力：
   - parseDialogue        把「角色：台词」文本解析成结构化对话
   - analyzeMood          情绪基调识别（类别 / 强度 / 命中词）
   - distillStyle         从素材提炼「语言指纹」风格卡
   - matchSources         2-gram 重叠检索，召回可溯源的素材片段
   - verifyCite           校验某句 quote 是否真出自某素材（防编造出处）
   - ruleForge            本地规则按「局子 + 语言指纹」拼接（降级路径）
   - aiForge / normalizeForge  调大模型生成并做出处核验
   - toJson / toMarkdown  导出
   ============================================================ */

(function (global) {
  "use strict";

  /* ---------------- 情绪词表（自包含子集） ---------------- */

  var EMOTION_LEX = {
    warmth: ["温柔", "暖暖", "温暖", "抱", "心疼", "在乎", "陪", "想你", "软", "舍不得", "好好的"],
    joy: ["开心", "高兴", "笑", "喜欢", "甜", "幸福", "太好了", "快乐"],
    ache: ["酸", "委屈", "难过", "堵", "涩", "嫉妒", "羡慕", "心酸", "不是滋味"],
    sad: ["哭", "难过", "伤心", "眼泪", "痛", "遗憾", "想哭", "心里空", "失落", "舍不得"],
    fear: ["怕", "慌", "紧张", "不安", "担心", "害怕", "不敢"],
    anger: ["生气", "烦", "讨厌", "恨", "凭什么", "受够", "火大", "气死"],
    distance: ["随便", "算了", "无所谓", "别管", "冷淡", "走开", "不想", "离我远点"],
    longing: ["想你", "怀念", "记得", "以前", "从前", "那时候", "好久不见", "旧相识", "远别重逢"]
  };
  var EMOTION_LABEL = {
    warmth: "温存", joy: "欢喜", ache: "酸涩", sad: "悲伤",
    fear: "不安", anger: "愤怒", distance: "疏离", longing: "思念"
  };
  var PARTICLE = "啊呀吧呢嘛哦啦唉嗯哈嘿哎哦噢耶".split("");
  var STOP = ("的了是在和与就都也不我你他她它们这那有没什么怎么一个然后所以因为但是可以"
    + "这个那个时候自己我们你们他们还是已经如果这样那样真的就是不是没有知道觉得其实"
    + "出来起来东西事情以及通过进行需要应该主要一种这种对于关于由于因此例如比如时候").split("");

  function isHan(w) { return /[\u4e00-\u9fa5]/.test(w); }
  function clean(s) { return String(s == null ? "" : s).replace(/\s+/g, ""); }

  /* ---------------- 解析对话 ---------------- */

  function parseDialogue(raw) {
    var lines = String(raw || "").split(/\n+/);
    var turns = [];
    var speakers = [];
    var narrations = 0;

    lines.forEach(function (line) {
      var t = line.trim();
      if (!t) return;
      var m = t.match(/^(.{1,24})[：:]\s*(.+)$/);
      if (m) {
        var head = m[1].trim();
        var speaker = extractSpeaker(head);
        var text = m[2].trim();
        if (!text) return;
        if (speaker && speakers.indexOf(speaker) === -1) speakers.push(speaker);
        turns.push({ speaker: speaker || null, text: text, narrate: false });
      } else {
        narrations++;
        turns.push({ speaker: null, text: t, narrate: true });
      }
    });

    return { turns: turns, speakers: speakers, narrations: narrations };
  }

  function extractSpeaker(head) {
    if (!head) return "";
    var seg = head.split(/[，。、,.]/)[0].trim();
    var cleaned = seg
      .replace(/(看罢|听罢|说罢|想了想|愣了一下|沉默了一会儿|笑道|笑着说|说道|问道|答道|道|说|问|答|笑)$/g, "")
      .trim();
    return cleaned || seg;
  }

  /* ---------------- 情绪基调 ---------------- */

  function analyzeMood(turns) {
    var hits = {};
    var hitWords = [];
    var text = (turns || []).map(function (x) { return x.text; }).join(" ");

    Object.keys(EMOTION_LEX).forEach(function (cat) {
      hits[cat] = 0;
      EMOTION_LEX[cat].forEach(function (w) {
        var c = text.split(w).length - 1;
        if (c > 0) {
          hits[cat] += c;
          if (hitWords.length < 12 && hitWords.indexOf(w) === -1) hitWords.push(w);
        }
      });
    });

    var dominant = null;
    var max = 0;
    Object.keys(hits).forEach(function (cat) {
      if (hits[cat] > max) { max = hits[cat]; dominant = cat; }
    });

    var punct = 0;
    if (/[！!]/.test(text)) punct += 2;
    if (/[…]{0,1}(\.\.\.)|…|——/.test(text)) punct += 2;
    if (/[？?]/.test(text)) punct += 1;
    var score = Math.min(100, max * 12 + punct * 6 + Math.min(30, digitOrLen(text)));

    return {
      category: dominant || "neutral",
      label: dominant ? EMOTION_LABEL[dominant] : "平静",
      score: score,
      hits: hits,
      words: hitWords
    };
  }

  function digitOrLen(text) { return Math.min(20, Math.floor(clean(text).length / 12)); }

  /* ---------------- 语言指纹 ---------------- */

  function distillStyle(material) {
    var parsed = parseDialogue(material && material.raw);
    var turns = parsed.turns;
    var dialogues = turns.filter(function (t) { return !t.narrate && t.speaker; });
    var total = dialogues.length || 1;

    var sumLen = 0, q = 0, ex = 0, pause = 0, short = 0, long = 0, you = 0, nin = 0, particle = 0;
    var metaphor = 0, rhetorical = 0, conditional = 0;

    dialogues.forEach(function (t) {
      var s = t.text;
      sumLen += s.length;
      if (s.length <= 8) short++;
      if (s.length >= 22) long++;
      if (/[？?]|吗|呢/.test(s)) q++;
      if (/[！!]/.test(s)) ex++;
      if (/…|——/.test(s)) pause++;
      if (/你/.test(s)) you++;
      if (/您/.test(s)) nin++;
      for (var i = 0; i < s.length; i++) { if (PARTICLE.indexOf(s.charAt(i)) !== -1) particle++; }
      if (/(像|如同|好像|仿佛)/.test(s)) metaphor++;
      if (/(难道|何必|岂|哪能)/.test(s)) rhetorical++;
      if (/(要是|如果|倘若|若是)/.test(s)) conditional++;
    });

    var avgLen = dialogues.length ? Math.round(sumLen / dialogues.length) : 0;
    var catchphrases = pickPhrases(turns.map(function (t) { return t.text; }).join(" "), 5);
    var mood = analyzeMood(turns);

    var addressForm = nin > you ? "您" : "你";
    var punctuationStyle = pause / total > 0.2 ? "多省略号/破折号（留白、欲言又止）"
      : ex / total > 0.25 ? "多感叹（情绪外放）"
      : q / total > 0.3 ? "多问句（试探、抛给对方）"
      : "平直陈述（克制）";

    return {
      fromMaterialId: material && material.id || "",
      title: material && material.title || "",
      mood: mood.label,
      moodCategory: mood.category,
      turnCount: dialogues.length,
      narrationRatio: turns.length ? Math.round((parsed.narrations / turns.length) * 100) : 0,
      fingerprint: {
        avgSentenceLen: avgLen,
        shortRatio: Math.round((short / total) * 100),
        longRatio: Math.round((long / total) * 100),
        questionRatio: Math.round((q / total) * 100),
        exclaimRatio: Math.round((ex / total) * 100),
        pauseRatio: Math.round((pause / total) * 100),
        addressForm: addressForm,
        particleRate: Math.round((particle / Math.max(1, sumLen)) * 100),
        metaphor: metaphor > 0,
        rhetorical: rhetorical > 0,
        conditional: conditional > 0,
        catchphrases: catchphrases,
        punctuationStyle: punctuationStyle
      },
      summary: buildStyleSummary(avgLen, addressForm, punctuationStyle, catchphrases, mood.label)
    };
  }

  function buildStyleSummary(avgLen, addr, style, catchphrases, moodLabel) {
    var lenDesc = avgLen <= 10 ? "短句为主、话留一半" : avgLen >= 22 ? "长句绵密、一口气说完" : "长短相间";
    var cp = catchphrases && catchphrases.length ? "，常挂「" + catchphrases.slice(0, 2).join("」「") + "」" : "";
    return "情绪基调偏" + moodLabel + "；" + lenDesc + "；称呼用「" + addr + "」；" + style + cp + "。";
  }

  function pickPhrases(text, limit) {
    var s = String(text || "").replace(/[^\u4e00-\u9fa5]/g, " ");
    var chunks = s.split(/\s+/).filter(Boolean);
    var counts = Object.create(null);
    chunks.forEach(function (chunk) {
      for (var len = 2; len <= 4; len++) {
        for (var i = 0; i + len <= chunk.length; i++) {
          var w = chunk.substr(i, len);
          if (STOP.indexOf(w.charAt(0)) !== -1) continue;
          if (STOP.indexOf(w.charAt(w.length - 1)) !== -1) continue;
          if (/(.)\1/.test(w)) continue;
          counts[w] = (counts[w] || 0) + (len >= 3 ? 2 : 1);
        }
      }
    });
    return Object.keys(counts)
      .filter(function (w) { return counts[w] >= 2; })
      .sort(function (a, b) { return counts[b] - counts[a] || b.length - a.length; })
      .slice(0, limit);
  }

  /* ---------------- 溯源检索 ---------------- */

  function tokens(text) {
    var s = String(text || "").toLowerCase().replace(/[^\w\u4e00-\u9fff]+/g, " ");
    var set = Object.create(null);
    s.split(" ").forEach(function (chunk) {
      if (!chunk) return;
      if (isHan(chunk)) {
        for (var j = 0; j < chunk.length; j++) {
          var ch = chunk.charAt(j);
          if (STOP.indexOf(ch) === -1) set[ch] = 1;
        }
        for (var i = 0; i + 2 <= chunk.length; i++) set[chunk.substr(i, 2)] = 1;
      } else { set[chunk] = 1; }
    });
    return set;
  }

  function overlapCount(a, b) {
    var n = 0;
    for (var k in a) { if (b[k]) n++; }
    return n;
  }

  function materialLines(material) {
    return String((material && material.raw) || "")
      .split(/\n+/)
      .map(function (l) { return l.trim(); })
      .filter(Boolean)
      .map(function (line) { return { quote: line, text: line }; });
  }

  function matchSources(query, materials, k) {
    var q = tokens(query);
    var out = [];
    if (!q) return out;
    (materials || []).forEach(function (mat) {
      materialLines(mat).forEach(function (ln) {
        var score = overlapCount(q, tokens(ln.quote));
        if (score >= 2 || (score >= 1 && Object.keys(q).length <= 6)) {
          out.push({
            materialId: mat.id, title: mat.title, author: mat.author || "",
            quote: ln.quote, score: score, verified: true
          });
        }
      });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    var seen = Object.create(null), top = [];
    for (var i = 0; i < out.length && top.length < (k || 3); i++) {
      var key = out[i].quote.slice(0, 16);
      if (seen[key]) continue;
      seen[key] = 1;
      top.push(out[i]);
    }
    return top;
  }

  function verifyCite(quote, material) {
    if (!quote || !material) return false;
    var q = clean(quote);
    if (q.length < 2) return false;
    return clean(material.raw).indexOf(q) !== -1;
  }

  /* ---------------- 规则生成（降级路径） ---------------- */

  var ENV = {
    "告别": "路灯把两个人的影子拉得很长，雨还没停。",
    "重逢": "人潮从两边涌过去，只有他们站着没动。",
    "冲突": "桌上的菜一点点凉了，谁都没先动筷子。",
    "亲密": "房间里很静，静得能听见彼此的呼吸。",
    "失去": "窗外的风一直没停，吹得窗帘一鼓一鼓。"
  };
  var CAT_WORDS = {
    "告别": { trial: "舍不得", elevate: "保重，别再淋雨了" },
    "重逢": { trial: "还记得", elevate: "这次别再走散了" },
    "冲突": { trial: "到底想说什么", elevate: "算了，吃饭吧，我错了" },
    "亲密": { trial: "在想什么", elevate: "别怕，我在" },
    "失去": { trial: "还联系得上吗", elevate: "你要好好的" }
  };

  function pick(arr, i) { return arr[i % arr.length]; }

  function ruleForge(input) {
    var sp = input.setpiece || {};
    var style = input.style || null;
    var fp = style && style.fingerprint ? style.fingerprint : {};
    var chars = (input.characters && input.characters.length ? input.characters : [{ name: "她" }, { name: "他" }])
      .filter(function (c) { return c && c.name; });
    if (chars.length < 2) chars.push({ name: chars.length === 1 ? "他" : "她" });
    var A = chars[0].name, B = chars[1].name;
    var addr = fp.addressForm || "你";
    var cp = (fp.catchphrases && fp.catchphrases[0]) ? fp.catchphrases[0] + "……" : "";
    var cat = sp.category || "告别";
    var env = ENV[cat] || ENV["告别"];
    var words = CAT_WORDS[cat] || CAT_WORDS["告别"];
    var beats = sp.beats || [];
    var arc = sp.arc || [];

    var plan = [
      { who: "N", tpl: env },
      { who: "A", tpl: sp.opening || (addr + "，今天……") },
      { who: "B", tpl: pick(beats, 0) + "。" },
      { who: "B", tpl: addr + "，" + words.trial + "吗？" },
      { who: "A", tpl: "说什么傻话。" },
      { who: "N", tpl: pick(beats, 1) ? pick(beats, 1) + "。" : "两个人都没说话。" },
      { who: "A", tpl: cp + "其实我……" },
      { who: "B", tpl: "别说了。" },
      { who: "A", tpl: addr + "，" + words.elevate + "。" },
      { who: "B", tpl: pick(beats, beats.length - 1) ? "（" + pick(beats, beats.length - 1) + "，没有接话）" : "（没有接话）" }
    ];

    var turns = plan.map(function (p, idx) {
      var stageInfo = arc[Math.min(arc.length - 1, Math.floor(idx / Math.max(1, Math.ceil(plan.length / 4))))] || null;
      var text = p.tpl;
      var speaker = p.who === "N" ? null : (p.who === "A" ? A : B);
      var source = null;
      if (speaker) {
        var cue = [cat, (stageInfo && stageInfo.label), words.trial, pick(beats, idx)].join(" ");
        var hits = matchSources(cue, input.materials || [], 1);
        if (hits.length && hits[0].score >= 2) {
          source = {
            title: hits[0].title,
            author: hits[0].author,
            quote: hits[0].quote,
            score: hits[0].score,
            verified: true
          };
        }
      }
      return { speaker: speaker, text: text, stage: stageInfo ? stageInfo.label : "", narrate: p.who === "N", source: source };
    });

    return {
      title: (sp.name || "情境对话") + "·" + (input.relationship || "日常"),
      setpiece: { id: sp.id, name: sp.name, category: cat },
      characters: chars.slice(0, 2),
      relationship: input.relationship || "",
      goal: input.goal || "",
      arc: (arc || []).map(function (a) { return { stage: a.stage, label: a.label, desc: a.desc }; }),
      turns: turns,
      styleFrom: style ? { title: style.title, mood: style.mood } : null,
      model: "rule",
      note: "本地规则生成：按「局子模板 + 语言指纹」拼接。每段「借鉴出处」是检索到的真实素材片段（可展开核对原文），不是模型原创，也不代表原作者的立场。",
      createdAt: Date.now()
    };
  }

  /* ---------------- AI 生成 ---------------- */

  var FORGE_SYSTEM = [
    "你是「情感对话锻造师」。根据给定的情境（局子）、人物关系、语言指纹和可用素材，写一段有情绪温度的日常对话。",
    "铁律：",
    "1. 只能引用「可用素材」里逐字出现的句子作为借鉴出处；引用时必须一字不差。找不到贴合的出处就不要编，cite 设为 null。",
    "2. 绝不允许编造出处、伪造作品名或原句。",
    "3. 这是仿写，不是抄袭：可以学习语气、节奏、情绪推进方式，但台词要重新写。",
    "4. 只输出 JSON，不要任何解释。"
  ].join("\n");

  function buildForgePrompt(input) {
    var sp = input.setpiece || {};
    var style = input.style || {};
    var fp = style.fingerprint || {};
    var mats = (input.materials || []).slice(0, 6).map(function (m) {
      return "《" + m.title + "》" + (m.author ? "（" + m.author + "）" : "") + "\n" + materialLines(m).map(function (l) { return "  " + l.quote; }).join("\n");
    }).join("\n\n");
    var chars = (input.characters || []).map(function (c) { return c.name + (c.role ? "(" + c.role + ")" : ""); }).join(" / ");
    return [
      "【局子（情境）】" + (sp.name || "") + " — " + (sp.summary || ""),
      "【情绪弧线】" + (sp.arc || []).map(function (a) { return a.label + "：" + a.desc; }).join(" → "),
      "【关键桥段】" + (sp.beats || []).join("；"),
      "【升华手法】" + (sp.techniques || []).join("；"),
      "【人物】" + chars,
      "【关系】" + (input.relationship || "—"),
      "【想表达】" + (input.goal || "—"),
      "【语言指纹（须模仿）】" + JSON.stringify(fp),
      "【可用素材（只能从这里逐字引用做出处）】",
      mats || "（无，cite 一律设为 null）",
      "",
      "输出 JSON：",
      JSON.stringify({
        title: "给这段对话起个标题",
        turns: [
          {
            speaker: "说话人名字",
            text: "台词（15–40 字，口语、有情绪）",
            stage: "所属情绪阶段（如 试探/破防/升华）",
            cite: { materialTitle: "严格来自上方素材的作品名", quote: "逐字照抄素材里的那一句" }
          },
          { speaker: "另一个人", text: "台词", stage: "…", cite: null }
        ]
      }, null, 0),
      "",
      "要求：turns 8–12 段，两个人物交替；至少 3 段带 cite，cite 的 quote 必须是上方素材里逐字存在的一句；其余 cite 为 null。speaker 只能用给定人物名。"
    ].join("\n");
  }

  function parseJsonLoose(text) {
    var t = String(text || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    var s = t.indexOf("{"), e = t.lastIndexOf("}");
    if (s === -1 || e === -1) throw new Error("模型没有返回 JSON");
    return JSON.parse(t.slice(s, e + 1));
  }

  function normalizeForge(raw, input) {
    var chars = (input.characters && input.characters.length ? input.characters : [{ name: "她" }, { name: "他" }]);
    var names = chars.map(function (c) { return c.name; });
    var mats = input.materials || [];
    var sp = input.setpiece || {};

    var turns = (Array.isArray(raw.turns) ? raw.turns : []).map(function (t) {
      if (!t || !t.text) return null;
      var speaker = t.speaker && names.indexOf(t.speaker) !== -1 ? t.speaker : (t.speaker || null);
      var source = null;
      if (t.cite && t.cite.quote) {
        var mat = findByTitle(mats, t.cite.materialTitle);
        var ok = mat ? verifyCite(t.cite.quote, mat) : anyVerify(t.cite.quote, mats);
        if (!mat && ok) mat = mats.filter(function (m) { return verifyCite(t.cite.quote, m); })[0];
        source = {
          title: mat ? mat.title : (t.cite.materialTitle || "未匹配"),
          quote: String(t.cite.quote),
          verified: !!ok
        };
      }
      return { speaker: speaker, text: String(t.text).trim(), stage: t.stage || "", narrate: !speaker, source: source };
    }).filter(Boolean);

    return {
      title: (raw.title || (sp.name || "情境对话")) + "",
      setpiece: { id: sp.id, name: sp.name, category: sp.category },
      characters: chars.slice(0, 2),
      relationship: input.relationship || "",
      goal: input.goal || "",
      arc: (sp.arc || []).map(function (a) { return { stage: a.stage, label: a.label, desc: a.desc }; }),
      turns: turns,
      styleFrom: input.style ? { title: input.style.title, mood: input.style.mood } : null,
      model: "ai",
      note: "由你配置的大模型生成。「借鉴出处」已逐句核对：标注「已核实」的确实出现在对应素材原文里；「未核实」表示未在素材中找到该原句，请勿当真。",
      createdAt: Date.now()
    };
  }

  function findByTitle(mats, title) {
    if (!title) return null;
    for (var i = 0; i < mats.length; i++) if (mats[i].title === title) return mats[i];
    return null;
  }
  function anyVerify(quote, mats) {
    for (var i = 0; i < mats.length; i++) if (verifyCite(quote, mats[i])) return true;
    return false;
  }

  async function postChat(settings, messages, withJson) {
    var base = String(settings.baseUrl || "").replace(/\/+$/, "");
    if (!base) throw new Error("没有配置 Base URL");
    if (!settings.apiKey) throw new Error("没有配置 API Key");
    var payload = { model: settings.model, messages: messages, temperature: 0.8, max_tokens: 2200 };
    if (withJson) payload.response_format = { type: "json_object" };
    var res;
    try {
      res = await fetch(base + "/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + settings.apiKey },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      throw new Error("网络或跨域失败：" + (e && e.message ? e.message : ""));
    }
    if (res.status === 400 && withJson) return postChat(settings, messages, false);
    if (!res.ok) {
      var body = "";
      try { body = (await res.text()).slice(0, 180); } catch (e) {}
      throw new Error("接口返回 " + res.status + (body ? "：" + body : ""));
    }
    var data = await res.json();
    var content = data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : "";
    if (!content) throw new Error("接口没有返回内容");
    return content;
  }

  async function aiForge(input, settings) {
    var raw = parseJsonLoose(await postChat(settings, [
      { role: "system", content: FORGE_SYSTEM },
      { role: "user", content: buildForgePrompt(input) }
    ], true));
    return normalizeForge(raw, input);
  }

  /* ---------------- 内化为 Skill ---------------- */

  function buildSkillMarkdown(materials, setpieces, meta) {
    var name = (meta && meta.name) || "my-dialogue-style";
    var scene = (meta && meta.scene) || "";
    var arc = (meta && meta.arc) || "克制 → 试探 → 破防 → 升华";
    var mats = materials || [];
    var sps = setpieces || [];
    var L = [];

    L.push("---");
    L.push("name: " + name);
    L.push(
      "description: " +
        "按「" + (scene || "日常情感对话") + "」的风格写对话。" +
        "流程：读素材 → 蒸馏语言指纹 → 选一个局子（情境）→ 按「" + arc + "」推进 → 逐段标注可核对出处。" +
        "TRIGGER：写对话、台词、聊天记录、照着某种语气写、把情感推到升华、对话要能标出处。"
    );
    L.push("---");
    L.push("");
    L.push("# 对话风格 Skill（由 DialogueForge 生成）");
    L.push("");
    L.push("把「读懂一段好对话 → 提炼语言指纹 → 放进局子 → 写出情绪弧线 → 逐段溯源」固化下来。");
    L.push("");
    L.push("## 何时用");
    L.push("- 要写有情绪、有张力的日常对话，而不是平铺直叙的台词。");
    L.push("- 用户给了视频/文学里的对话样本，要照着那种语气写。");
    L.push("- 要把一段对话的情感推到升华（告别、重逢、和解、失去）。");
    L.push("- 需要每段台词都能指回具体作品与原句。");
    L.push("");
    L.push("## 语言指纹（来自已蒸馏素材）");
    if (!mats.length) {
      L.push("- （暂无素材；运行时先收集 1–5 段对话语料，记录作品名、作者、原文）");
    } else {
      mats.slice(0, 12).forEach(function (m) {
        var st = m.style || {};
        var fp = st.fingerprint || {};
        L.push("### " + (m.title || "未命名") + (m.author ? "（" + m.author + "）" : ""));
        if (st.summary) L.push("- 风格：" + st.summary);
        L.push(
          "- 指纹：平均句长 " + (fp.avgSentenceLen || 0) + " 字；短句 " + (fp.shortRatio || 0) +
            "%；问句 " + (fp.questionRatio || 0) + "%；停顿 " + (fp.pauseRatio || 0) + "%；称呼「" +
            (fp.addressForm || "你") + "」"
        );
        if (fp.catchphrases && fp.catchphrases.length) L.push("- 口头禅/高频词：" + fp.catchphrases.join("、"));
        if (fp.punctuationStyle) L.push("- 标点习惯：" + fp.punctuationStyle);
        L.push("");
      });
      if (mats.length > 12) {
        L.push("- …… 另有 " + (mats.length - 12) + " 条素材，见下方索引与项目素材库");
        L.push("");
      }
    }
    if (mats.length) {
      L.push("## 素材索引（共 " + mats.length + " 条）");
      mats.slice(0, 120).forEach(function (m) {
        L.push("- " + (m.title || "未命名") + (m.author ? "（" + m.author + "）" : "") + (m.note ? "：" + m.note : ""));
      });
      if (mats.length > 120) L.push("- …… 其余 " + (mats.length - 120) + " 条见素材库");
      L.push("");
    }
    L.push("## 局子库（选一个承载情绪）");
    if (!sps.length) L.push("- （暂无局子；可现场造：一个具体场景 + 2–4 个桥段 + 一条情绪弧线）");
    sps.slice(0, 12).forEach(function (sp) {
      L.push(
        "- **" + sp.name + "**（" + (sp.category || "情境") + "）：" + (sp.summary || "") +
          (sp.beats && sp.beats.length ? "；桥段：" + sp.beats.join(" → ") : "") +
          (sp.techniques && sp.techniques.length ? "；升华：" + sp.techniques.join("；") : "")
      );
    });
    L.push("");
    L.push("## 工作流");
    L.push("1. 收集 1–5 段素材；每段记录作品名、作者/来源、原文（一行一句「角色：台词」）。");
    L.push("2. 蒸馏语言指纹：句长、短句/问句/停顿比例、称呼、口头禅、标点习惯、情绪基调。");
    L.push("3. 选一个局子，或按「场景 + 桥段 + 弧线」现造。");
    L.push("4. 按「" + arc + "」写 8–12 段，两个人物交替，台词口语、留白。");
    L.push("5. 给可溯源的台词配出处：{作品名, 原句}；原句必须逐字出现在素材里。");
    L.push("6. 逐条核验；核不实的删掉出处或标「未核实」，绝不编造。");
    L.push("7. 交付：对话稿 + 每段情绪阶段 + 每段出处 + 版权提示。");
    L.push("");
    L.push("## 铁律");
    L.push("1. 出处可核：quote 必须逐字出现在对应素材原文里；核不实就标「未核实」或删掉。");
    L.push("2. 仿写不是抄袭：学语气、节奏、情绪推进，台词必须重写，不大段照搬。");
    L.push("3. 公版可引，在版权只少量引用并注明；商业用途提示用户自行确认授权。");
    L.push("4. 不冒充原作者：说「借鉴自《X》这一句」，不说「作者在这里想表达」。");
    L.push("5. 诚实标注降级：规则/模板生成时标「规则拼接」，不假装是模型洞察。");
    L.push("");
    L.push("## 反模式");
    L.push("- 台词漂亮但一句都指不回素材。");
    L.push("- 出处写成「网上看到的一句话」「某电影里说的」。");
    L.push("- 把在版权作品整段照搬只改人称。");
    L.push("- 全程平铺，或一上来就哭天抢地，没有克制 → 试探 → 破防。");
    L.push("- 模板句标成「AI 深度创作」。");
    L.push("");
    L.push("## 安装");
    L.push("把本文件放到 `.codeartsdoer/skills/" + name + "/SKILL.md`；需要更细参照时，把风格卡与局子清单放入同目录 `references/`。");
    L.push("");
    return L.join("\n");
  }

  /* ---------------- 导出 ---------------- */

  function toMarkdown(out) {
    var L = [];
    L.push("# " + (out.title || "情境对话"));
    L.push("");
    if (out.setpiece && out.setpiece.name) L.push("> 局子：" + out.setpiece.name + "｜人物：" + (out.characters || []).map(function (c) { return c.name; }).join(" × ") + (out.relationship ? "｜关系：" + out.relationship : ""));
    if (out.arc && out.arc.length) L.push("> 情绪弧线：" + out.arc.map(function (a) { return a.label; }).join(" → "));
    L.push("");
    (out.turns || []).forEach(function (t) {
      if (t.narrate) { L.push("*（" + t.text + "）*"); return; }
      L.push("**" + t.speaker + "**：" + t.text + (t.stage ? "  `" + t.stage + "`" : ""));
      if (t.source) {
        L.push("  - 借鉴出处：《" + t.source.title + "》「" + t.source.quote + "」" + (t.source.verified ? " ✅已核实" : " ⚠未核实"));
      }
    });
    L.push("");
    L.push("---");
    L.push(out.note || "");
    return L.join("\n");
  }

  var api = {
    parseDialogue: parseDialogue,
    analyzeMood: analyzeMood,
    distillStyle: distillStyle,
    matchSources: matchSources,
    verifyCite: verifyCite,
    ruleForge: ruleForge,
    buildForgePrompt: buildForgePrompt,
    normalizeForge: normalizeForge,
    aiForge: aiForge,
    parseJsonLoose: parseJsonLoose,
    buildSkillMarkdown: buildSkillMarkdown,
    toMarkdown: toMarkdown,
    tokens: tokens
  };

  global.DialogueForgeEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);