/* 人群导航首页：顶栏主题/语言切换 + 卡片文案双语（不加载裁剪工具 app.js） */
(function () {
  "use strict";

  var CARDS = {
    wechat: { zh: "公众号 / 小程序运营", en: "WeChat operators", dzh: "封面大图 900×383、方形封面、正文配图、二维码引导图、小程序分享卡。", den: "900×383 article covers, square feed covers, in-article images and Mini Program share cards." },
    xhs:    { zh: "小红书博主", en: "Xiaohongshu creators", dzh: "3:4 竖版封面 1242×1660、正方形、横版配图，按推荐尺寸一键裁好。", den: "3:4 portrait covers (1242×1660), square and landscape posts, cropped to size." },
    douyin: { zh: "抖音 / 视频号创作者", en: "Douyin creators", dzh: "9:16 竖屏封面 1080×1920、16:9 横屏封面，短视频配图一步到位。", den: "9:16 portrait covers (1080×1920) and 16:9 landscape covers for short videos." },
    bili:   { zh: "B站 UP 主 / 微博", en: "Bilibili & Weibo", dzh: "视频封面 1146×717、专栏头图、动态配图、微博封面与九宫格。", den: "1146×717 thumbnails, column headers, dynamic posts and Weibo banners." },
    global: { zh: "海外社媒运营", en: "Social media managers", dzh: "YouTube / Instagram / Facebook / X / LinkedIn / Pinterest / TikTok 配图尺寸。", den: "Covers for YouTube, Instagram, Facebook, X, LinkedIn, Pinterest and TikTok." },
    all:    { zh: "通用 / 全部平台", en: "All platforms", dzh: "14 个平台、全部规格，自由比例与像素尺寸，适合任何配图需求。", den: "All 14 platforms, every size, free ratio and pixel dimensions — any use case." }
  };
  var ORDER = ["wechat", "xhs", "douyin", "bili", "global", "all"];
  var T = {
    brand: { zh: "御风 YUFENG", en: "YUFENG" },
    toolname: { zh: "配图裁剪工具", en: "Image Cropper" },
    meta_title: { zh: "选一个平台，开始裁图 | 御风配图裁剪工具", en: "Pick your platform & start cropping | YUFENG Image Cropper" },
    meta_desc: { zh: "面向公众号、小红书、抖音、B站、海外社媒的专属配图裁剪页。图片本地处理，零上传。", en: "Dedicated image croppers for WeChat, Xiaohongshu, Douyin, Bilibili and global social platforms. Local processing, zero upload." },
    crumbs: { zh: "工具 / 配图裁剪", en: "Tools / Image Cropper" },
    h1: { zh: "配图裁剪，先选你的平台", en: "Pick your platform to start" },
    lead: { zh: "每个平台有自己的尺寸和门道。选一个，进入只属于你的裁剪工具——不会看到无关平台，图片全程本地处理、零上传。", en: "Every platform has its own sizes. Pick one to enter a cropper built just for it — no unrelated platforms, local processing and zero upload." },
    cta: { zh: "进入工具 →", en: "Open tool →" },
    tag_recommended: { zh: "推荐", en: "Popular" },
    footer: { zh: "本地图片处理工具 · 图片不上传服务器 · © 2026 img-cropper", en: "Local image tool · nothing uploaded · © 2026 img-cropper" },
    lang_switch_label: { zh: "语言", en: "Language" },
    theme_aria: { zh: "切换主题", en: "Toggle theme" }
  };

  function lang() { return getLang(); }
  function pick(d) { return d[lang()] || d.zh || ""; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  // 速查表比例标签（与工具页 cleanRatio 同逻辑，导航页独立使用）
  function ratioLabel(w, h) {
    var r = w / h, common = [[1,1],[4,3],[3,2],[16,9],[3,4],[2,3],[9,16],[5,4],[4,5],[2,1],[1,2],[3,1],[1,3],[16,10],[5,3],[3,5],[7,5],[5,7]];
    var best = null, bd = 1e9;
    for (var i = 0; i < common.length; i++) { var d = Math.abs(r - common[i][0] / common[i][1]); if (d < bd) { bd = d; best = common[i]; } }
    if (bd < 0.02) return best[0] + ":" + best[1];
    return r >= 1 ? r.toFixed(2) + ":1" : "1:" + (1 / r).toFixed(2);
  }
  function renderSpecTable() {
    var tb = document.getElementById("specBody");
    if (!tb || typeof SPEC_ROWS === "undefined" || typeof PRESET_MAP === "undefined") return;
    tb.innerHTML = "";
    SPEC_ROWS.forEach(function (row) {
      var p = PRESETS[row[0]], it = PRESET_MAP[row[1]];
      if (!p || !it) return;
      var tr = document.createElement("tr");
      tr.innerHTML = "<td>" + esc(tName(p.label)) + "</td><td>" + esc(tName(it.name)) + "</td><td>" + it.w + "×" + it.h + "</td><td>" + ratioLabel(it.w, it.h) + "</td>";
      tb.appendChild(tr);
    });
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#f6f7fb" : "#0a0b0f");
    try { localStorage.setItem("yf-theme", theme); } catch (e) {}
  }
  function render() {
    var L = lang();
    document.documentElement.lang = L === "zh" ? "zh-CN" : "en";
    document.title = pick(T.meta_title);
    setMeta("name", "description", pick(T.meta_desc));
    setMeta("property", "og:title", pick(T.meta_title));
    setMeta("property", "og:description", pick(T.meta_desc));
    setMeta("property", "og:locale", L === "zh" ? "zh_CN" : "en_US");
    document.querySelectorAll("[data-t]").forEach(function (el) {
      var k = el.getAttribute("data-t");
      if (T[k]) el.textContent = pick(T[k]);
    });
    // SEO 内容区复用全局 i18n 词典（与工具页同源，切换语言同步）
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    renderSpecTable();
    var fb = document.querySelector("[data-t='footer']");
    if (fb) fb.textContent = pick(T.footer).replace("%Y", new Date().getFullYear());

    var grid = document.getElementById("audienceGrid");
    if (grid) {
      grid.innerHTML = ORDER.map(function (id) {
        var c = CARDS[id];
        var tag = (id === "wechat" || id === "xhs" || id === "douyin") ? '<span class="ac-tag">' + pick(T.tag_recommended) + "</span>" : "";
        var href = id + ".html?lang=" + L + "&theme=" + document.documentElement.getAttribute("data-theme");
        return '<li><a class="audience-card" href="' + href + '">' + tag +
          '<span class="ac-icon">' + ({wechat:"💬",xhs:"📕",douyin:"🎬",bili:"📺",global:"🌍",all:"🖼️"}[id]) + "</span>" +
          "<h3>" + pick(c) + '</h3><span class="ac-en">' + c.en + "</span>" +
          "<p>" + (L === "zh" ? c.dzh : c.den) + "</p>" +
          '<span class="ac-cta">' + pick(T.cta) + "</span></a></li>";
      }).join("");
    }
    var lt = document.getElementById("langToggle");
    if (lt) { lt.textContent = L === "zh" ? "EN" : "中"; lt.setAttribute("aria-label", pick(T.lang_switch_label)); }
    var tt = document.getElementById("themeToggle");
    if (tt) tt.setAttribute("aria-label", pick(T.theme_aria));
  }
  function setMeta(attr, key, val) {
    var m = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (m) m.setAttribute("content", val);
  }
  function bind() {
    var lt = document.getElementById("langToggle");
    if (lt) lt.addEventListener("click", function () {
      var next = getLang() === "zh" ? "en" : "zh";
      setLang(next);
      render();
      window.dispatchEvent(new Event("langchange"));
    });
    var tt = document.getElementById("themeToggle");
    if (tt) tt.addEventListener("click", function () {
      applyTheme(document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light");
      window.dispatchEvent(new Event("themechange"));
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { render(); bind(); });
  else { render(); bind(); }
})();
