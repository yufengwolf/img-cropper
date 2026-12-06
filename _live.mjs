import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "livecheck-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--remote-debugging-port=0",
  `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "about:blank"
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getWs() {
  let port = "";
  for (let i = 0; i < 100; i++) {
    const f = path.join(profile, "DevToolsActivePort");
    if (fs.existsSync(f)) { port = fs.readFileSync(f, "utf8").split("\n")[0].trim(); break; }
    await sleep(100);
  }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  return targets.find((t) => t.type === "page").webSocketDebuggerUrl;
}
const ws = new WebSocket(await getWs());
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pend = new Map(); const errors = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data.toString());
  if (m.id && pend.has(m.id)) { const r = pend.get(m.id); pend.delete(m.id); r(m.result || {}); }
  if (m.method === "Runtime.exceptionThrown") {
    const e = m.params.exceptionDetails; errors.push((e.exception && e.exception.description) || e.text);
  }
});
function send(method, params = {}) {
  return new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
}
async function ev(expr) { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }); return r.result && r.result.value; }
await send("Page.enable"); await send("Runtime.enable");

const URL = "https://img-cropper-1bm.pages.dev/wechat.html?lang=zh";
await send("Page.navigate", { url: URL });
let out = null;
for (let i = 0; i < 300; i++) {
  const raw = await ev(`JSON.stringify((function(){
    var n = performance.getEntriesByType('navigation')[0];
    if (!n) return null;
    var s = document.querySelector('script[src*="rail.js"]');
    var l = document.createElement('link'); l.rel='stylesheet'; l.href='https://yufeng-8x3.pages.dev/rail.css';
    return {
      dcl: Math.round(n.domContentLoadedEventEnd||0),
      pad: getComputedStyle(document.body).paddingLeft,
      presetOpts: document.querySelector('#presetSel') ? document.querySelector('#presetSel').options.length : -1,
      hasOldDeferRail: !!document.querySelector('script[src*="rail.js"][defer]'),
      inlineRailWidth: !!Array.prototype.find.call(document.querySelectorAll('style'), function(x){return x.textContent.indexOf('--rail-w: 244px')>=0;}),
      title: document.title
    };
  })())`);
  if (raw) out = JSON.parse(raw);
  if (out && out.presetOpts > 0) break;
  await sleep(100);
}
console.log("LIVE:", JSON.stringify(out));
console.log("ERRORS:", errors.length, errors.slice(0, 2).join(" | "));
ws.close(); chrome.kill("SIGKILL");
try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
