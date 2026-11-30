/* ============================================================
   DialogueForge · 视频素材处理
   - probe：读取时长/尺寸/抽关键帧
   - transcribe：OpenAI 兼容 /audio/transcriptions
   ============================================================ */

(function (global) {
  "use strict";

  const MAX_SIZE = 200 * 1024 * 1024;
  const ASR_SIZE_LIMIT = 24 * 1024 * 1024;

  function isVideo(file) {
    return !!file && /^video\//.test(file.type || "");
  }

  function waitSeek(video, t) {
    return new Promise(function (resolve) {
      let done = false;
      const finish = function () {
        if (done) return;
        done = true;
        video.removeEventListener("seeked", finish);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, 1600);
      video.addEventListener("seeked", finish);
      try { video.currentTime = t; } catch (e) { finish(); }
    });
  }

  function thumb(video, width) {
    const ratio = video.videoHeight && video.videoWidth ? video.videoHeight / video.videoWidth : 1.6;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.max(1, Math.round(width * ratio));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.55);
  }

  async function probe(file) {
    if (!isVideo(file)) throw new Error("请选择视频文件");
    if (file.size > MAX_SIZE) throw new Error("视频超过 200MB，请先压缩或截取片段");

    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = url;

    try {
      await new Promise(function (resolve, reject) {
        video.onloadedmetadata = resolve;
        video.onerror = function () {
          reject(new Error("浏览器读不了这个视频，可能是 H.265/MOV 编码，请导出为 MP4(H.264)"));
        };
        setTimeout(function () {
          reject(new Error("读取视频超时，请换一个文件试试"));
        }, 15000);
      });

      let duration = video.duration;
      if (!isFinite(duration) || duration <= 0) duration = 0;

      const frames = [];
      const times = [];
      for (let i = 0; i < 4 && duration > 0; i++) {
        times.push(Math.min(duration - 0.06, Math.max(0.04, (duration * (i + 0.5)) / 4)));
      }
      for (let i = 0; i < times.length; i++) {
        await waitSeek(video, times[i]);
        frames.push(thumb(video, 320));
      }

      return {
        name: file.name,
        size: file.size,
        duration: Math.round(duration * 10) / 10,
        width: video.videoWidth,
        height: video.videoHeight,
        frames: frames
      };
    } finally {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    }
  }

  function pickTitleFromFilename(name) {
    return String(name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[【\[].*?[】\]]/g, " ")
      .replace(/[_\-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 50);
  }

  async function transcribe(file, settings) {
    const cfg = settings || {};
    if (!cfg.apiKey || !cfg.baseUrl || !cfg.asrModel) throw new Error("没有配置语音识别模型");
    if (file.size > ASR_SIZE_LIMIT) throw new Error("视频超过 24MB，多数语音接口会拒收，请先导出音频或压缩");

    const base = String(cfg.baseUrl).replace(/\/+$/, "");
    const fd = new FormData();
    fd.append("file", file, file.name || "video.mp4");
    fd.append("model", cfg.asrModel);
    fd.append("language", "zh");
    fd.append("response_format", "json");

    let res;
    try {
      res = await fetch(base + "/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: "Bearer " + cfg.apiKey },
        body: fd
      });
    } catch (e) {
      throw new Error("语音识别请求失败（可能是跨域或网络）：" + (e && e.message ? e.message : ""));
    }
    if (!res.ok) {
      let body = "";
      try { body = (await res.text()).slice(0, 140); } catch (e) {}
      throw new Error("语音识别返回 " + res.status + (body ? "：" + body : ""));
    }
    const data = await res.json();
    const text = (data && (data.text || data.result)) || "";
    if (!String(text).trim()) throw new Error("识别结果为空，视频里可能没有人声");
    return String(text).trim();
  }

  global.DialogueForgeVideo = {
    isVideo: isVideo,
    probe: probe,
    transcribe: transcribe,
    pickTitleFromFilename: pickTitleFromFilename
  };
})(window);