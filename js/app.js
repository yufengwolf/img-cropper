/* 主逻辑：上传 → 平台/规格选择 → 裁剪 → 比例锁定 + 像素尺寸 → 文字图层 → 多格式导出（含大小预估）
 * 关键设计：
 *  - 规格 = 裁剪比例（锁定裁剪框），输出尺寸（宽/高）可自定义，锁定比例时改一维自动同步另一维
 *  - 自定义模式：手动输入即按比例锁定；不锁定时拖拽图片，下方实时显示当前比例 + 选区像素
 *  - 文字图层：多图层 + 平铺水印 + 模板（localStorage），预览上可拖拽定位，系统字体栈
 */
(function () {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const fileInput   = $("#fileInput");
  const dropZone    = $("#dropZone");
  const reUpload    = $("#reUpload");
  const cropImg     = $("#cropImg");
  const cropStage   = $("#cropStage");
  const platformSel = $("#platformSel");
  const presetWrap  = $("#presetWrap");
  const presetSel   = $("#presetSel");
  const customHint  = $("#customHint");
  const inW         = $("#inW");
  const inH         = $("#inH");
  const ratioLock   = $("#ratioLock");
  const ratioReadout= $("#ratioReadout");
  const fmtSel      = $("#fmtSel");
  const qualityRow  = $("#qualityRow");
  const quality     = $("#quality");
  const qualityVal  = $("#qualityVal");
  const sizeEst     = $("#sizeEst");
  const exportBtn   = $("#exportBtn");
  const dlLink      = $("#dlLink");
  const emptyHint   = $("#emptyHint");
  // 文字图层
  const textPreview = $("#textPreview");
  const tpImg       = $("#tpImg");
  const tpImageWrap = $("#tpImageWrap");
  const tpOverlay   = $("#tpOverlay");
  const tpEmpty     = $("#tpEmpty");
  const addLayerBtn = $("#addLayer");
  const templateSel = $("#templateSel");
  const saveTemplateBtn = $("#saveTemplate");
  const layerList   = $("#layerList");
  const layerEditor = $("#layerEditor");
  const layerText   = $("#layerText");
  const layerFont   = $("#layerFont");   const layerFontVal = $("#layerFontVal");
  const layerColor  = $("#layerColor");
  const layerAlign  = $("#layerAlign");
  const layerOpacity= $("#layerOpacity"); const layerOpacityVal = $("#layerOpacityVal");
  const layerRotation= $("#layerRotation"); const layerRotationVal = $("#layerRotationVal");
  const layerBoxW   = $("#layerBoxW");   const layerBoxWVal = $("#layerBoxWVal");
  const layerBold   = $("#layerBold");
  const layerBg     = $("#layerBg");     const bgRow = $("#bgRow");
  const layerBgColor= $("#layerBgColor");
  const layerBgOpacity = $("#layerBgOpacity"); const layerBgOpacityVal = $("#layerBgOpacityVal");
  const layerTiled  = $("#layerTiled");

  let cropper = null;
  let cropObserver = null;
  let lastBlobUrl = null;
  let estTimer = null;
  let refreshTimer = null;
  let layerSeq = 0;
  const state = { targetW: null, targetH: null, lockRatio: null, layers: [], selLayer: null, circlePreviousFormat: null };

  // ---------- 跨站作品导航（与 yufeng / qr-art / RaptorQR 同一份清单） ----------
  const SITES = [
    { id: "yufeng", zh: "御风主页", en: "Yufeng Home", url: "https://yufeng-8x3.pages.dev/", type: "internal",
      icon: '<path d="M4 10.5 12 4l8 6.5"></path><path d="M6 9.5V20h12V9.5"></path>' },
    { id: "img-cropper", zh: "多平台配图裁剪", en: "Image Cropper", url: "https://img-cropper-1bm.pages.dev/", type: "external", current: true,
      icon: '<rect x="3.5" y="5" width="17" height="14" rx="2"></rect><path d="M8 9h8M8 13h5"></path>' },
    { id: "qr-art", zh: "艺术二维码生成器", en: "Art QR Generator", url: "https://qr-art.pages.dev/", type: "external",
      icon: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3h-3zM20 14v2M14 20h2M19 19h2v2h-2z"></path>' },
    { id: "raptorqr", zh: "二维码文件传输", en: "QR File Transfer", url: "https://raptorqr-9ve.pages.dev/", type: "external",
      icon: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3h-3zM20 14v2M14 20h2M19 19h2v2h-2z"></path>' },
    { id: "astro-blog", zh: "星野笔记", en: "Starry Notes", url: "https://astro-blog-eqt.pages.dev/", type: "external",
      icon: '<circle cx="12" cy="12" r="7"></circle><path d="M12 2v4M12 18v4M4 12h4M16 12h4M5.5 5.5l2.8 2.8M15.7 15.7l2.8 2.8M18.5 5.5l-2.8 2.8M8.3 15.7l-2.8 2.8"></path>' }
  ];
  const RAIL_KEY = "yf-rail-collapsed";

  /** 给跳转链接追加 lang/theme 参数，让目标站继承当前语言与主题。 */
  function relayUrl(base) {
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    const parts = String(base).split("#");
    const url = parts[0];
    const hash = parts.length > 1 ? "#" + parts.slice(1).join("#") : "";
    const sep = url.indexOf("?") === -1 ? "?" : "&";
    return url + sep + "lang=" + getLang() + "&theme=" + theme + hash;
  }

  function syncCollapseLabel() {
    const btn = $("#railCollapse");
    if (!btn) return;
    const collapsed = document.body.classList.contains("rail-collapsed");
    const label = t(collapsed ? "rail_expand" : "rail_collapse");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("aria-expanded", String(!collapsed));
    const span = btn.querySelector(".rail-label");
    if (span) span.textContent = label;
  }

  function renderRail() {
    const nav = $("#railNav");
    if (!nav) return;
    const lang = getLang();
    const extIcon = '<span class="rail-ext" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"></path><path d="M8 7h9v9"></path></svg></span>';
    nav.innerHTML = SITES.map((s) => {
      const label = escapeHtml(lang === "zh" ? s.zh : s.en);
      const icon = '<span class="rail-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + s.icon + "</svg></span>";
      if (s.current) {
        return '<span class="rail-item is-current" aria-current="page" title="' + label + '">' + icon +
          '<span class="rail-label">' + label + '</span><span class="rail-dot" aria-hidden="true"></span></span>';
      }
      return '<a class="rail-item" href="' + relayUrl(s.url) + '" data-base="' + s.url + '" title="' + label + '">' + icon +
        '<span class="rail-label">' + label + "</span>" + (s.type === "external" ? extIcon : "") + "</a>";
    }).join("");
    const rail = $("#rail");
    if (rail) rail.setAttribute("aria-label", t("rail_aria"));
    const railOpen = $("#railOpen");
    if (railOpen) railOpen.setAttribute("aria-label", t("rail_open"));
    syncCollapseLabel();
  }

  function setRailCollapsed(collapsed) {
    document.body.classList.toggle("rail-collapsed", collapsed);
    try { localStorage.setItem(RAIL_KEY, collapsed ? "1" : "0"); } catch (e) {}
    syncCollapseLabel();
  }

  function openRailDrawer() {
    document.body.classList.add("rail-open");
    const scrim = $("#railScrim");
    if (scrim) scrim.hidden = false;
  }

  function closeRailDrawer() {
    document.body.classList.remove("rail-open");
    const scrim = $("#railScrim");
    if (scrim) scrim.hidden = true;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#f6f7fb" : "#0a0b0f");
    try { localStorage.setItem("yf-theme", theme); } catch (e) {}
  }

  function bindChrome() {
    // 主题切换
    const themeToggle = $("#themeToggle");
    if (themeToggle) {
      themeToggle.setAttribute("aria-label", t("theme_aria"));
      themeToggle.addEventListener("click", () => {
        applyTheme(document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light");
      });
    }
    // 侧栏折叠 / 移动端抽屉
    const railCollapse = $("#railCollapse");
    if (railCollapse) {
      railCollapse.addEventListener("click", () => {
        setRailCollapsed(!document.body.classList.contains("rail-collapsed"));
      });
    }
    const railOpen = $("#railOpen");
    if (railOpen) railOpen.addEventListener("click", openRailDrawer);
    const railScrim = $("#railScrim");
    if (railScrim) railScrim.addEventListener("click", closeRailDrawer);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeRailDrawer(); });
    const railNav = $("#railNav");
    if (railNav) railNav.addEventListener("click", (e) => { if (e.target.closest("a.rail-item")) closeRailDrawer(); });
    // 跨站链接点击前按当前语言/主题重新拼接参数
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[data-base]");
      if (a) a.href = relayUrl(a.dataset.base);
    });
    // 语言切换
    const langToggle = $("#langToggle");
    if (langToggle) {
      langToggle.addEventListener("click", () => {
        setLang(getLang() === "zh" ? "en" : "zh");
        applyI18n(true);
        updateRatioReadout();
        renderLayerList();
        renderRail();
      });
    }
    // 侧栏折叠状态（桌面端记忆）
    let collapsed = false;
    try { collapsed = localStorage.getItem(RAIL_KEY) === "1"; } catch (e) {}
    document.body.classList.toggle("rail-collapsed", collapsed);
    renderRail();
  }


  // ---------- 工具 ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function hexA(hex, a) {
    hex = hex.replace("#", "");
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  // ---------- 比例显示 ----------
  // 比例读数：简单 X.XX:Y 形式，小数点后 2 位
  function ratioLabel(r) {
    if (!isFinite(r) || r <= 0) return "—";
    return r >= 1 ? `${r.toFixed(2)}:1` : `1:${(1 / r).toFixed(2)}`;
  }
  // 规格选项用的干净比例：整数比优先（1:1 / 16:9…），否则两位小数 X.XX:1
  function cleanRatio(w, h) {
    const r = w / h;
    const common = [[1,1],[4,3],[3,2],[16,9],[3,4],[2,3],[9,16],[5,4],[4,5],
      [2,1],[1,2],[3,1],[1,3],[16,10],[5,3],[3,5],[7,5],[5,7]];
    let best = null, bestd = 1e9;
    for (const [a, b] of common) {
      const d = Math.abs(r - a / b);
      if (d < bestd) { bestd = d; best = [a, b]; }
    }
    if (bestd < 0.02) return `${best[0]}:${best[1]}`;
    return r >= 1 ? `${r.toFixed(2)}:1` : `1:${(1 / r).toFixed(2)}`;
  }

  // ---------- 构建下拉 ----------
  function buildPlatformSelect() {
    platformSel.innerHTML = "";
    PLATFORM_ORDER.forEach((k) => {
      const o = document.createElement("option");
      o.value = k; o.textContent = tName(PRESETS[k].label);
      platformSel.appendChild(o);
    });
    const oc = document.createElement("option");
    oc.value = "custom";
    oc.textContent = t("custom_opt");
    platformSel.appendChild(oc);
  }

  function buildSpecSelect(platformKey) {
    presetSel.innerHTML = "";
    const items = platformKey === "custom" ? [] : PRESETS[platformKey].items;
    items.forEach((it) => {
      const o = document.createElement("option");
      o.value = it.id;
      const nm = tName(it.name);
      o.textContent = nm.includes(":") ? nm : `${nm} ${cleanRatio(it.w, it.h)}`;
      presetSel.appendChild(o);
    });
  }

  function buildFormatSelect() {
    fmtSel.innerHTML = "";
    EXPORT_FORMATS.forEach((f) => {
      const o = document.createElement("option");
      o.value = f.value; o.textContent = t(f.labelKey);
      fmtSel.appendChild(o);
    });
  }

  // ---------- 速查表（按语言渲染，覆盖国内外平台） ----------
  function renderSpecTable() {
    const tb = document.getElementById("specBody");
    if (!tb) return;
    tb.innerHTML = "";
    SPEC_ROWS.forEach(([pk, iid]) => {
      const p = PRESETS[pk], it = PRESET_MAP[iid];
      if (!p || !it) return;
      const tr = document.createElement("tr");
      tr.innerHTML =
        `<td>${escapeHtml(tName(p.label))}</td>` +
        `<td>${escapeHtml(tName(it.name))}</td>` +
        `<td>${it.w}×${it.h}</td>` +
        `<td>${cleanRatio(it.w, it.h)}</td>`;
      tb.appendChild(tr);
    });
  }

  function setMeta(attr, key, val) {
    const m = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (m) m.setAttribute("content", val);
  }

  // ---------- 多语言应用 ----------
  function applyI18n(rebuild) {
    const lang = getLang();
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";

    // 静态文案（带 HTML 的用 innerHTML）
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      el.innerHTML = t(el.getAttribute("data-i18n-html"));
    });

    // 页脚：替换 %Y
    const fb = document.querySelector('[data-i18n="footer"]');
    if (fb) fb.textContent = t("footer").replace("%Y", new Date().getFullYear());

    // 元信息（标题 / 描述 / OG）
    document.title = t("meta_title");
    setMeta("name", "description", t("meta_desc"));
    setMeta("property", "og:title", t("meta_title"));
    setMeta("property", "og:description", t("meta_desc"));
    setMeta("property", "og:locale", lang === "zh" ? "zh_CN" : "en_US");

    // 速查表
    renderSpecTable();

    // 下载按钮（尚未导出时）
    if (!lastBlobUrl) dlLink.textContent = t("dl_text");

    // 语言按钮：单键切换（显示目标语言）
    const langToggle = $("#langToggle");
    if (langToggle) {
      langToggle.textContent = lang === "zh" ? "EN" : "中";
      langToggle.setAttribute("aria-label", t("lang_switch_label"));
    }
    const themeToggle = $("#themeToggle");
    if (themeToggle) themeToggle.setAttribute("aria-label", t("theme_aria"));

    // 切换语言时重建下拉（保留当前选择）
    if (rebuild) {
      const curP = platformSel.value, curS = presetSel.value, curF = fmtSel.value;
      buildPlatformSelect(); buildSpecSelect(platformSel.value); buildFormatSelect();
      buildTemplateSel();
      if (curP) platformSel.value = curP;
      if (curS) presetSel.value = curS;
      if (curF) fmtSel.value = curF;
    }
  }

  // ---------- 比例读数 ----------
  function updateRatioReadout() {
    if (cropper && !ratioLock.checked) {
      const d = cropper.getData();
      if (d && d.width && d.height) {
        const rw = Math.round(d.width), rh = Math.round(d.height);
        ratioReadout.textContent = `${t("ratio_live")} ${ratioLabel(d.width / d.height)} · ${rw}×${rh}px（${t("live_update")}）`;
        return;
      }
    }
    if (state.lockRatio) {
      ratioReadout.textContent = `${t("ratio_lock_prefix")} ${ratioLabel(state.lockRatio)}`;
    } else {
      ratioReadout.textContent = t("ratio_free");
    }
  }

  // ---------- 选择逻辑（两级） ----------
  function onPlatformChange() {
    const p = platformSel.value;
    if (p === "custom") {
      applyPresetShape(null);
      presetWrap.style.display = "none";
      customHint.style.display = "block";
      presetSel.innerHTML = "";
      ratioLock.checked = false;
      state.lockRatio = null;
      inW.value = ""; inH.value = "";
      state.targetW = state.targetH = null;
      setRatio(NaN);
      updateRatioReadout();
      return;
    }
    presetWrap.style.display = "block";
    customHint.style.display = "none";
    buildSpecSelect(p);
    presetSel.selectedIndex = 0;
    onPresetChange();
  }

  function onPresetChange() {
    const it = PRESET_MAP[presetSel.value];
    if (!it) return;
    applyPresetShape(it);
    inW.value = it.w;
    inH.value = it.h;
    state.targetW = it.w;
    state.targetH = it.h;
    state.lockRatio = it.shape === "circle" ? 1 : it.w / it.h;
    ratioLock.checked = true;
    setRatio(state.lockRatio);
    updateRatioReadout();
    scheduleRefresh();
  }

  // 输出尺寸输入：锁定比例时自动同步另一个维度，保持比例不变
  function onSizeInput(edited) {
    const w = parseInt(inW.value, 10);
    const h = parseInt(inH.value, 10);
    if (ratioLock.checked && state.lockRatio) {
      if (edited === "w" && w > 0) {
        const nh = Math.round(w / state.lockRatio);
        inH.value = nh; state.targetH = nh; state.targetW = w;
      } else if (edited === "h" && h > 0) {
        const nw = Math.round(h * state.lockRatio);
        inW.value = nw; state.targetW = nw; state.targetH = h;
      }
    } else {
      state.targetW = w > 0 ? w : null;
      state.targetH = h > 0 ? h : null;
    }
    // 自定义模式下，手动输入即按输入比例锁定（满足“手动输入改变比例”）
    if (platformSel.value === "custom" && state.targetW && state.targetH) {
      ratioLock.checked = true;
      state.lockRatio = state.targetW / state.targetH;
      setRatio(state.lockRatio);
    }
    updateRatioReadout();
    scheduleRefresh();
  }

  function setRatio(r) {
    if (cropper) cropper.setAspectRatio(isNaN(r) ? NaN : r);
  }

  function isCircleMode() {
    const it = PRESET_MAP[presetSel.value];
    return !!(it && it.shape === "circle");
  }

  function applyPresetShape(item) {
    const circular = !!(item && item.shape === "circle");
    cropStage.classList.toggle("circle-crop-active", circular);
    if (circular) {
      if (state.circlePreviousFormat === null) state.circlePreviousFormat = fmtSel.value;
      fmtSel.value = "image/png";
      fmtSel.disabled = true;
      qualityRow.style.display = "none";
    } else {
      fmtSel.disabled = false;
      if (state.circlePreviousFormat !== null) {
        fmtSel.value = state.circlePreviousFormat;
        state.circlePreviousFormat = null;
      }
      qualityRow.style.display = fmtSel.value === "image/png" ? "none" : "flex";
    }
  }

  function onRatioLockToggle() {
    if (ratioLock.checked) {
      if (state.targetW && state.targetH) state.lockRatio = state.targetW / state.targetH;
      setRatio(state.lockRatio || NaN);
    } else {
      state.lockRatio = null;
      setRatio(NaN);
    }
    updateRatioReadout();
    scheduleRefresh();
  }

  // 把当前面板选择应用到裁剪框
  function applyCurrentToCropper() {
    if (isCircleMode()) {
      const diameter = parseInt(inW.value, 10) || 500;
      inW.value = inH.value = diameter;
      state.targetW = state.targetH = diameter;
      state.lockRatio = 1;
      ratioLock.checked = true;
      setRatio(1);
    } else if (platformSel.value === "custom") {
      ratioLock.checked = false;
      state.lockRatio = null;
      setRatio(NaN);
    } else {
      const it = PRESET_MAP[presetSel.value];
      if (it) {
        inW.value = it.w; inH.value = it.h;
        state.targetW = it.w; state.targetH = it.h;
        state.lockRatio = it.w / it.h;
        ratioLock.checked = true;
        setRatio(state.lockRatio);
      }
    }
    updateRatioReadout();
  }

  // ---------- 上传 ----------
  function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) { alert(t("err_file")); return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      cropImg.src = e.target.result;
      dropZone.style.display = "none";
      reUpload.style.display = "inline-block";
      cropStage.style.display = "block";
      emptyHint.style.display = "none";
      state.layers = [];          // 换图重置文字图层（模板可重新套用）
      state.selLayer = null;
      renderLayerList();
      if (tpEmpty) tpEmpty.style.display = "";  // 右半预览区恢复空态提示
      if (tpImg) { tpImg.removeAttribute("src"); tpImg.style.width = ""; tpImg.style.height = ""; }
      tpOverlay.innerHTML = "";
      // 窄屏：上传成功后自动收起①②③，裁剪区立即可见（③ 收起后仍保留"添加文字/套模板"操作条）
      setPanelCollapsed($("#panelPreset"), true);
      setPanelCollapsed($("#panelExport"), true);
      setPanelCollapsed($("#textPanel"), true);
      if (cropper) cropper.destroy();
      cropper = new Cropper(cropImg, {
        viewMode: 1, autoCropArea: 0.85, background: true,
        responsive: true, checkOrientation: true,
        // 手机上没有鼠标滚轮：默认 crop 模式下拖拽是"重画选区"，会让人觉得图动不了。
        // 窄屏改为 move 模式——拖图片即移动，裁剪框靠四角手柄调整，双指缩放图片。
        dragMode: isNarrow() ? "move" : "crop",
        toggleDragModeOnDblclick: false,
        zoomOnTouch: true, zoomOnWheel: true,
        ready() { applyCurrentToCropper(); scheduleRefresh(); },
        crop() { updateRatioReadout(); scheduleRefresh(); }
      });
      // 并排布局下，裁剪区宽度会随文字预览显隐/断点切换而变化；
      // cropper 的 responsive 只监听 window resize，此处用 ResizeObserver 兜底触发重排，保证两栏对齐
      if (window.ResizeObserver) {
        if (cropObserver) cropObserver.disconnect();
        let lastW = 0, lastH = 0;
        cropObserver = new ResizeObserver(() => {
          const w = cropStage.clientWidth, h = cropStage.clientHeight;
          if (w && h && (w !== lastW || h !== lastH)) {
            lastW = w; lastH = h;
            clearTimeout(cropObserver._t);
            cropObserver._t = setTimeout(() => {
              if (cropper) window.dispatchEvent(new Event("resize"));
            }, 80);
          }
        });
        cropObserver.observe(cropStage);
      }
      // 窄屏：上传后把裁剪区滚到视口上方（留一点边距），裁剪区 + 预览区一次性进入视野
      if (isNarrow()) {
        setTimeout(() => {
          if (!cropStage || cropStage.style.display === "none") return;
          const top = window.scrollY + cropStage.getBoundingClientRect().top - 56;
          window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
        }, 120);
      }
    };
    reader.readAsDataURL(file);
  }

  function onDrop(e) {
    e.preventDefault();
    dropZone.classList.remove("drag");
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) loadFile(file);
  }

  // ---------- 文字图层模型 ----------
  function defaultLayer() {
    return {
      id: ++layerSeq, text: t("default_text"), xPct: 50, yPct: 50,
      fontPct: 6, color: "#ffffff", bold: true, align: "center",
      opacity: 1, rotation: 0, boxWpct: 0,
      bgOn: false, bgColor: "#000000", bgOpacity: 0.5, tiled: false
    };
  }
  const selLayer = () => state.layers.find((l) => l.id === state.selLayer) || null;

  function addLayer() {
    const l = defaultLayer();
    state.layers.push(l);
    selectLayer(l.id);
    renderTextPreview();
  }
  function delLayer(i) {
    state.layers.splice(i, 1);
    if (state.selLayer && !state.layers.some((l) => l.id === state.selLayer)) state.selLayer = null;
    renderLayerList();
    renderTextPreview();
  }
  function moveLayer(i, d) {
    const j = i + d;
    if (j < 0 || j >= state.layers.length) return;
    [state.layers[i], state.layers[j]] = [state.layers[j], state.layers[i]];
    renderLayerList();
  }
  function dupLayer(i) {
    const copy = { ...state.layers[i], id: ++layerSeq };
    state.layers.splice(i + 1, 0, copy);
    selectLayer(copy.id);
    renderTextPreview();
  }

  function renderLayerList() {
    layerList.innerHTML = "";
    if (!state.layers.length) {
      layerList.innerHTML = '<li class="muted tiny">' + escapeHtml(t("layer_empty")) + "</li>";
      layerEditor.style.display = "none";
      return;
    }
    state.layers.forEach((l, i) => {
      const li = document.createElement("li");
      li.className = "layer-item" + (l.id === state.selLayer ? " active" : "");
      const name = (l.text || t("layer_untitled")).split("\n")[0].slice(0, 12) || t("layer_untitled");
      const nm = document.createElement("span");
      nm.className = "li-name";
      nm.innerHTML = escapeHtml(name) + (l.tiled ? escapeHtml(t("layer_watermark")) : "");
      li.appendChild(nm);
      const mk = (t, cls, title, fn) => {
        const b = document.createElement("button");
        b.textContent = t; b.className = "li-btn" + (cls ? " " + cls : "");
        if (title) b.title = title;
        b.addEventListener("click", (ev) => { ev.stopPropagation(); fn(); });
        li.appendChild(b);
      };
      mk("↑", "", t("move_up"), () => moveLayer(i, -1));
      mk("↓", "", t("move_down"), () => moveLayer(i, 1));
      mk("⧉", "", t("duplicate"), () => dupLayer(i));
      mk("✕", "del", t("delete"), () => delLayer(i));
      li.addEventListener("click", () => selectLayer(l.id));
      layerList.appendChild(li);
    });
  }

  function selectLayer(id) {
    state.selLayer = id;
    const l = selLayer();
    if (!l) { layerEditor.style.display = "none"; renderLayerList(); return; }
    layerEditor.style.display = "block";
    layerText.value = l.text;
    layerFont.value = l.fontPct; layerFontVal.textContent = l.fontPct + "%";
    layerColor.value = l.color;
    layerAlign.value = l.align;
    layerOpacity.value = l.opacity; layerOpacityVal.textContent = Math.round(l.opacity * 100) + "%";
    layerRotation.value = l.rotation; layerRotationVal.textContent = l.rotation + "°";
    layerBoxW.value = l.boxWpct; layerBoxWVal.textContent = l.boxWpct + "%";
    layerBold.checked = l.bold;
    layerBg.checked = l.bgOn; bgRow.style.display = l.bgOn ? "flex" : "none";
    layerBgColor.value = l.bgColor;
    layerBgOpacity.value = l.bgOpacity; layerBgOpacityVal.textContent = Math.round(l.bgOpacity * 100) + "%";
    layerTiled.checked = l.tiled;
    renderLayerList();
  }

  // 图层编辑输入 → 实时写回 + 刷新预览（不重建 overlay，避免打断拖拽）
  function bindLayerInputs() {
    addLayerBtn.addEventListener("click", addLayer);
    saveTemplateBtn.addEventListener("click", saveTemplate);
    templateSel.addEventListener("change", (e) => applyTemplate(e.target.value));

    const live = (el, key, label, transform) => {
      el.addEventListener("input", () => {
        const l = selLayer(); if (!l) return;
        const v = transform ? transform(el.value) : el.value;
        l[key] = v;
        if (label) label(el.value);
        renderTextPreview();
      });
    };
    layerText.addEventListener("input", () => { const l = selLayer(); if (!l) return; l.text = layerText.value; renderTextPreview(); });
    live(layerFont, "fontPct", (v) => layerFontVal.textContent = v + "%", (v) => parseFloat(v));
    layerColor.addEventListener("input", () => { const l = selLayer(); if (!l) return; l.color = layerColor.value; renderTextPreview(); });
    layerAlign.addEventListener("change", () => { const l = selLayer(); if (!l) return; l.align = layerAlign.value; renderTextPreview(); });
    live(layerOpacity, "opacity", (v) => layerOpacityVal.textContent = Math.round(v * 100) + "%", (v) => parseFloat(v));
    live(layerRotation, "rotation", (v) => layerRotationVal.textContent = v + "°", (v) => parseInt(v, 10));
    live(layerBoxW, "boxWpct", (v) => layerBoxWVal.textContent = v + "%", (v) => parseInt(v, 10));
    layerBold.addEventListener("change", () => { const l = selLayer(); if (!l) return; l.bold = layerBold.checked; renderTextPreview(); });
    layerBg.addEventListener("change", () => {
      const l = selLayer(); if (!l) return; l.bgOn = layerBg.checked;
      bgRow.style.display = layerBg.checked ? "flex" : "none"; renderTextPreview();
    });
    layerBgColor.addEventListener("input", () => { const l = selLayer(); if (!l) return; l.bgColor = layerBgColor.value; renderTextPreview(); });
    live(layerBgOpacity, "bgOpacity", (v) => layerBgOpacityVal.textContent = Math.round(v * 100) + "%", (v) => parseFloat(v));
    layerTiled.addEventListener("change", () => { const l = selLayer(); if (!l) return; l.tiled = layerTiled.checked; renderTextPreview(); });
  }

  // ---------- 模板 ----------
  const BUILTIN_TEMPLATES = {
    zh: {
      "封面标题+署名": [
        { text: "在这里输入标题", xPct: 50, yPct: 12, fontPct: 8, color: "#ffffff", bold: true, align: "center", opacity: 1, rotation: 0, boxWpct: 90, bgOn: true, bgColor: "#000000", bgOpacity: 0.45, tiled: false },
        { text: "@你的署名", xPct: 88, yPct: 92, fontPct: 4, color: "#ffffff", bold: false, align: "right", opacity: 0.92, rotation: 0, boxWpct: 0, bgOn: false, bgColor: "#000000", bgOpacity: 0.5, tiled: false }
      ],
      "居中水印": [
        { text: "仅供预览 · 请勿转载", xPct: 50, yPct: 50, fontPct: 5, color: "#ffffff", bold: false, align: "center", opacity: 0.18, rotation: -30, boxWpct: 0, bgOn: false, bgColor: "#000000", bgOpacity: 0.5, tiled: true }
      ]
    },
    en: {
      "Cover title + credit": [
        { text: "Your title here", xPct: 50, yPct: 12, fontPct: 8, color: "#ffffff", bold: true, align: "center", opacity: 1, rotation: 0, boxWpct: 90, bgOn: true, bgColor: "#000000", bgOpacity: 0.45, tiled: false },
        { text: "@yourname", xPct: 88, yPct: 92, fontPct: 4, color: "#ffffff", bold: false, align: "right", opacity: 0.92, rotation: 0, boxWpct: 0, bgOn: false, bgColor: "#000000", bgOpacity: 0.5, tiled: false }
      ],
      "Centered watermark": [
        { text: "Preview only · Do not redistribute", xPct: 50, yPct: 50, fontPct: 5, color: "#ffffff", bold: false, align: "center", opacity: 0.18, rotation: -30, boxWpct: 0, bgOn: false, bgColor: "#000000", bgOpacity: 0.5, tiled: true }
      ]
    }
  };
  const TPL_KEY = "imgcropper_templates";
  function loadTemplates() {
    try { return JSON.parse(localStorage.getItem(TPL_KEY)) || {}; } catch (e) { return {}; }
  }
  function buildTemplateSel() {
    templateSel.innerHTML = `<option value="">${t("tpl_placeholder")}</option>`;
    const builtins = BUILTIN_TEMPLATES[getLang()] || BUILTIN_TEMPLATES.zh;
    Object.keys(builtins).forEach((k) => {
      const o = document.createElement("option"); o.value = k; o.textContent = t("tpl_builtin") + k; templateSel.appendChild(o);
    });
    const saved = loadTemplates();
    Object.keys(saved).forEach((k) => {
      const o = document.createElement("option"); o.value = k; o.textContent = t("tpl_mine") + k; templateSel.appendChild(o);
    });
  }
  function applyTemplate(name) {
    if (!name) return;
    const builtins = BUILTIN_TEMPLATES[getLang()] || BUILTIN_TEMPLATES.zh;
    const tpl = builtins[name] || loadTemplates()[name];
    if (!tpl) return;
    state.layers = tpl.map((o) => ({ ...o, id: ++layerSeq }));
    selectLayer(state.layers[0] ? state.layers[0].id : null);
    renderTextPreview();
  }
  function saveTemplate() {
    if (!state.layers.length) { alert(t("err_no_layer")); return; }
    const name = prompt(t("tpl_prompt"), t("tpl_default"));
    if (!name) return;
    const all = loadTemplates();
    all[name] = state.layers.map(({ id, ...rest }) => rest);
    localStorage.setItem(TPL_KEY, JSON.stringify(all));
    buildTemplateSel();
    templateSel.value = name;
  }

  // ---------- 文字绘制 ----------
  function wrapText(ctx, text, maxWidth) {
    const out = [];
    (text || "").split("\n").forEach((para) => {
      if (para === "") { out.push(""); return; }
      let line = "";
      for (const ch of para) {
        const test = line + ch;
        if (maxWidth && ctx.measureText(test).width > maxWidth && line) { out.push(line); line = ch; }
        else line = test;
      }
      if (line) out.push(line);
    });
    return out;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawLayer(ctx, layer, W, H) {
    if (layer.tiled) { drawTiled(ctx, layer, W, H); return; }
    const fontSize = layer.fontPct / 100 * W;
    const boxW = layer.boxWpct > 0 ? layer.boxWpct / 100 * W : 0;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.font = `${layer.bold ? "bold " : ""}${fontSize}px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.textBaseline = "top";
    ctx.textAlign = layer.align;
    ctx.fillStyle = layer.color;
    const x = layer.xPct / 100 * W;
    const y = layer.yPct / 100 * H;
    if (layer.rotation) {
      ctx.translate(x, y); ctx.rotate(layer.rotation * Math.PI / 180); ctx.translate(-x, -y);
    }
    const lines = wrapText(ctx, layer.text, boxW);
    const lineH = fontSize * 1.25;
    if (layer.bgOn) {
      let maxW = 0;
      lines.forEach((l) => { maxW = Math.max(maxW, ctx.measureText(l).width); });
      const padX = fontSize * 0.3, padY = fontSize * 0.2;
      let bx = x;
      if (layer.align === "center") bx = x - maxW / 2;
      else if (layer.align === "right") bx = x - maxW;
      ctx.save();
      ctx.globalAlpha = layer.opacity * layer.bgOpacity;
      ctx.fillStyle = layer.bgColor;
      roundRect(ctx, bx - padX, y - padY, maxW + padX * 2, lines.length * lineH + padY * 2, fontSize * 0.15);
      ctx.fill();
      ctx.restore();
    }
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
    ctx.restore();
  }
  function drawTiled(ctx, layer, W, H) {
    const fontSize = layer.fontPct / 100 * W;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.font = `${layer.bold ? "bold " : ""}${fontSize}px "PingFang SC","Microsoft YaHei",sans-serif`;
    ctx.fillStyle = layer.color;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const angle = (layer.rotation || -30) * Math.PI / 180;
    const stepX = Math.max(fontSize * 4, ctx.measureText(layer.text).width + fontSize * 4);
    const stepY = fontSize * 3;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle);
    const diag = Math.sqrt(W * W + H * H);
    for (let yy = -diag; yy <= diag; yy += stepY) {
      const off = (Math.round(yy / stepY) % 2) * stepX / 2;
      for (let xx = -diag; xx <= diag; xx += stepX) ctx.fillText(layer.text, xx + off, yy);
    }
    ctx.restore();
  }
  function composeText(srcCanvas, layers) {
    const c = document.createElement("canvas");
    c.width = srcCanvas.width; c.height = srcCanvas.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(srcCanvas, 0, 0);
    (layers || []).forEach((l) => drawLayer(ctx, l, c.width, c.height));
    return c;
  }

  function applyCircleMask(canvas) {
    if (!isCircleMode()) return canvas;
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return canvas;
  }

  // ---------- 文字预览（叠层可拖拽） ----------
  function renderTextPreview() {
    if (!cropper) return;
    const canvas = cropper.getCroppedCanvas(currentOpts());
    if (!canvas) return;
    if (tpEmpty) tpEmpty.style.display = "none";
    tpImg.parentElement.classList.toggle("circle-preview", isCircleMode());
    tpImg.onload = () => { fitPreviewImg(); buildOverlay(); };
    tpImg.src = applyCircleMask(composeText(canvas, state.layers)).toDataURL("image/png");
  }
  // 预览图按衬底可用空间等比缩放（contain）：纯 CSS 的百分比限高在嵌套 flex 中会 cyclic 失效，
  // 且 overlay 必须贴合图片渲染框，故用实测尺寸赋值；tp-inner 为 inline-block 会跟随图片盒，
  // overlay 与拖拽/字号基准自动保持重合
  function fitPreviewImg() {
    const availW = tpImageWrap.clientWidth - 16;   // 衬底左右 padding 8+8
    const availH = tpImageWrap.clientHeight - 16;  // 衬底上下 padding 8+8
    if (availW <= 0 || availH <= 0) return;
    tpImg.style.width = ""; tpImg.style.height = "";
    const natW = tpImg.naturalWidth || tpImg.clientWidth;
    const natH = tpImg.naturalHeight || tpImg.clientHeight;
    if (!natW || !natH) return;
    const scale = Math.min(availW / natW, availH / natH, 1);
    if (scale < 1) {
      tpImg.style.width = Math.round(natW * scale) + "px";
      tpImg.style.height = Math.round(natH * scale) + "px";
    }
  }
  function buildOverlay() {
    tpOverlay.innerHTML = "";
    const pw = tpImg.clientWidth || 1;
    state.layers.forEach((l) => {
      const div = document.createElement("div");
      div.className = "tp-text" + (l.tiled ? " tiled" : "") + (l.id === state.selLayer ? " sel" : "");
      div.textContent = l.text;
      const tx = l.align === "center" ? "-50%" : l.align === "right" ? "-100%" : "0";
      div.style.left = l.xPct + "%";
      div.style.top = l.yPct + "%";
      div.style.transform = `translate(${tx},0) rotate(${l.rotation}deg)`;
      div.style.fontSize = (l.fontPct / 100 * pw) + "px";
      div.style.color = l.color;
      div.style.fontWeight = l.bold ? "bold" : "normal";
      div.style.textAlign = l.align;
      if (l.boxWpct > 0) div.style.maxWidth = (l.boxWpct / 100 * pw) + "px";
      if (l.bgOn) { div.style.background = hexA(l.bgColor, l.bgOpacity * l.opacity); div.style.padding = "0.2em 0.4em"; }
      makeDraggable(div, l);
      tpOverlay.appendChild(div);
    });
  }
  function makeDraggable(div, layer) {
    div.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      selectLayer(layer.id);
      const rect = tpOverlay.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY, ox = layer.xPct, oy = layer.yPct;
      const mv = (ev) => {
        layer.xPct = clamp(ox + (ev.clientX - sx) / rect.width * 100, -20, 120);
        layer.yPct = clamp(oy + (ev.clientY - sy) / rect.height * 100, -20, 120);
        div.style.left = layer.xPct + "%";
        div.style.top = layer.yPct + "%";
      };
      const up = () => {
        document.removeEventListener("pointermove", mv);
        document.removeEventListener("pointerup", up);
      };
      document.addEventListener("pointermove", mv);
      document.addEventListener("pointerup", up);
    });
  }

  // ---------- 导出参数 / 大小预估 ----------
  function currentOpts() {
    if (ratioLock.checked && state.targetW && state.targetH) {
      return { width: state.targetW, height: state.targetH, imageSmoothingEnabled: true, imageSmoothingQuality: "high" };
    }
    return {};  // 自由模式：按裁剪框自然尺寸输出
  }

  function computeEstimate() {
    if (!cropper) { sizeEst.textContent = t("size_need_upload"); return; }
    const canvas = cropper.getCroppedCanvas(currentOpts());
    if (!canvas) { sizeEst.textContent = "—"; return; }
    const composed = applyCircleMask(composeText(canvas, state.layers));
    const fmt = fmtSel.value;
    const q = fmt === "image/png" ? undefined : parseFloat(quality.value);
    composed.toBlob((blob) => {
      if (!blob) { sizeEst.textContent = "—"; return; }
      sizeEst.textContent = `${(blob.size / 1024).toFixed(0)} KB（${composed.width}×${composed.height}px）`;
    }, fmt, q);
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => { computeEstimate(); renderTextPreview(); }, 200);
  }
  function scheduleEstimate() {
    clearTimeout(estTimer);
    estTimer = setTimeout(computeEstimate, 250);
  }

  // ---------- 导出（结果即所见：直接下载，底部按钮展示实际尺寸并可再次下载） ----------
  function doExport() {
    if (!cropper) { alert(t("err_no_image")); return; }
    const opts = currentOpts();
    const canvas = cropper.getCroppedCanvas(opts);
    if (!canvas) { alert(t("err_crop")); return; }
    const composed = applyCircleMask(composeText(canvas, state.layers));
    const fmt = fmtSel.value;
    const q = fmt === "image/png" ? undefined : parseFloat(quality.value);
    const ext = fmt === "image/png" ? "png" : fmt === "image/jpeg" ? "jpg" : "webp";
    composed.toBlob((blob) => {
      if (!blob) { alert(t("err_export")); return; }
      if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
      lastBlobUrl = URL.createObjectURL(blob);
      dlLink.href = lastBlobUrl;
      dlLink.download = `cropped-${composed.width}x${composed.height}.${ext}`;
      dlLink.textContent =
        t("dl_text_with").replace("%s", `${composed.width}×${composed.height} · ${(blob.size / 1024).toFixed(0)} KB`);
      dlLink.click();  // 导出后直接触发下载
    }, fmt, q);
  }

  // ---------- 面板折叠（窄屏手风琴；桌面端始终展开） ----------
  // 痛点：手机端左栏三块面板 + 上传/裁剪/预览竖着堆，页面无限长。
  // 方案：≤860px 时面板标题变为可点击折叠头，设置类操作完成自动收起，把屏幕让给图片区；
  //       桌面端标题不可点、面板恒定展开。
  const mqNarrow = window.matchMedia ? window.matchMedia("(max-width: 860px)") : null;
  const isNarrow = () => !!(mqNarrow && mqNarrow.matches);
  let autoCollapseTimer = null;

  function setPanelCollapsed(panel, collapsed) {
    if (panel) panel.classList.toggle("collapsed", collapsed);
  }
  // 窄屏下：规格/导出设置操作停止 900ms 后自动收起（"设置好了就折叠"）
  function scheduleAutoCollapse() {
    if (!isNarrow()) return;
    clearTimeout(autoCollapseTimer);
    autoCollapseTimer = setTimeout(() => {
      setPanelCollapsed($("#panelPreset"), true);
      setPanelCollapsed($("#panelExport"), true);
    }, 900);
  }
  function bindPanelCollapse() {
    document.querySelectorAll(".panel").forEach((p) => {
      const head = p.querySelector(".panel-head");
      if (!head) return;
      head.addEventListener("click", () => {
        if (!isNarrow()) return;  // 桌面端标题不可点，保持展开
        p.classList.toggle("collapsed");
      });
    });
    // 断点切换：清折叠态；裁剪交互模式随之切换（窄屏 move / 桌面 crop）
    if (mqNarrow && mqNarrow.addEventListener) {
      mqNarrow.addEventListener("change", (ev) => {
        if (!ev.matches) {
          document.querySelectorAll(".panel.collapsed").forEach((p) => p.classList.remove("collapsed"));
        }
        if (cropper) {
          cropper.setDragMode(ev.matches ? "move" : "crop");
          window.dispatchEvent(new Event("resize"));
        }
      });
    }
  }

  // ---------- 绑定 ----------
  function bind() {
    buildPlatformSelect();
    buildFormatSelect();
    buildTemplateSel();
    bindLayerInputs();
    bindPanelCollapse();

    fileInput.addEventListener("change", (e) => loadFile(e.target.files[0]));
    reUpload.addEventListener("click", () => fileInput.click());
    dropZone.addEventListener("click", () => fileInput.click());
    dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("drag"); });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag"));
    dropZone.addEventListener("drop", onDrop);

    platformSel.addEventListener("change", () => { onPlatformChange(); scheduleAutoCollapse(); });
    presetSel.addEventListener("change", () => { onPresetChange(); scheduleAutoCollapse(); });
    inW.addEventListener("input", () => { onSizeInput("w"); scheduleAutoCollapse(); });
    inH.addEventListener("input", () => { onSizeInput("h"); scheduleAutoCollapse(); });
    ratioLock.addEventListener("change", onRatioLockToggle);

    fmtSel.addEventListener("change", () => {
      qualityRow.style.display = fmtSel.value === "image/png" ? "none" : "flex";
      scheduleAutoCollapse();
    });
    quality.addEventListener("input", () => {
      qualityVal.textContent = Math.round(quality.value * 100) + "%";
      scheduleEstimate();
      scheduleAutoCollapse();
    });

    exportBtn.addEventListener("click", () => {
      doExport();
      setPanelCollapsed($("#panelExport"), true);  // 导出完成即收起，窄屏下直接看到结果
    });
    dlLink.addEventListener("click", (e) => {
      if (!lastBlobUrl) { e.preventDefault(); doExport(); }  // 尚未导出过：先执行导出（完成后自动下载）
    });
    window.addEventListener("resize", () => { if (cropper) { fitPreviewImg(); buildOverlay(); } });

    qualityRow.style.display = fmtSel.value === "image/png" ? "none" : "flex";
    onPlatformChange();
    updateRatioReadout();
    renderLayerList();

    // 多语言：初始渲染当前语言文案/元信息/速查表；主题 / 侧栏 / 语言切换
    applyI18n(false);
    bindChrome();
  }

  document.addEventListener("DOMContentLoaded", bind);
})();
