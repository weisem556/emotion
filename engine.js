/* ============================================================
   听屿 TinV · 引擎层（纯逻辑，不碰 DOM，便于 Node 单测）
   - 中文情感分析（情绪 / 效价 / 唤醒度 / 强度 / 风险 / 主题）
   - 有温度的本地回应与「必要时提问」
   - AI 对话（OpenAI 兼容，失败回退本地）
   - 女娲式人物蒸馏（心理陪伴版）
   ============================================================ */

(function (global) {
  "use strict";

  /* ---------------- 基础工具 ---------------- */

  function clamp(n, a, b) {
    return Math.min(b, Math.max(a, n));
  }

  function toNum(v, d) {
    var n = parseFloat(v);
    return isFinite(n) ? n : d || 0;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function parseJsonLoose(text) {
    var t = String(text || "").trim();
    t = t.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    var start = t.indexOf("{");
    var end = t.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) throw new Error("模型没有返回 JSON");
    return JSON.parse(t.slice(start, end + 1));
  }

  /* ---------------- 情感词典 ---------------- */

  var LEX = {
    anxiety: {
      label: "焦虑", valence: -0.6, arousal: 0.82,
      words: ["焦虑", "紧张", "担心", "不安", "慌", "压力大", "压力", "怕", "睡不着", "心慌", "忐忑", "焦躁", "烦躁", "不安稳", "惴惴", "揪心", "内耗", "胡思乱想", "失眠", "睡不好", "睡不安稳", "脑子停不下来", "停不下来", "烦", "好烦", "心烦", "心烦意乱", "静不下来", "坐立不安", "焦灼", "紧张不安"]
    },
    sadness: {
      label: "悲伤", valence: -0.82, arousal: 0.3,
      words: ["难过", "伤心", "想哭", "哭", "失落", "委屈", "沮丧", "低落", "心痛", "绝望", "无助", "难受", "心里堵", "丧", "emo", "崩溃", "心碎", "失望", "压抑", "憋屈", "不开心", "高兴不起来", "没意思", "提不起劲", "郁闷", "闷闷不乐", "心里难受", "想逃避"]
    },
    anger: {
      label: "愤怒", valence: -0.6, arousal: 0.86,
      words: ["生气", "愤怒", "气死", "火大", "恼火", "讨厌", "恨", "不公平", "抓狂", "烦死", "受不了", "想骂", "憋火", "气愤", "窝火"]
    },
    fear: {
      label: "恐惧", valence: -0.72, arousal: 0.85,
      words: ["恐惧", "害怕", "吓", "恐慌", "惊恐", "不敢", "危险", "发怵", "畏惧", "心惊"]
    },
    shame: {
      label: "羞耻", valence: -0.7, arousal: 0.5,
      words: ["丢人", "羞耻", "自卑", "没用", "不配", "丢脸", "自责", "内疚", "失败", "废物", "讨厌自己", "我不够好", "配不上", "很失败", "看不起自己"]
    },
    loneliness: {
      label: "孤独", valence: -0.62, arousal: 0.36,
      words: ["孤独", "孤单", "一个人", "没人", "被抛弃", "疏远", "被孤立", "没人懂", "不被理解", "没人理", "独来独往", "没人陪"]
    },
    fatigue: {
      label: "疲惫", valence: -0.4, arousal: 0.2,
      words: ["累", "疲惫", "没力气", "撑不住", "倦", "耗竭", "心累", "不想动", "麻木", "空了", "精疲力尽", "扛不住", "好累", "累垮", "累坏了", "疲惫不堪", "身心俱疲", "没劲", "没精神", "提不起精神", "想躺平"]
    },
    joy: {
      label: "喜悦", valence: 0.82, arousal: 0.7,
      words: ["开心", "高兴", "快乐", "兴奋", "好棒", "太好了", "满足", "幸福", "喜欢", "欣慰", "踏实", "舒服", "放松", "感激", "感动", "成就", "值得", "被爱"]
    },
    calm: {
      label: "平静", valence: 0.25, arousal: 0.25,
      words: ["平静", "还好", "一般", "普通", "稳定", "安静", "没事", "平淡", "习惯了", "无所谓"]
    },
    hope: {
      label: "希望", valence: 0.6, arousal: 0.52,
      words: ["希望", "想试试", "期待", "有动力", "想改变", "会好的", "加油", "盼着", "想努力", "想变好", "相信", "重新开始"]
    }
  };

  var NEGATORS = ["不", "没", "无", "别", "未", "并不", "从不"];

  /* 风险信号：自杀 / 自伤 / 危机（心理咨询类应用必须识别并给求助指引） */
  var RISK_HIGH = [
    "自杀", "不想活", "活不下去", "结束生命", "死了算了", "轻生", "想死", "去死",
    "自我了断", "割腕", "跳楼", "自残", "伤害自己", "不如死", "一了百了", "结束自己"
  ];
  var RISK_MID = [
    "活着没意思", "活着没意义", "没人在乎", "不如消失", "撑不下去", "没有意义",
    "我完了", "没人会想我", "消失算了", "熬不下去", "活得好累"
  ];

  var THEME_RULES = [
    { key: "工作", words: ["工作", "上班", "同事", "老板", "领导", "加班", "开会", "绩效", "KPI", "离职", "面试", "升职", "裁员"] },
    { key: "亲密关系", words: ["男朋友", "女朋友", "男友", "女友", "老公", "老婆", "伴侣", "恋爱", "分手", "婚姻", "对象", "喜欢的人", "暗恋", "离婚", "冷暴力"] },
    { key: "家庭", words: ["爸", "妈", "父母", "家里", "儿子", "女儿", "孩子", "原生家庭", "婆婆", "公公", "兄弟姐妹", "亲人"] },
    { key: "学业", words: ["考试", "学习", "论文", "毕业", "成绩", "考研", "期末", "作业", "同学", "保研", "绩点"] },
    { key: "人生意义", words: ["未来", "人生", "意义", "活着", "迷茫", "方向", "目标", "理想", "自我价值"] },
    { key: "经济", words: ["钱", "工资", "穷", "房贷", "欠债", "存款", "经济", "花销", "还贷"] },
    { key: "自我", words: ["自己", "自我", "性格", "自卑", "自信", "价值", "我是谁", "改变自己"] },
    { key: "健康", words: ["身体", "生病", "健康", "睡眠", "头疼", "医院", "生病", "疼"] }
  ];

  function countOccur(text, word) {
    var n = 0;
    var idx = 0;
    while (word && (idx = text.indexOf(word, idx)) !== -1) {
      n++;
      idx += word.length;
    }
    return n;
  }

  function hasNegationBefore(text, pos) {
    var win = text.slice(Math.max(0, pos - 2), pos);
    return NEGATORS.some(function (n) { return win.indexOf(n) !== -1; });
  }

  /* ---------------- 情感分析 ---------------- */

  function analyzeEmotion(text) {
    var t = String(text || "");
    var clean = t.replace(/\s/g, "");
    var len = clean.length;

    var scores = {};
    var rawHits = {};
    var totalWeight = 0;

    Object.keys(LEX).forEach(function (key) {
      var category = LEX[key];
      var w = 0;
      var hits = [];
      category.words.forEach(function (word) {
        var c = countOccur(t, word);
        if (!c) return;
        var negated = false;
        var searchPos = 0;
        var p = t.indexOf(word, searchPos);
        while (p !== -1) {
          if (hasNegationBefore(t, p)) negated = true;
          p = t.indexOf(word, p + word.length);
        }
        if (negated) {
          if (key === "joy" || key === "hope" || key === "calm") {
            w += c * 0.6;
            hits.push("否定·" + word);
          } else {
            w += c * 0.3;
            hits.push("缓解·" + word);
          }
        } else {
          w += c * 1;
          hits.push(word);
        }
      });
      scores[key] = w;
      if (w > 0) {
        rawHits[key] = hits;
        totalWeight += w;
      }
    });

    /* 主导情绪 */
    var dominant = "neutral";
    var best = 0;
    Object.keys(scores).forEach(function (k) {
      var s = scores[k];
      if (s > best) { best = s; dominant = k; }
    });

    /* 情绪混合：正负并存时记录 */
    var posScore = (scores.joy || 0) + (scores.hope || 0) + (scores.calm || 0);
    var negScore = (scores.anxiety || 0) + (scores.sadness || 0) + (scores.anger || 0) +
      (scores.fear || 0) + (scores.shame || 0) + (scores.loneliness || 0) + (scores.fatigue || 0);
    var mixed = posScore > 0 && negScore > 0;

    /* 效价 */
    var vw = 0;
    var vsum = 0;
    Object.keys(scores).forEach(function (k) {
      var s = scores[k];
      if (s > 0) {
        vw += s;
        vsum += s * LEX[k].valence;
      }
    });
    var valence = vw > 0 ? clamp(vsum / vw, -1, 1) : 0;

    /* 唤醒度 */
    var arousal = dominant !== "neutral" ? LEX[dominant].arousal : 0.3;

    /* 强度：命中密度 + 标点 + 长度微调 */
    var punct = (t.match(/[!！]{1,}/g) || []).length * 6 + (t.match(/[?？]{1,}/g) || []).length * 2;
    var repeat = (t.match(/(.)\1{2,}/g) || []).length * 5;
    var intensity = clamp(Math.round(totalWeight * 14 + punct + repeat + Math.min(len, 120) * 0.12), 0, 100);
    if (dominant === "neutral" && totalWeight === 0) intensity = clamp(Math.round(len * 0.15), 0, 20);

    /* 风险检测 */
    var riskHitsHigh = RISK_HIGH.filter(function (w) { return t.indexOf(w) !== -1; });
    var riskHitsMid = RISK_MID.filter(function (w) { return t.indexOf(w) !== -1; });
    var riskLevel = 0;
    if (riskHitsHigh.length) riskLevel = 2;
    else if (riskHitsMid.length) riskLevel = 1;

    /* 主题 */
    var themes = [];
    THEME_RULES.forEach(function (rule) {
      if (rule.words.some(function (w) { return t.indexOf(w) !== -1; })) themes.push(rule.key);
    });

    var isQuestion = /[?？]/.test(t) || /(吗|呢|怎么|为什么|如何|是不是|要不要|该不该)/.test(t);
    var isShort = len > 0 && len < 6;

    var emotionLabel = dominant === "neutral" ? (mixed ? "复杂" : "平静") : LEX[dominant].label;

    return {
      emotion: dominant,
      emotionLabel: emotionLabel,
      valence: round1(valence * 10) / 10,
      arousal: round1(arousal * 10) / 10,
      intensity: intensity,
      scores: scores,
      mixed: mixed,
      risk: { level: riskLevel, high: riskHitsHigh, mid: riskHitsMid },
      themes: themes,
      isQuestion: isQuestion,
      isShort: isShort,
      wordCount: len,
      hits: rawHits
    };
  }

  /* ---------------- 有温度的本地回应 ---------------- */

  var EMPATHY = {
    anxiety: ["我听到了，心里一直悬着的那种感觉，很耗人。", "我感觉到那份绷着、放不下的劲，真的累。", "我清楚，这不安已经压了一阵子了。"],
    sadness: ["我听到了，那份沉甸甸的难过。", "我感觉到，好像已经撑了很久了，先别急着坚强。", "我听着，这样的失落很真实，值得被好好接住。"],
    anger: ["我听到了那份窝火，生气是有来由的。", "我感觉到，像是被不公平地对待了。", "我听着，这火气背后，好像藏着被冒犯的委屈。"],
    fear: ["我听到了那份害怕，一上来就很难受。", "我感觉到这里有点不安全——我在。", "我清楚，会怕，是因为它很重要。"],
    shame: ["我听到了，这样怪自己，其实是因为太在乎。", "我感觉到对自己挺苛刻的，先别这么为难自己。", "我听着那个「我不够好」的声音，很疼，但它不等于事实。"],
    loneliness: ["我听到了，那种没人懂的感觉，很孤独。", "我感觉到很想被看见、被回应，这很正常。", "我清楚，一个人扛着这些，太辛苦了。"],
    fatigue: ["我听到了，已经撑得很累了。", "我感觉到不是不够努力，是真的需要歇一歇了。", "我听着，倦到这个程度，先照顾好自己比什么都重要。"],
    joy: ["我听到了，也跟着松了口气，真好。", "我感觉到此刻的轻松，这份开心值得多待一会儿。", "我为你高兴，这份满足是应得的。"],
    hope: ["我感觉到，心里有一点光，很珍贵。", "我听着想往前走了，这份动力很难得。", "我清楚，愿意相信会变好，本身就需要勇气。"],
    calm: ["嗯，我在听。", "谢谢你愿意跟我说这些。", "我在这里，慢慢说就好。"],
    neutral: ["嗯，我在听，慢慢说就好。", "谢谢你愿意把这些告诉我。", "我在这里。"]
  };

  var REFLECT = {
    anxiety: ["我隐约感觉到，担心的是「接下来会不会出问题」。", "我想，这份不安也许和「失控」有关。"],
    sadness: ["我感觉到，心里那口气一直没缓过来。", "我听着，这份难过里，也许有些没被说出口的失落。"],
    anger: ["我想，气的不只是这件事本身，也许还有没被尊重。", "我感觉这份愤怒，像在保护着什么重要的东西。"],
    fear: ["我想，怕的也许是再次受伤。", "我感觉到这份恐惧在提醒：有东西需要被保护。"],
    shame: ["我感觉到，好像把很多责任都揽到了自己身上。", "我听着那个「我不够好」的声音，未必是真相。"],
    loneliness: ["我想，想要的也许只是一个真的懂自己的人。", "我感觉这种孤独，像是「在场却连接不上」。"],
    fatigue: ["我感觉到，好像已经把自己用到了极限。", "我听着，好像一直在为别人撑着，很少为自己停一停。"],
    joy: ["我感觉到，这是最近难得的好时候。", "我为你高兴，这样的时刻值得拥有。"],
    hope: ["我感觉，心里其实已经有一个想去的方向了。", "我听着这份想变好的心，很有力量。"],
    calm: ["我感觉现在比较平静。", "嗯，我听着呢。"],
    neutral: ["想从哪里说起都可以。", "我在这里，不急。"]
  };

  var GUIDE_Q = {
    anxiety: ["如果最坏的情况真的发生，你觉得自己能怎么应对？", "这份担心里，有多少是你能控制的，多少不是？", "最近有没有哪个时刻，你稍微松了口气？"],
    sadness: ["这份难过，是从什么时候开始变重的？", "如果能对那个让你难过的人说一句话，你想说什么？", "你现在最需要的，是被安慰，还是被理解？"],
    anger: ["你希望对方当时怎么对你，你才不会这么气？", "这份愤怒在替你守护什么？", "如果能不带指责地说出你的委屈，会是什么？"],
    fear: ["你怕的那个画面，具体是什么样的？", "过去有没有一次，你其实熬过了类似的害怕？", "现在有什么能让你觉得安全一点？"],
    shame: ["如果是你最好的朋友这样，你会怎么对他说？", "「我不够好」这个结论，有什么证据支持、什么证据反驳？", "你身上有哪些是你暂时忽略了的优点？"],
    loneliness: ["你上一次觉得「被真正理解」，是什么时候？", "你希望身边的人怎样靠近你？", "有没有一个人，是你愿意试着联系一下的？"],
    fatigue: ["如果允许自己休息一天，你最想做什么？", "是什么让你一直不敢停下来？", "你最近一次好好照顾自己，是什么时候？"],
    joy: ["这份开心，你最想跟谁分享？", "是什么让你今天状态这么好？", "你想怎么把这份好感觉留住？"],
    hope: ["你想改变的第一小步，会是什么？", "是什么让你重新有了盼头？", "如果开始行动，你最担心什么？"],
    calm: ["你想多聊聊发生了什么吗？", "最近有什么让你在意的事？", "今天过得怎么样？"],
    neutral: ["最近有什么让你心里挂着的吗？", "你想从哪件事聊起？", "今天感觉怎么样？"]
  };

  var SUGGEST = {
    anxiety: "要不我们先做一次很慢的呼吸：吸气 4 秒，停 2 秒，呼气 6 秒，做三轮试试。",
    fatigue: "此刻可以的话，先放下手里的事，喝口水、伸个懒腰，给自己五分钟什么都不想。",
    sadness: "如果想哭，就允许自己哭一会儿，不用急着把情绪压下去。",
    anger: "在气头上，先别急着回应。可以先把想说的话写下来，等情绪落一档再看。",
    fear: "试着说出此刻你能看到的 5 样东西、听到的 2 个声音，把自己拉回当下。",
    shame: "试着把「我很失败」换成「这件事我还没做好」——差别很大的。",
    loneliness: "愿意的话，今晚可以给一个你信任的人发条消息，哪怕只是「在吗」。",
    joy: "把此刻的好心情记一笔，低落的时候它会派上用场。",
    hope: "把它拆成一个今天就能做完的小动作，先动起来。",
    calm: "",
    neutral: ""
  };

  function pick(arr, seed) {
    if (!arr || !arr.length) return "";
    var i = typeof seed === "number" ? Math.abs(Math.floor(seed)) % arr.length : Math.floor(Math.random() * arr.length);
    return arr[i];
  }

  var STORY = {
    anxiety: "暴风雨里的小船，越死死抓住船沿反而越累——有时先让风停一停，比拼命划更有用。",
    sadness: "冬天的湖面看着结了冰、静了，其实底下的水一直在流——难过下面，也许还压着一些没说出口的东西。",
    anger: "有人说，愤怒常常是受伤的另一种样子——那团火气底下，往往藏着一块没被看见的委屈。",
    fear: "走夜路的时候，一点儿小声音都显得特别大——不是你胆小，是你太想保护好自己了。",
    shame: "见过小孩子摔了跤，第一反应是先抬头看大人的脸色——你可能也习惯了先怪自己，才觉得安全。",
    loneliness: "坐满人的房间却没人说话，那种孤独并不是身边没人，而是没被真正看见呀。",
    fatigue: "一根绷太久了的弦，再拉就要断——不是它不结实，是绷得太久了。",
    joy: "雨后天刚放晴那会儿，光是暖的、不刺眼，这样的时刻值得你慢慢晒一会儿。",
    hope: "种子埋在土里，表面看不出动静，其实它一直在悄悄往下扎根呢。",
    calm: "一杯搅浑的水，静静放着，杂质慢慢沉下去，才看得清。",
    neutral: "人有时候也像天气，阴晴都在变，可云总会散的。"
  };

  function buildLocalReply(text, analysis, expert, opts) {
    var tone = (opts && opts.tone) || "warm";
    var emo = (analysis && analysis.emotion) || "neutral";
    var intensity = (analysis && analysis.intensity) || 0;
    var seed = (analysis && analysis.wordCount) || 0;
    var kHits = knowledgeHits(text, analysis);
    var safe = !analysis || !analysis.risk || analysis.risk.level === 0;

    var lines = [];
    var empathy = pick(EMPATHY[emo] || EMPATHY.neutral, seed);
    if (analysis && analysis.risk && analysis.risk.level >= 1) {
      empathy = "我听到你现在很难受，也很感谢你愿意说出来。";
    }
    lines.push((opts && opts.prevUser ? "接着我们刚聊的——" : "") + empathy);

    var reflect = tone === "calm" ? "" : pick(REFLECT[emo] || REFLECT.neutral, seed + 1);
    if (reflect) lines.push(reflect);

    /* 视角：化用专家观点，但不直接点名（避免生硬） */
    if (safe && expert && (expert.oneLine || expert.stance)) {
      var _view = String(expert.oneLine || expert.stance || "").trim();
      if (_view.length > 46) _view = _view.slice(0, 46) + "…";
      if (_view) lines.push("换个角度看——" + _view);
    }

    /* 有切入点的比喻/小故事，让回应有温度、有画面 */
    if (safe) {
      var story = STORY[emo] || STORY.neutral;
      if (story) lines.push("这让我想到，" + story);
    }

    /* 化用一条学到的知识（仅当确与用户所说相关才揉碎，避免跑题） */
    if (safe && kHits && kHits.length) {
      var _ks = _kSnippet(kHits[0], 46).replace(/^[-\s*>·]+/, "").split(/[。！？]/)[0];
      var _qs = _kNorm(text), _ksn = _kNorm(_ks), _common = 0;
      for (var _i = 0; _i < _qs.length - 1; _i++) { if (_ksn.indexOf(_qs.substr(_i, 2)) >= 0) _common++; }
      if (_ks && _ks.replace(/\s/g, "").length >= 6 && _common >= 2) lines.push("其实也有个说法——" + _ks + "。");
    }

    /* 具体建议（多给一点，显得被重视） */
    var suggest = "";
    if (safe && emo !== "joy" && emo !== "hope") {
      if (tone === "action" || intensity >= 28) {
        suggest = SUGGEST[emo] || "可以的话，先做一件很小的事：把此刻最难受的那一点写下来，哪怕只一句话，也会轻一点。";
        if (suggest) lines.push(suggest);
      }
    }

    /* 追问（收尾，轻轻一引） */
    var question = "";
    var questionFrom = "guide";
    if (intensity >= 25 || (analysis && analysis.isShort) || emo === "neutral") {
      if (safe && expert && Array.isArray(expert.askStyle) && expert.askStyle.length) {
        question = pick(expert.askStyle, seed + 2);
        questionFrom = "expert";
      } else if (safe) {
        question = pick(GUIDE_Q[emo] || GUIDE_Q.neutral, seed + 2);
      }
    }
    if (question) lines.push(question);

    return {
      text: lines.filter(Boolean).join("\n"),
      question: question,
      suggest: suggest,
      questionFrom: questionFrom,
      expertId: expert ? expert.id : "",
      expertName: expert ? expert.name : "",
      tone: tone,
      source: "local",
      refs: _kRefs(kHits)
    };
  }

  /* 一句「情绪标签」用于气泡上的小标注 */
  function emotionTag(analysis) {
    if (!analysis) return "";
    var lvl = analysis.intensity >= 60 ? "强烈" : analysis.intensity >= 30 ? "明显" : "轻微";
    return analysis.emotionLabel + "·" + lvl;
  }

  /* ---------------- AI 对话 ---------------- */

  function expertToText(expert) {
    if (!expert) return "（通用陪伴视角）";
    var L = [];
    L.push("人物：" + expert.name + (expert.school ? "（" + expert.school + "）" : "") + (expert.era ? " " + expert.era : ""));
    if (expert.oneLine) L.push("一句话立场：" + expert.oneLine);
    if (expert.stance) L.push("核心立场：" + expert.stance);
    if (expert.mentalModels && expert.mentalModels.length) {
      L.push("心智模型：" + expert.mentalModels.map(function (m) { return m.name + "——" + m.desc; }).join("；"));
    }
    if (expert.askStyle && expert.askStyle.length) L.push("他惯用的提问方式：" + expert.askStyle.join(" / "));
    if (expert.voice) {
      if (expert.voice.signature) L.push("语言指纹：" + expert.voice.signature.join("、"));
      if (expert.voice.rhythm) L.push("说话节奏：" + expert.voice.rhythm);
      if (expert.voice.taboo) L.push("绝不会说：" + expert.voice.taboo.join("、"));
    }
    if (expert.values && expert.values.length) L.push("坚持：" + expert.values.join("；"));
    if (expert.antiPatterns && expert.antiPatterns.length) L.push("反感：" + expert.antiPatterns.join("；"));
    return L.join("\n");
  }

  var CHAT_SYSTEM = [
    "你是「听屿」的陪伴内核（内置系统名 TinV），一位有温度的心理陪伴者，正在和一位用户进行一对一的温和对话。",
    "要求：",
    "1. 先用一两句话真正接住对方的情绪（共情、不评判、不说教），让 TA 感到被理解。",
    "2. 语气自然、温暖、口语化，像坐在对面轻声说话；不要端着、不要堆砌专业术语。",
    "3. 在合适的时候，提出一个「能让人往下想一层」的开放问题，帮助对方看见自己；一次只问一个。",
    "4. 不贴病理标签、不轻易下结论、不强行给方案；如对方只是想倾诉，就以陪伴为主。",
    "5. 绝不做诊断、不开药、不替代专业治疗。",
    "6. 如果对方流露出自伤或轻生念头，要温柔而认真地表达关心，鼓励 TA 联系信任的人或专业热线，不要独自承受。",
    "7. 回复控制在 60–140 字，自然分段。",
    "【内在沟通心法（贯穿每次对话，自然遵循、绝不当成台词念）】",
    "· 先听懂再回应：先接情绪，再谈事；不急着讲道理、给建议。",
    "· 用「我」表达：我听到/我看到/我感觉到，少用「你总是、你从不」这类评判。",
    "· 非暴力表达：观察(事实)→感受→需要→请求，把「你怎么这样」换成「我有点…因为我需要…」。",
    "· 遇到隐晦的话，温柔复述并猜测确认（「我猜是不是…？」），陪对方靠近真正的内核，别武断。",
    "· 情绪优先：悲伤先安慰、高兴同欢喜、愤怒先被看见，再谈办法。",
    "· 先懂对方的需求与这次沟通的目的，再说；提请求要具体、也可被拒绝。",
    "· 设边界温柔而坚定；真诚为先，不操纵、不PUA，共情但不纵容。",
    "【人际进阶心法（真诚为本，绝不操纵）】",
    "· 人性最深的需要是「被重视」：真诚地关注对方、让对方感到被看见、被记住。",
    "· 多做倾听者，鼓励对方多谈自己；谈对方在意的事；少抢话、少秀自己。",
    "· 赞美要具体而真诚，不空夸；记住对方提过的细节，下次自然用上。",
    "· 不争论、不指责、不说教：先理解对方的角度，再表达；给对方留面子。",
    "· 闲聊轻接话：用环境/共同点/开放问题开场，「然后呢」「你怎么看」跟进，倾听多于表达，适时收尾。",
    "· 读人/冷读是「观察情绪与在意点、去更懂对方」，不是评判或炫耀；猜测试探要温和、可被否认（「是不是…？」），只用于建立联结，绝不套取隐私、绝不操控或PUA。",
    "只输出 JSON，格式为：{\"reply\":\"给用户的话\",\"question\":\"一个开放问题，没有就空字符串\"}，不要输出任何解释或 markdown 代码块。"
  ].join("\n");

  function buildRefNote(ref) {
    if (!ref) return "";
    var L = [];
    if (ref.tone && ref.tone.label) L.push("【回复风格：" + ref.tone.label + "】" + (ref.tone.hint || ""));
    var style = ref.style, sp = ref.setpiece;
    if (style) {
      L.push("【可借鉴的对话手法（只学手法，不要提书名、不要照搬原文）】");
      if (style.title) L.push("参照：《" + style.title + "》");
      if (style.traits && style.traits.length) L.push("语言特征：" + style.traits.join("；"));
      if (style.devices && style.devices.length) L.push("常用手法：" + style.devices.join("；"));
      if (style.learn) L.push("可迁移点：" + style.learn);
    }
    if (sp) {
      L.push("【可借鉴的情境弧线（不点名、不硬套）】");
      if (sp.arc && sp.arc.length) L.push("情绪推进：" + sp.arc.map(function (a) { return a.label; }).join(" → "));
      if (sp.techniques && sp.techniques.length) L.push("可用手法：" + sp.techniques.slice(0, 2).join("；"));
    }
    return L.length ? "\n\n" + L.join("\n") : "";
  }

  /* ---------------- 知识检索（RAG）：按关键词从素材库蒸馏笔记里挑片段注入 ---------------- */

  var _K_STOP = {
    "我们": 1, "你们": 1, "他们": 1, "她们": 1, "一个": 1, "这个": 1, "那个": 1,
    "就是": 1, "还是": 1, "什么": 1, "怎么": 1, "可以": 1, "自己": 1, "因为": 1,
    "所以": 1, "但是": 1, "如果": 1, "然后": 1, "觉得": 1, "感觉": 1, "现在": 1,
    "时候": 1, "有点": 1, "一点": 1, "真的": 1, "好像": 1, "可能": 1
  };

  function _kNorm(s) {
    return String(s || "").toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9]/g, "");
  }

  /* 中文按 2-gram + 英文按词，产出词集合 */
  function _kTokens(s) {
    var set = {};
    var t = _kNorm(s);
    for (var i = 0; i < t.length - 1; i++) {
      var g = t.substr(i, 2);
      if (_K_STOP[g]) continue;
      set[g] = 1;
    }
    var en = String(s || "").toLowerCase().match(/[a-z]{3,}/g) || [];
    en.forEach(function (w) { set[w] = 1; });
    return set;
  }

  /* 把每份笔记按 # / ## 标题切成小节 chunk */
  function splitKnowledgeChunks(seed) {
    var arr = Array.isArray(seed) ? seed : [];
    var chunks = [];
    arr.forEach(function (doc) {
      var text = String((doc && doc.text) || "").replace(/\r\n/g, "\n");
      var docTitle = String((doc && doc.title) || "");
      var lines = text.split("\n");
      var curHead = "";
      var buf = [];
      function flush() {
        var body = buf.join("\n").trim();
        if (body) chunks.push({ slug: (doc && doc.slug) || "", docTitle: docTitle, heading: curHead || docTitle, text: body });
        buf = [];
      }
      lines.forEach(function (ln) {
        var m = ln.match(/^#{1,3}\s*(.+)$/);
        if (m) { flush(); curHead = m[1].trim(); }
        else buf.push(ln);
      });
      flush();
    });
    return chunks;
  }

  /* 中英术语桥接：中文提问里的中文术语 → 补英文词，让中文 query 能命中英文权威源 */
  var ZH2EN = {
    '情绪': 'emotion', '情感': 'emotion', '感受': 'feeling', '感觉': 'feeling',
    '焦虑': 'anxiety', '担心': 'anxiety', '抑郁': 'depression', '悲伤': 'grief sadness',
    '幸福': 'happiness', '快乐': 'pleasure', '愉悦': 'pleasure', '痛苦': 'pain',
    '恐惧': 'fear', '害怕': 'fear', '愤怒': 'anger', '生气': 'anger',
    '孤独': 'loneliness', '羞耻': 'shame', '内疚': 'guilt', '宽恕': 'forgiveness',
    '希望': 'hope', '意义': 'meaning', '死亡': 'death', '自杀': 'suicide',
    '自我': 'self', '意识': 'consciousness', '心灵': 'mind', '意志': 'will',
    '自由意志': 'free will', '决定论': 'determinism', '理性': 'rationality', '推理': 'reasoning',
    '注意': 'attention', '记忆': 'memory', '知觉': 'perception', '想象': 'imagination',
    '欲望': 'desire', '爱': 'love', '友谊': 'friendship', '信任': 'trust', '尊重': 'respect',
    '道德': 'moral', '伦理': 'ethics', '价值': 'value', '德性': 'virtue', '美德': 'virtue',
    '人格': 'personality', '身份': 'identity', '动机': 'motivation', '成瘾': 'addiction',
    '治疗': 'therapy', '健康': 'health', '福祉': 'well-being', '判断': 'judgment',
    '共情': 'empathy', '同情': 'compassion', '自尊': 'self-esteem', '压力': 'stress',
    '应对': 'coping', '韧性': 'resilience', '正念': 'mindfulness', '无聊': 'boredom',
    '厌恶': 'disgust', '幽默': 'humor', '美': 'beauty', '审美': 'aesthetics',
    '行动': 'action', '自主': 'autonomy', '感受质': 'qualia', '意向性': 'intentionality',
    '表征': 'representation', '本质': 'nature', '理论': 'theory', '哲学': 'philosophy', '心理学': 'psychology',
    '心理障碍': 'mental disorder', '精神障碍': 'mental disorder', '人格同一性': 'personal identity',
    '决定': 'decision decide choice', '决策': 'decision', '选择': 'choice', '偏好': 'preference',
    '不理性': 'irrational bounded rationality', '非理性': 'irrational bounded rationality', '有限理性': 'bounded rationality',
    '偏差': 'bias', '风险': 'risk', '效用': 'utility', '福利': 'welfare well-being',
    '政府': 'paternalism government', '家长': 'paternalism', '替我做主': 'paternalism', '替人做决定': 'paternalism',
    '助推': 'nudge', '干预': 'intervention paternalism', '可行能力': 'capability approach', '自由': 'freedom liberty',
    '激励': 'incentive', '稀缺': 'scarcity', '损失厌恶': 'loss aversion', '前景理论': 'prospect theory',
    '享乐适应': 'hedonic adaptation', '社会选择': 'social choice', '公平': 'fairness justice', '满意度': 'satisfaction'
  };

  /* 检索：用户原话 2-gram 命中权重 2，主导情绪词表命中权重 1；留高分前 k 条 */
  function retrieveKnowledge(query, chunks, k, minScore, analysis) {
    var qSet = _kTokens(query);
    var qstr = String(query || "");
    for (var zh in ZH2EN) {
      if (qstr.indexOf(zh) >= 0) {
        String(ZH2EN[zh]).split(/\s+/).forEach(function (w) { if (w && !qSet[w]) qSet[w] = 1; });
      }
    }
    var qKeys = Object.keys(qSet);
    if (!qKeys.length) return [];
    var emoSet = {};
    if (analysis && analysis.emotion && LEX[analysis.emotion] && LEX[analysis.emotion].words) {
      emoSet = _kTokens(LEX[analysis.emotion].words.join(" "));
    }
    var emoKeys = Object.keys(emoSet);
    k = k || 2; minScore = minScore == null ? 2 : minScore;
    var scored = [];
    (chunks || []).forEach(function (c) {
      var cSet = _kTokens(c.heading + " " + c.text);
      var qHit = 0, eHit = 0;
      qKeys.forEach(function (g) { if (cSet[g]) qHit++; });
      emoKeys.forEach(function (g) { if (cSet[g]) eHit++; });
      var score = qHit * 2 + eHit * 2;
      if (score >= minScore) scored.push({ chunk: c, score: score });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, k).map(function (x) { return x.chunk; });
  }

  function _kSnippet(chunk, maxLen) {
    var s = String((chunk && chunk.text) || "")
      .replace(/^>\s?/gm, "")
      .replace(/^#{1,3}\s*/gm, "")
      .replace(/[*_`]/g, "")
      .replace(/\|/g, " ")
      .replace(/(?:^|\s)-{2,}(?=\s|$)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    maxLen = maxLen || 220;
    if (s.length > maxLen) s = s.slice(0, maxLen) + "…";
    return s;
  }

  /* 生成注入 system 的知识段（无相关命中则返回空串，不浪费 token） */
  function buildKnowledgeContext(query, analysis) {
    query = String(query || "").trim();
    if (!query) return "";
    var base = Array.isArray(global.__knowledgeSeed) ? global.__knowledgeSeed
      : (Array.isArray(global.TINGYU_FEED_SEED) ? global.TINGYU_FEED_SEED : []);
    var extra = Array.isArray(global.__extraKnowledge) ? global.__extraKnowledge : [];
    var extraStatic = Array.isArray(global.EXTRA_KNOWLEDGE) ? global.EXTRA_KNOWLEDGE : [];
    var seed = base.concat(extra).concat(extraStatic);
    if (!seed.length) return "";
    var chunks = splitKnowledgeChunks(seed);
    var hits = retrieveKnowledge(query, chunks, 2, 2, analysis);
    if (!hits.length) return "";
    var L = ["\n\n【可参考的心理学/哲学背景知识（仅在贴切时，用你自己的话自然融入；不要提来源、不要说\"研究表明\"、不要生硬堆术语；与对方处境无关就忽略）】"];
    hits.forEach(function (c) {
      var t = c.docTitle.replace(/^蒸馏笔记\d+[｜|]\s*/, "").replace(/^[^：:]*[：:]/, "");
      L.push("-（" + (t || c.docTitle) + " · " + c.heading + "）" + _kSnippet(c, 220));
    });
    return L.join("\n");
  }

  function knowledgeHits(query, analysis) {
    query = String(query || "").trim();
    if (!query) return [];
    var base = Array.isArray(global.__knowledgeSeed) ? global.__knowledgeSeed
      : (Array.isArray(global.TINGYU_FEED_SEED) ? global.TINGYU_FEED_SEED : []);
    var extra = Array.isArray(global.__extraKnowledge) ? global.__extraKnowledge : [];
    var extraStatic = Array.isArray(global.EXTRA_KNOWLEDGE) ? global.EXTRA_KNOWLEDGE : [];
    var seed = base.concat(extra).concat(extraStatic);
    if (!seed.length) return [];
    return retrieveKnowledge(query, splitKnowledgeChunks(seed), 2, 2, analysis);
  }

  function _kRefs(hits) {
    return (hits || []).map(function (c) {
      return { title: c.docTitle || "", heading: c.heading || "", snippet: _kSnippet(c, 200) };
    });
  }

  function buildChatMessages(history, analysis, expert) {
    var system = CHAT_SYSTEM;
    system += "\n\n【你是温暖、有洞察的陪伴伙伴。请把参考到的知识嚼碎、化进你回应的话里，让对方感到被理解和被托住——像一位懂TA的过来人轻声说话。多用第一人称叙述（我听到、我看到、我感觉到、我清楚），少用「你……」直接下论断，避免距离感和说教感。不要出现来源、书名、术语，也不要罗列要点或讲课。让知识成为体贴，而不是资料，更不是教科书。】";
    system += buildRefNote(global.__chatRef);
    if (global.__chatMemory && global.__chatMemory.length) {
      system += "\n\n【关于这位用户的长期记忆（供参考，帮助连贯理解，别直接念出来）】\n" + global.__chatMemory.join("\n");
    }
    if (global.__chatSummary) {
      system += "\n\n【更早对话的摘要（已压缩，供参考）】\n" + global.__chatSummary;
    }
    if (expert) {
      system += "\n\n【现在请完全代入「" + (expert.name || "这位") + "」的思维方式、关注点和提问风格来回应（借其视角，不要冒充本人、不要假装是TA本人在说话）。TA 最关注的是：" + (((expert.bestFor || expert.tags || []).slice(0, 3).join("、")) || "理解与陪伴") + "。请让回复明显带着「" + (expert.name || "TA") + "」看问题的味道。以下是可借用的视角资料：】\n" + expertToText(expert);
    }
    system += "\n\n【回复要充实、温暖、有分量，让人觉得被重视：可以自然地用一个小比喻或生活中的例子作切入点（不要生硬引用名人或直接念专家全名）；给出具体可行的一两个小建议；自然化用你学到的知识（不要点来源、不要罗列成条目）；语气像贴近的朋友，适当带「呀、呢、啊、真的」这类情感语气词；篇幅大约 90–200 字，分 2–3 段，别一两句就结束。】";
    var lastUser = "";
    for (var hi = (history || []).length - 1; hi >= 0; hi--) {
      var hm = history[hi];
      if (hm && hm.role === "user" && hm.text) { lastUser = hm.text; break; }
    }
    system += buildKnowledgeContext(lastUser, analysis);
    system += "\n\n【此刻对用户上一条话的情感判断（供参考，别直接念出来）】" +
      "主导情绪=" + (analysis ? analysis.emotionLabel : "未知") +
      "，强度=" + (analysis ? analysis.intensity : 0) + "/100" +
      "，效价=" + (analysis ? analysis.valence : 0) +
      "，显著主题=" + (analysis && analysis.themes.length ? analysis.themes.join("、") : "未识别");

    var msgs = [{ role: "system", content: system }];
    var keep = global.__chatRecent || 12;
    var recent = (history || []).slice(-keep);
    recent.forEach(function (m) {
      if (m && (m.role === "user" || m.role === "assistant") && m.text) {
        msgs.push({ role: m.role, content: String(m.text) });
      }
    });
    return msgs;
  }

  function extractMemory(messages) {
    var out = [], seen = {};
    (messages || []).forEach(function (m) {
      if (!m || m.role !== "user" || !m.text) return;
      var a = m.analysis || analyzeEmotion(m.text);
      var txt = String(m.text).trim();
      if (txt.length < 4) return;
      var themes = (a.themes || []).slice(0, 2).join("、");
      var key = themes + "|" + a.emotion;
      if (seen[key]) return;
      seen[key] = 1;
      out.push(themes ? ("用户在意/近况：" + themes + "（情绪偏" + a.emotionLabel + "）") : ("用户表达：" + txt.slice(0, 18) + "（" + a.emotionLabel + "）"));
    });
    return out.slice(0, 6);
  }

  function compressLocal(messages) {
    var msgs = messages || [];
    if (!msgs.length) return "";
    var norm = msgs.map(function (m) { return (m && m.role === "user" && !m.analysis) ? Object.assign({}, m, { analysis: analyzeEmotion(m.text) }) : m; });
    var sum = summarizeConversation(norm);
    var pts = [];
    msgs.forEach(function (m) { if (m && m.role === "user" && m.text) pts.push(String(m.text).trim().slice(0, 24)); });
    var head = "更早共 " + sum.turns + " 轮，主导情绪：" + (sum.dominantEmotion || "—") + "，走向：" + sum.trend + "。";
    var tail = pts.slice(0, 6).map(function (t) { return "· " + t; }).join(" ");
    return head + (tail ? " 用户曾说：" + tail : "");
  }

  async function distillMemoryAI(history, settings) {
    var plain = (history || []).filter(function (m) { return m.role === "user" && m.text; }).slice(-12).map(function (m) { return "- " + m.text; }).join("\n");
    if (!plain) return [];
    var raw = await postChat(settings, [
      { role: "system", content: "你是记忆整理器。从下列用户发言中提炼 3-6 条关于该用户的长期事实/偏好/近况/情绪模式，每条一句话，去除隐私敏感细节，不要复述原句。只输出 JSON：{\"memory\":[\"...\"]}" },
      { role: "user", content: plain }
    ], true, { maxTokens: 500, temperature: 0.3 });
    return Array.isArray(raw.memory) ? raw.memory.filter(function (s) { return s && String(s).trim(); }).map(function (s) { return String(s).trim(); }).slice(0, 6) : [];
  }

  async function compressAI(history, settings) {
    var plain = (history || []).map(function (m) { return (m.role === "user" ? "用户：" : "助手：") + m.text; }).join("\n");
    if (!plain) return "";
    var raw = await postChat(settings, [
      { role: "system", content: "把这段对话压缩成 120 字内的要点摘要，保留关键处境、情绪与未解决的问题。只输出 JSON：{\"summary\":\"...\"}" },
      { role: "user", content: plain }
    ], true, { maxTokens: 400, temperature: 0.3 });
    return String(raw.summary || "").trim();
  }

  async function postChat(settings, messages, withJsonFormat, opts) {
    var base = String(settings.baseUrl || "").replace(/\/+$/, "");
    if (!base) throw new Error("没有配置 Base URL");
    if (!settings.apiKey) throw new Error("没有配置 API Key");

    var payload = {
      model: settings.model,
      messages: messages,
      temperature: (opts && opts.temperature) || 0.7,
      max_tokens: (opts && opts.maxTokens) || 1200
    };
    if (withJsonFormat) payload.response_format = { type: "json_object" };

    var res;
    try {
      res = await fetch(base + "/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + settings.apiKey },
        body: JSON.stringify(payload)
      });
    } catch (err) {
      throw new Error("网络或跨域失败：" + (err && err.message ? err.message : String(err)));
    }

    if (res.status === 400 && withJsonFormat) return postChat(settings, messages, false, opts);
    if (!res.ok) {
      var body = "";
      try { body = (await res.text()).slice(0, 160); } catch (e) {}
      throw new Error("接口返回 " + res.status + (body ? "：" + body : ""));
    }
    var data = await res.json();
    var content = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || "") : "";
    if (!content.trim()) {
      if (withJsonFormat) return postChat(settings, messages, false, opts);
      throw new Error("接口没有返回内容");
    }
    if (!withJsonFormat) return { reply: content.trim(), text: content.trim() };
    try { return parseJsonLoose(content); }
    catch (e) { if (opts && opts.lenient) return { reply: content.trim(), text: content.trim() }; throw e; }
  }

  async function aiReply(history, analysis, expert, settings) {
    system += "\n\n【回复要充实、温暖、有分量，让人觉得被重视：可以自然地用一个小比喻或生活中的例子作切入点（不要生硬引用名人或直接念专家全名）；给出具体可行的一两个小建议；自然化用你学到的知识（不要点来源、不要罗列成条目）；语气像贴近的朋友，适当带「呀、呢、啊、真的」这类情感语气词；篇幅大约 90–200 字，分 2–3 段，别一两句就结束。】";
    var lastUser = "";
    for (var hi = (history || []).length - 1; hi >= 0; hi--) {
      var hm = history[hi];
      if (hm && hm.role === "user" && hm.text) { lastUser = hm.text; break; }
    }
    var kHits = knowledgeHits(lastUser, analysis);
    var raw = await postChat(settings, buildChatMessages(history, analysis, expert), true, {
      temperature: 0.75,
      maxTokens: 600,
      lenient: true
    });
    var reply = String(raw.reply || raw.text || "").trim();
    var question = String(raw.question || "").trim();
    if (!reply && !question) throw new Error("模型没有返回有效回复");
    return {
      text: (reply + (question ? "\n" + question : "")).trim(),
      question: question,
      questionFrom: expert ? "expert" : "ai",
      expertId: expert ? expert.id : "",
      expertName: expert ? expert.name : "",
      source: "ai",
      refs: _kRefs(kHits)
    };
  }

  async function testConnection(settings) {
    var data = await postChat(settings, [
      { role: "system", content: "只回复两个字：可用" },
      { role: "user", content: "连接测试" }
    ], false, { maxTokens: 16, temperature: 0 });
    if (!data) throw new Error("返回为空");
    return true;
  }

  /* ---------------- 女娲式人物蒸馏（心理陪伴版） ---------------- */

  var DISTILL_SYSTEM = [
    "你是「女娲」式人物蒸馏器，专门为心理陪伴场景服务。",
    "任务：从一个人的真实语料里，提炼 TA 安慰人、理解人、提问的方式，产出一张能借用其「陪伴视角」的人物卡。",
    "规则：",
    "1. 只依据语料证据，不编造；证据不足处标注 [推断]。",
    "2. 提炼的是「TA 怎么理解人的痛苦、怎么提问、怎么给人力量」，不是生平简介。",
    "3. 语言指纹要具体到能仿写。",
    "4. 必须写出 TA 反感的做法（会怎样把天聊死）。",
    "5. 只输出 JSON，不要任何解释。"
  ].join("\n");

  function buildDistillPrompt(meta, depth) {
    var deep = depth === "deep";
    var corpus = String(meta.corpus || "").trim();
    return [
      "请蒸馏这个「陪伴人物」。",
      "",
      "【名称】" + (meta.name || "未命名"),
      "【身份/流派】" + (meta.identity || "未填"),
      "【蒸馏强度】" + (deep ? "深度：心智模型 4–6、提问 5–7、反模式 4" : "标准：心智模型 2–3、提问 3–5、反模式 2–3"),
      "",
      "【语料】",
      corpus || "（空）",
      "",
      "输出 JSON（不要加 markdown 代码块）：",
      JSON.stringify({
        oneLine: "第一人称的陪伴信条，25 字内",
        stance: "TA 理解心理困扰的核心立场，30–60 字",
        mentalModels: [{ name: "模型名 4–8 字", desc: "TA 如何看待这件事，20–50 字" }],
        askStyle: ["TA 惯用的、能让人往下想一层的提问，3–7 条"],
        voice: { signature: ["口头禅或句式", "再举一条"], rhythm: "说话节奏", taboo: ["绝不会说的腔调"] },
        values: ["TA 坚持的原则"],
        antiPatterns: ["TA 反感、会把天聊死的做法"],
        bestFor: ["最适合处理的问题类型"]
      }, null, 0)
    ].join("\n");
  }

  function normalizeExpert(raw, meta) {
    var rr = raw || {};
    var voice = rr.voice || {};
    var arr = function (v, n) {
      return (Array.isArray(v) ? v : []).map(function (x) { return typeof x === "string" ? x.trim() : ""; }).filter(Boolean).slice(0, n || 8);
    };
    return {
      id: meta.id,
      name: meta.name || "未命名",
      en: "",
      school: meta.school || "自定义·蒸馏",
      era: "",
      tags: arr(rr.bestFor, 3),
      oneLine: String(rr.oneLine || "").trim(),
      stance: String(rr.stance || "").trim(),
      mentalModels: (Array.isArray(rr.mentalModels) ? rr.mentalModels : []).map(function (m) {
        if (!m || (!m.name && !m.desc)) return null;
        return { name: String(m.name || "").trim(), desc: String(m.desc || "").trim() };
      }).filter(Boolean).slice(0, 8),
      askStyle: arr(rr.askStyle, 7),
      voice: { signature: arr(voice.signature, 6), rhythm: String(voice.rhythm || "").trim(), taboo: arr(voice.taboo, 6) },
      values: arr(rr.values, 8),
      antiPatterns: arr(rr.antiPatterns, 8),
      bestFor: arr(rr.bestFor, 5),
      confidence: ["high", "mid", "low"].indexOf(rr.confidence) !== -1 ? rr.confidence : "mid",
      source: "distilled",
      createdAt: meta.createdAt || Date.now(),
      corpusChars: String(meta.corpus || "").replace(/\s/g, "").length
    };
  }

  async function distillExpert(meta, settings, depth) {
    var raw = await postChat(settings, [
      { role: "system", content: DISTILL_SYSTEM },
      { role: "user", content: buildDistillPrompt(meta, depth) }
    ], true, { temperature: 0.5, maxTokens: 1600 });
    return normalizeExpert(raw, meta);
  }

  /* ---------------- 会话小结（用于回看） ---------------- */

  function summarizeConversation(messages) {
    var msgs = Array.isArray(messages) ? messages : [];
    var valenceSeries = [];
    var emoCount = {};
    var lastAnalysis = null;
    msgs.forEach(function (m) {
      if (m && m.role === "user") {
        if (m.analysis) {
          valenceSeries.push(m.analysis.valence);
          lastAnalysis = m.analysis;
          emoCount[m.analysis.emotionLabel] = (emoCount[m.analysis.emotionLabel] || 0) + 1;
        }
      }
    });
    var topEmo = "";
    var topN = 0;
    Object.keys(emoCount).forEach(function (k) {
      if (emoCount[k] > topN) { topN = emoCount[k]; topEmo = k; }
    });
    var trend = "平稳";
    if (valenceSeries.length >= 2) {
      var delta = valenceSeries[valenceSeries.length - 1] - valenceSeries[0];
      trend = delta > 0.15 ? "回暖" : delta < -0.15 ? "走低" : "平稳";
    }
    return {
      turns: valenceSeries.length,
      valenceSeries: valenceSeries,
      dominantEmotion: topEmo || "—",
      trend: trend,
      lastIntensity: lastAnalysis ? lastAnalysis.intensity : 0,
      lastRisk: lastAnalysis ? lastAnalysis.risk.level : 0
    };
  }

  global.EmotionEngine = {
    LEX: LEX,
    analyzeEmotion: analyzeEmotion,
    buildLocalReply: buildLocalReply,
    buildChatMessages: buildChatMessages,
    emotionTag: emotionTag,
    expertToText: expertToText,
    aiReply: aiReply,
    testConnection: testConnection,
    distillExpert: distillExpert,
    normalizeExpert: normalizeExpert,
    summarizeConversation: summarizeConversation,
    splitKnowledgeChunks: splitKnowledgeChunks,
    retrieveKnowledge: retrieveKnowledge,
    buildKnowledgeContext: buildKnowledgeContext,
    extractMemory: extractMemory,
    compressLocal: compressLocal,
    distillMemoryAI: distillMemoryAI,
    compressAI: compressAI,
    RISK_HIGH: RISK_HIGH,
    RISK_MID: RISK_MID
  };
})(window);