/* 名著库校验脚本：node library/validate.js */
global.window = {};
["part-1", "part-2", "part-3", "part-4"].forEach(function (p) {
  require("./" + p + ".js");
});
require("./index.js");

const L = window.DialogueForgeLibrary || [];
const problems = [];
const seen = new Set();

L.forEach((b) => {
  if (!b.id) problems.push("缺少 id");
  if (seen.has(b.id)) problems.push("重复 id: " + b.id);
  seen.add(b.id);
  if (!b.title) problems.push(b.id + " 缺少 title");
  if (!b.author) problems.push(b.id + " 缺少 author");
  if (!b.genre) problems.push(b.id + " 缺少 genre");
  if (!Array.isArray(b.traits) || b.traits.length < 2) problems.push(b.id + " traits 不足");
  if (!Array.isArray(b.devices) || b.devices.length < 2) problems.push(b.id + " devices 不足");
  if (!b.learn) problems.push(b.id + " 缺少 learn");
  if (!Array.isArray(b.tags) || b.tags.length < 2) problems.push(b.id + " tags 不足");
  if (b.quote) {
    if (!b.pd) problems.push(b.id + " 在版权作品出现引文（禁止）");
    if (!b.quote.text || !b.quote.speaker) problems.push(b.id + " 引文不完整");
    if (b.quote.text.length > 60) problems.push(b.id + " 引文过长（>60 字）");
  }
});

const stats = {
  total: L.length,
  publicDomain: L.filter((b) => b.pd).length,
  inCopyright: L.filter((b) => !b.pd).length,
  withQuote: L.filter((b) => b.quote).length,
  countries: [...new Set(L.map((b) => b.country))].length
};

console.log("[library] stats:", JSON.stringify(stats));
if (L.length !== 100) problems.push("条目数不是 100，而是 " + L.length);
if (problems.length) {
  console.error("[library] FAIL:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("[library] OK: 100 部，字段完整，公版引文约束通过");