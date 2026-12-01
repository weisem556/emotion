/* ============================================================
   听屿 TinV · 互动伙伴「小屿」（物理版）
   - 拖拽跟随 + 惯性 + 弹簧回位 + 甩动旋转 + 双击抛起 + 揉捏
   - 点击弹跳、表情、台词气泡、TTS、情绪联动
   - rAF 只在有运动时运行（静止即停，省电）
   ============================================================ */

(function (global) {
  "use strict";

  var LINES = {
    idle: ["嗨，我是小屿。戳我一下试试？", "哼，才不是在等你呢。", "今天也辛苦了。", "摸鱼也要记得喝水。", "再戳，我就要生气啦（才没有）。", "抱一下，充电五分钟。", "你慢慢说，我不着急。"],
    concern: ["我在呢，慢慢说。", "难受的时候，不用逞强。", "先靠我一会儿吧。", "要不要先深呼吸一下？", "你已经很努力了。"],
    happy: ["嘿，你刚刚在发光。", "替你开心！", "这个要记下来～", "我也想笑。", "今天也要这样。"],
    shy: ["别、别一直看啦…", "再戳就要收钱咯。", "我、我才没有脸红。"],
    sleepy: ["呼…让我眯一会儿。", "zzz…", "五分钟，就五分钟。"],
    drag: ["放我下来啦～", "喂喂，晕了晕了。", "我自己会走！", "轻一点，轻一点！"],
    pinch: ["呀，别捏我啦！", "我、我不是橡皮泥…", "再捏就变形了！"]
  };

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  var GREETINGS = {
    morning: [
      "早上好，我是小屿。今天想从哪儿聊起？",
      "早上好，我是小屿。新的一天，有什么想说的吗？",
      "早上好，我是小屿。昨晚睡得还好吗？",
      "早上好，我是小屿。今天醒来，心情怎么样？",
      "早上好呀，我是小屿。今天也不用太赶，先说说你想聊的吧。"
    ],
    noon: [
      "中午好，我是小屿。忙里偷个闲，想聊点什么吗？",
      "中午好，我是小屿。有好好吃饭吗？",
      "中午好，我是小屿。忙到这会儿，累不累？",
      "中午好，我是小屿。今天上午过得怎么样？",
      "中午好，我是小屿。先歇一会儿，也可以跟我聊聊。"
    ],
    afternoon: [
      "下午好，我是小屿。今天过得怎么样？",
      "下午好，我是小屿。这会儿还忙吗？",
      "下午好，我是小屿。有没有什么想和我说的？",
      "下午好，我是小屿。今天到现在，还顺利吗？",
      "下午好，我是小屿。要是有点累了，就先歇一会儿吧。"
    ],
    evening: [
      "晚上好，我是小屿。今天还好吗？",
      "晚上好，我是小屿。忙完一天了吗？",
      "晚上好，我是小屿。今天有什么想聊聊的吗？",
      "晚上好，我是小屿。回到自己这儿了，感觉怎么样？",
      "晚上好，我是小屿。想安静会儿，还是和我聊聊？"
    ],
    night: [
      "夜深了，我是小屿。还睡不着吗？我陪你聊会儿。",
      "夜深了，我是小屿。还醒着的话，聊会儿吗？",
      "夜深了，我是小屿。睡不着的话，我陪你待一会儿。",
      "夜深了，我是小屿。心里有事的话，可以说给我听。",
      "夜深了，我是小屿。今天要是有点累，就先歇一会儿，想说的时候我在。"
    ]
  };
  var GREET_KEY = "tingyu.greet.v1";
  function greetingPool() {
    var h = new Date().getHours();
    var p = h < 6 ? "night" : h < 11 ? "morning" : h < 14 ? "noon" : h < 18 ? "afternoon" : h < 23 ? "evening" : "night";
    return GREETINGS[p];
  }
  function loadGreet() { try { return JSON.parse(global.localStorage.getItem(GREET_KEY)) || {}; } catch (e) { return {}; } }
  function saveGreet(o) { try { global.localStorage.setItem(GREET_KEY, JSON.stringify(o)); } catch (e) {} }
  function resolveGreeting(sid) {
    sid = sid || "default";
    var rec = loadGreet();
    if (rec && rec.sessionId === sid && rec.text) return rec.text;
    var pool = greetingPool();
    var last = rec && rec.text;
    var choices = pool.filter(function (t) { return t !== last; });
    if (!choices.length) choices = pool;
    var text = choices[Math.floor(Math.random() * choices.length)];
    saveGreet({ sessionId: sid, text: text, at: Date.now() });
    return text;
  }

  function duckSvg() {
    return [
      '<svg class="duck" data-mood="idle" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">',
      '<ellipse class="m-ground" cx="110" cy="198" rx="40" ry="8" fill="#000" opacity="0.12"/>',
      '<ellipse class="m-foot m-foot-l" cx="90" cy="188" rx="17" ry="8" fill="#ff9f43"/>',
      '<ellipse class="m-foot m-foot-r" cx="130" cy="188" rx="17" ry="8" fill="#ff9f43"/>',
      '<path class="m-body" d="M110 62 C150 62 170 92 170 128 C170 166 146 192 110 192 C74 192 50 166 50 128 C50 92 70 62 110 62 Z" fill="#fbf9f6"/>',
      '<path d="M62 150 C86 166 134 166 158 150 L154 182 C128 194 92 194 66 182 Z" fill="#6d7c3e"/>',
      '<path d="M110 162 L110 190" stroke="#5a6733" stroke-width="3" opacity="0.5"/>',
      '<path class="m-wing" d="M170 150 q15 -3 17 8 q-13 4 -17 -8 Z" fill="#f1ece6"/>',
      '<path class="m-wing" d="M80 138 q26 -12 58 2" stroke="#efe9e3" stroke-width="13" fill="none" stroke-linecap="round"/>',
      '<path class="m-wing" d="M140 141 q-24 -14 -58 -2" stroke="#fbf9f6" stroke-width="12" fill="none" stroke-linecap="round"/>',
      '<path d="M96 67 q14 10 28 0" stroke="#e6dfd8" stroke-width="3" fill="none"/>',
      '<circle class="m-head" cx="110" cy="78" r="46" fill="#fbf9f6"/>',
      '<path class="m-antenna" d="M104 33 q-2 -16 8 -24 q-2 12 8 16" fill="none" stroke="#fbf9f6" stroke-width="6" stroke-linecap="round"/>',
      '<ellipse class="m-cheek m-cheek-l" cx="80" cy="92" rx="9" ry="6" fill="#ff9fb5"/>',
      '<ellipse class="m-cheek m-cheek-r" cx="140" cy="92" rx="9" ry="6" fill="#ff9fb5"/>',
      '<path class="m-beak" d="M96 88 q14 -7 28 0 q-6 13 -14 13 q-8 0 -14 -13 Z" fill="#ff9f43"/>',
      '<path d="M100 97 q10 4 20 0" stroke="#df7f22" stroke-width="2" fill="none" opacity="0.6"/>',
      '<g class="m-eyes m-eyes-closed" fill="none" stroke="#2a2230" stroke-width="4" stroke-linecap="round"><path d="M84 79 q7 -6 14 0"/><path d="M122 79 q7 -6 14 0"/></g>',
      '<g class="m-eyes m-eyes-open" fill="#2a2230"><ellipse cx="91" cy="78" rx="4.2" ry="5.4"/><ellipse cx="129" cy="78" rx="4.2" ry="5.4"/></g>',
      '<g class="m-eyes m-eyes-happy" fill="none" stroke="#2a2230" stroke-width="4" stroke-linecap="round"><path d="M84 81 q7 -8 14 0"/><path d="M122 81 q7 -8 14 0"/></g>',
      '<g class="m-eyes m-eyes-concern" fill="none" stroke="#2a2230" stroke-width="4" stroke-linecap="round"><path d="M84 74 q7 6 14 0"/><path d="M122 74 q7 6 14 0"/></g>',
      '<g class="m-zzz" fill="#b9a7ff" font-family="monospace" font-size="14"><text x="150" y="52">z</text><text x="162" y="40" font-size="11">z</text></g>',
      '<g class="m-rain-prop" style="display:none">',
      '<path d="M150 128 C170 110 177 86 174 58" stroke="#fbf9f6" stroke-width="11" fill="none" stroke-linecap="round"/>',
      '<circle cx="174" cy="56" r="8" fill="#fbf9f6"/>',
      '<path d="M174 56 L174 38" stroke="#c9a06a" stroke-width="4" stroke-linecap="round"/>',
      '<path d="M130 42 Q174 2 218 42 Q174 28 130 42 Z" fill="#ff6b6b"/>',
      '<path d="M130 42 Q174 30 218 42" stroke="#ffd0d0" stroke-width="2" fill="none" opacity="0.6"/>',
      '</g>',
      '<g class="m-tear" style="display:none"><path class="m-tear-1" d="M86 90 q3 7 0 10 q-3 -3 0 -10 Z" fill="#7fc6ff"/><path class="m-tear-2" d="M134 90 q3 7 0 10 q-3 -3 0 -10 Z" fill="#7fc6ff"/></g>',
      '<g class="m-heart" style="display:none"><path d="M110 16 q-6 -11 -15 -6 q-8 5 0 15 q6 6 15 12 q9 -6 15 -12 q8 -10 0 -15 q-9 -5 -15 6 Z" fill="#ff6b8a"/></g>',
      '<g class="m-sweat" style="display:none"><path d="M158 60 q3 7 0 10 q-3 -3 0 -10 Z" fill="#7fc6ff"/></g>',
      '</svg>'
    ].join("");
  }

  var instances = [];
  var raf = null;

  function loop() {
    var alive = false;
    for (var i = 0; i < instances.length; i++) {
      if (instances[i].tick()) alive = true;
    }
    raf = alive ? global.requestAnimationFrame(loop) : null;
  }
  function kick() {
    if (!raf) raf = global.requestAnimationFrame(loop);
  }

  function Mascot(root, opts) {
    opts = opts || {};
    this.root = root;
    this.big = !!opts.big;
    this.mood = "idle";
    this.px = 0; this.py = 0; this.vx = 0; this.vy = 0;
    this.rot = 0; this.spin = 0;
    this.dragging = false; this._justDragged = false;
    this._moving = false;
    this._audio = null; this._lastLine = "";
    root.classList.add("mascot");
    root.innerHTML = '<div class="mascot-obj"><div class="duck-wrap">' + duckSvg() + "</div>" +
      '<div class="m-weather" aria-hidden="true"><span class="mw mw-umbrella"></span><span class="mw mw-glasses"></span><span class="mw mw-camera"></span></div>' +
      '<div class="mascot-bubble" hidden><span class="mb-text"></span><button class="mb-speak" type="button" title="朗读台词">🔊</button></div></div>';
    this.obj = root.querySelector(".mascot-obj");
    this.duck = root.querySelector(".duck");
    this.wrap = root.querySelector(".duck-wrap");
    this.bubble = root.querySelector(".mascot-bubble");
    this.textEl = root.querySelector(".mb-text");
    this.bind();
    this.scheduleIdle();
    var self = this;
    if (this.big) setTimeout(function () { self.say(resolveGreeting(window.__sessionId || "default")); }, 700);
  }

  Mascot.prototype.setWeather = function (mode) {
    this.weather = mode || "normal";
    try { this.root.setAttribute("data-weather", this.weather); } catch (e) {}
  };

  Mascot.prototype.setMood = function (mood) {
    this.mood = mood;
    this.duck.setAttribute("data-mood", mood);
  };

  Mascot.prototype.say = function (text) {
    if (!text) return;
    this._lastLine = text;
    this.textEl.textContent = text;
    this.bubble.hidden = false;
    this.bubble.classList.remove("show");
    void this.bubble.offsetWidth;
    this.bubble.classList.add("show");
    clearTimeout(this._sayT);
    var self = this;
    this._sayT = setTimeout(function () {
      self.bubble.classList.remove("show");
      setTimeout(function () { if (!self.big) self.bubble.hidden = true; }, 320);
    }, 4200);
    return text;
  };

  Mascot.prototype.boop = function (base) {
    base = base || 520;
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      if (!this._audio) this._audio = new AC();
      var ctx = this._audio, t = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(Math.round(base * 1.46), t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.2);
    } catch (e) {}
  };

  Mascot.prototype.speak = function () {
    if (!this._lastLine) return;
    try {
      if (!global.speechSynthesis) return;
      global.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(this._lastLine);
      u.lang = "zh-CN"; u.rate = 1.05; u.pitch = 1.4;
      var vs = global.speechSynthesis.getVoices().filter(function (v) { return /^zh/i.test(v.lang); });
      if (vs[0]) u.voice = vs[0];
      global.speechSynthesis.speak(u);
    } catch (e) {}
  };

  Mascot.prototype.squash = function () {
    var self = this;
    this.duck.classList.remove("squash");
    void this.duck.offsetWidth;
    this.duck.classList.add("squash");
    this.wrap.classList.remove("hop");
    void this.wrap.offsetWidth;
    this.wrap.classList.add("hop");
    clearTimeout(this._sqT);
    this._sqT = setTimeout(function () { self.duck.classList.remove("squash"); self.wrap.classList.remove("hop"); }, 720);
  };

  Mascot.prototype.poke = function (mood) {
    var self = this;
    var m = mood || (this.big ? "happy" : "curious");
    this.squash();
    this.setMood(m);
    this.say(pick(LINES[m] || LINES.idle));
    this.boop();
    this.scheduleIdle();
    clearTimeout(this._moodT);
    this._moodT = setTimeout(function () { self.setMood("idle"); }, 2800);
  };

  var PART_REACT = {
    head:    { mood: "happy", anim: "react-head",    freq: 600, line: ["摸头要收钱的哦～", "嘿嘿，被摸头了。", "再摸就秃啦！"] },
    cheek:   { mood: "shy",   anim: "react-cheek",   freq: 680, line: ["别戳脸啦，会红的。", "脸、脸要烧起来了…", "唔…有点痒。"] },
    beak:    { mood: "shy",   anim: "react-beak",    freq: 760, line: ["唔！你戳到嘴啦。", "话、话要被打断啦。", "咦？"] },
    body:    { mood: "happy", anim: "react-tummy",   freq: 520, line: ["哈哈哈好痒！", "别挠肚子啦～", "咕噜咕噜…"] },
    wing:    { mood: "happy", anim: "react-wing",    freq: 640, line: ["扑棱扑棱～", "翅膀要飞起来啦。", "我挥我挥！"] },
    foot:    { mood: "happy", anim: "react-foot",    freq: 720, line: ["踩到我的脚啦！", "痒！", "要摔啦要摔啦。"] },
    antenna: { mood: "shy",   anim: "react-antenna", freq: 820, line: ["疼疼疼，别揪呆毛！", "那是天线不是把手啦。", "哎哟…"] }
  };

  Mascot.prototype.hitPart = function (ev) {
    var t = ev.target;
    function has(c) { try { return t.closest && t.closest("." + c); } catch (e) { return null; } }
    if (has("m-antenna")) return "antenna";
    if (has("m-cheek")) return "cheek";
    if (has("m-beak")) return "beak";
    if (has("m-foot")) return "foot";
    if (has("m-wing")) return "wing";
    if (has("m-head")) return "head";
    if (has("m-body")) return "body";
    return "body";
  };

  Mascot.prototype.reactPart = function (part) {
    var all = ["react-head", "react-cheek", "react-beak", "react-tummy", "react-wing", "react-foot", "react-antenna"];
    var r = PART_REACT[part] || PART_REACT.body;
    var self = this;
    all.forEach(function (c) { self.duck.classList.remove(c); });
    void this.duck.offsetWidth;
    this.duck.classList.add(r.anim);
    this.setMood(r.mood);
    this.say(pick(r.line));
    this.boop(r.freq);
    if (part === "foot" || part === "wing") { this.vy = -6; this.vx = (Math.random() * 4 - 2); kick(); }
    this.scheduleIdle();
    clearTimeout(this._partT);
    this._partT = setTimeout(function () { self.duck.classList.remove(r.anim); self.setMood("idle"); }, 950);
  };

  Mascot.prototype.update = function () {
    this.obj.style.transform = "translate(" + this.px.toFixed(1) + "px," + this.py.toFixed(1) + "px) rotate(" + this.rot.toFixed(2) + "deg)";
  };

  Mascot.prototype.tick = function () {
    if (this.dragging) return false;
    var d = Math.abs(this.px) + Math.abs(this.py);
    var v = Math.abs(this.vx) + Math.abs(this.vy);
    if (d < 0.3 && v < 0.3 && Math.abs(this.rot) < 0.2 && Math.abs(this.spin) < 0.2) {
      if (this._moving) this.settle();
      return false;
    }
    this.vx += -0.14 * this.px;
    this.vy += -0.14 * this.py;
    this.vx *= 0.84; this.vy *= 0.84;
    this.px += this.vx; this.py += this.vy;
    this.rot += -0.18 * this.rot + this.spin;
    this.spin *= 0.88;
    if (Math.abs(this.px) < 0.4) this.px = 0;
    if (Math.abs(this.py) < 0.4) this.py = 0;
    var sp = Math.min(1, (Math.abs(this.vx) + Math.abs(this.vy)) / 12);
    this.wrap.style.transform = "scale(" + (1 + sp * 0.16).toFixed(3) + "," + (1 - sp * 0.12).toFixed(3) + ")";
    this.update();
    this._moving = true;
    return true;
  };

  Mascot.prototype.settle = function () {
    this.px = 0; this.py = 0; this.vx = 0; this.vy = 0;
    this.rot = 0; this.spin = 0;
    this.obj.style.transform = "";
    this.wrap.style.transform = "";
    this._moving = false;
  };

  Mascot.prototype.bind = function () {
    var self = this;
    this.root.addEventListener("click", function (ev) {
      if (ev.target.closest(".mb-speak")) return;
      if (self._justDragged) { self._justDragged = false; return; }
      self.reactPart(self.hitPart(ev));
    });
    this.root.addEventListener("dblclick", function () {
      self.squash();
      self.vy = -10; self.vx = (Math.random() * 6 - 3); self.spin = (Math.random() * 10 - 5);
      kick();
      self.setMood("shy");
      self.say(pick(LINES.shy));
    });
    var speakBtn = this.root.querySelector(".mb-speak");
    if (speakBtn) speakBtn.addEventListener("click", function (ev) { ev.stopPropagation(); self.speak(); });

    this.root.addEventListener("pointerdown", function (ev) {
      if (ev.target.closest(".mb-speak")) return;
      self.dragging = true; self._justDragged = false;
      self._sx = ev.clientX; self._sy = ev.clientY;
      self._bx = self.px; self._by = self.py;
      self._lt = performance.now();
      try { self.root.setPointerCapture(ev.pointerId); } catch (e) {}
      self.pinTimer = setTimeout(function () {
        if (self.dragging && !self._justDragged) {
          self.wrap.style.transform = "scale(.9,.92)";
          self.setMood("shy");
          self.say(pick(LINES.pinch));
        }
      }, 520);
      self.scheduleIdle();
    });
    this.root.addEventListener("pointermove", function (ev) {
      if (!self.dragging) return;
      var t = performance.now();
      var dt = Math.max(8, t - self._lt);
      var nx = self._bx + (ev.clientX - self._sx);
      var ny = self._by + (ev.clientY - self._sy);
      if (Math.abs(nx - self.px) + Math.abs(ny - self.py) > 4) self._justDragged = true;
      self.vx = (nx - self.px) / dt * 16;
      self.vy = (ny - self.py) / dt * 16;
      self.px = nx; self.py = ny;
      self.rot = clamp(self.vx * 1.1, -18, 18);
      var sp = Math.min(1, (Math.abs(self.vx) + Math.abs(self.vy)) / 12);
      self.wrap.style.transform = "scale(" + (1 + sp * 0.18).toFixed(3) + "," + (1 - sp * 0.13).toFixed(3) + ")";
      self.update();
      self._lt = t;
    });
    var end = function () {
      if (!self.dragging) return;
      self.dragging = false;
      clearTimeout(self.pinTimer);
      self.spin = self.rot * 0.09;
      if (self._justDragged) { self.setMood("shy"); self.say(pick(LINES.drag)); }
      kick();
    };
    this.root.addEventListener("pointerup", end);
    this.root.addEventListener("pointercancel", end);
  };

  Mascot.prototype.scheduleIdle = function () {
    clearTimeout(this._idleTimer);
    var self = this;
    this._idleTimer = setTimeout(function () {
      if (self.dragging) { self.scheduleIdle(); return; }
      self.setMood("sleepy");
      if (self.big) self.say(pick(LINES.sleepy));
      setTimeout(function () { self.setMood("idle"); }, 4200);
    }, 15000);
  };

  function moodFromTag(t) {
    if (!t) return null;
    if (/愤怒|生气|恼火/.test(t)) return "angry";
    if (/焦虑|恐惧|紧张|担心|不安|烦躁/.test(t)) return "anxious";
    if (/羞耻|自卑|内疚/.test(t)) return "shy";
    if (/悲伤|难过|孤独|疲惫|失落|委屈|低落/.test(t)) return "sad";
    if (/喜悦|希望|开心|高兴/.test(t)) return "happy";
    return "idle";
  }

  function watchChat() {
    var stream = document.getElementById("chatStream");
    if (!stream || !global.MutationObserver) return;
    var timer = null;
    var obs = new MutationObserver(function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var tags = stream.querySelectorAll(".msg.user .emo-tag-pill");
        if (!tags.length) return;
        var m = moodFromTag(tags[tags.length - 1].textContent || "");
        if (!m) return;
        instances.forEach(function (inst) { inst.setMood(m); });
        var big = instances.filter(function (i) { return i.big; })[0];
        if (big && m === "concern") big.say(pick(LINES.concern));
        if (big && m === "happy") big.say(pick(LINES.happy));
      }, 320);
    });
    obs.observe(stream, { childList: true, subtree: true });
  }

  function init() {
    var stage = document.getElementById("mascotStage");
    var fab = document.getElementById("mascotFab");
    if (stage) instances.push(new Mascot(stage, { big: true }));
    if (fab) instances.push(new Mascot(fab, { big: false }));
    watchChat();
    if (window.__pendWeather && global.Mascot && global.Mascot.setWeather) global.Mascot.setWeather(window.__pendWeather);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  global.Mascot = {
    instances: instances,
    poke: function (mood) { if (instances[0]) instances[0].poke(mood || "happy"); },
    say: function (text) { if (instances[0]) instances[0].say(text); },
    greet: function () { if (instances[0]) instances[0].say(resolveGreeting(window.__sessionId || "default")); },
    setWeather: function (mode) { instances.forEach(function (m) { m.setWeather(mode); }); }
  };
})(window);