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
  // 批量处理
  const batchBar    = $("#batchBar");
  const batchExportBtn = $("#batchExportBtn");
  const batchCountEl  = $("#batchCount");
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
  // 批量队列：{ id, name, src, crop }；crop 为归一化坐标 {x,y,w,h}（相对自然尺寸）
  // 归一化是「同规格」的关键：第一张调好的裁剪框按比例套到所有图，不会因尺寸不同而错位
  const batch = [];
  let batchIndex = -1;
  let batchSeq = 0;
  // 人群页配置（只显示该人群的平台/规格；all 页为 null → 保持全平台）
  const PC = window.PAGE_CONFIG || {};
  const pageKeys = (PC.platforms && PC.platforms.length) ? PC.platforms : null;
  // 人群页一律不显示平台选择：规格下拉扁平列出该人群全部规格（多平台带平台名前缀）
  function isCustomMode() { return presetSel.value === "custom"; }

  // 左侧作品导航由 yufeng 的 rail.css / rail.js 远程提供（单一来源）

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
    // 语言切换（同步 <html lang>，远程 rail.js  observes 该属性并重渲染侧栏）
    const langToggle = $("#langToggle");
    if (langToggle) {
      langToggle.addEventListener("click", () => {
        const next = getLang() === "zh" ? "en" : "zh";
        setLang(next);
        document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
        applyI18n(true);
        updateRatioReadout();
        renderLayerList();
      });
    }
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
  // 平台选择区在所有页面隐藏：人群页已限定平台范围，规格下拉扁平列出全部规格
  function buildPlatformSelect() {
    const platField = $("#platformField");
    if (platField) { platField.style.display = "none"; platField.setAttribute("hidden", ""); }
    // 保留一个内部默认平台值，供 onPlatformChange 取用；不对用户可见
    platformSel.innerHTML = "";
    const keys = pageKeys || PLATFORM_ORDER;
    keys.forEach((k) => {
      const o = document.createElement("option");
      o.value = k; o.textContent = tName(PRESETS[k].label);
      platformSel.appendChild(o);
    });
  }

  // 规格下拉：扁平列出人群范围内所有平台的规格；多平台时选项带「平台名 ·」前缀
  function buildSpecSelect(platformKey) {
    presetSel.innerHTML = "";
    const keys = pageKeys || (platformKey && platformKey !== "custom" ? [platformKey] : PLATFORM_ORDER);
    const multi = keys.length > 1;
    keys.forEach((k) => {
      const p = PRESETS[k];
      if (!p) return;
      p.items.forEach((it) => {
        const o = document.createElement("option");
        o.value = it.id;
        const nm = tName(it.name);
        const base = nm.includes(":") ? nm : `${nm} ${cleanRatio(it.w, it.h)}`;
        o.textContent = multi ? `${tName(p.label)} · ${base}` : base;
        presetSel.appendChild(o);
      });
    });
    // 自定义尺寸兜底（任意尺寸）
    const oc = document.createElement("option");
    oc.value = "custom";
    oc.textContent = t("custom_opt");
    presetSel.appendChild(oc);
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
    const rows = (PC.specRows && PC.specRows.length) ? PC.specRows : SPEC_ROWS;
    rows.forEach(([pk, iid]) => {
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

  // 交叉导流：列出其余人群页，当前页自动排除；链接带 lang/theme 接力
  function renderCrossLinks() {
    const box = $("#crossLinks");
    if (!box || !window.ALL_PAGES) return;
    const cur = (PC && PC.id) || "all";
    const lang = getLang();
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    let html = `<h2>${escapeHtml(t("cross_h2"))}</h2><p class="muted">${escapeHtml(t("cross_sub"))}</p><div class="cross-grid">`;
    window.ALL_PAGES.forEach((p) => {
      if (p.id === cur) return;
      const label = escapeHtml(lang === "zh" ? p.zh : p.en);
      html += `<a class="cross-item" href="${p.id}.html?lang=${lang}&theme=${theme}">${label}<span class="cross-arrow">→</span></a>`;
    });
    html += "</div>";
    box.innerHTML = html;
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

    // 速查表 + 交叉导流 + 批量队列（文案随语言刷新）
    renderSpecTable();
    renderCrossLinks();
    renderBatchBar();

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
    // 返回导航页按钮：带 lang/theme 接力，语言/主题切换后同步更新
    const backHome = $("#backHome");
    if (backHome) backHome.setAttribute("href", `index.html?lang=${lang}&theme=${document.documentElement.getAttribute("data-theme") || "dark"}`);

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
    if (!it) {
      // 规格下拉里的「自定义尺寸」选项（单平台人群页）
      if (presetSel.value === "custom") {
        applyPresetShape(null);
        customHint.style.display = "block";
        ratioLock.checked = false;
        state.lockRatio = null;
        inW.value = ""; inH.value = "";
        state.targetW = state.targetH = null;
        setRatio(NaN);
        updateRatioReadout();
      }
      return;
    }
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
    if (isCustomMode() && state.targetW && state.targetH) {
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
    } else if (isCustomMode()) {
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

  // ---------- 上传（支持多图批量） ----------
  function normalizedRatio() {
    const r = state.lockRatio;
    return (r && isFinite(r) && r > 0) ? r : 1;
  }
  // 未定制图片的默认归一化裁剪框：居中、满足目标比例、约占画面 85%（与 Cropper autoCropArea 观感一致）
  function defaultCrop(ratio) {
    const max = 0.85;
    let w, h;
    if (ratio >= 1) { w = max; h = w / ratio; if (h > max) { h = max; w = h * ratio; } }
    else { h = max; w = h * ratio; if (w > max) { w = max; h = w / ratio; } }
    return { x: (1 - w) / 2, y: (1 - h) / 2, w: w, h: h };
  }

  function loadFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith("image/"));
    if (!files.length) { alert(t("err_file")); return; }
    Promise.all(files.map((f) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve({ name: f.name || "image", src: e.target.result });
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(f);
    }))).then((loaded) => {
      const items = loaded.filter(Boolean);
      if (!items.length) { alert(t("err_file")); return; }
      const fresh = batch.length === 0;
      if (!fresh) saveCurrentCrop();
      // 同规格：后加入的图沿用第一张已调好的裁剪框（归一化），保证整套图取景一致
      const template = batch.length ? (batch[0].crop || defaultCrop(normalizedRatio())) : null;
      items.forEach((it) => batch.push({
        id: ++batchSeq, name: it.name, src: it.src, crop: template ? { ...template } : null
      }));
      if (fresh) {
        state.layers = []; state.selLayer = null;
        renderLayerList();
        if (tpEmpty) tpEmpty.style.display = "";
        if (tpImg) { tpImg.removeAttribute("src"); tpImg.style.width = ""; tpImg.style.height = ""; }
        tpOverlay.innerHTML = "";
        batchIndex = 0;
      } else if (batchIndex < 0) batchIndex = 0;
      renderBatchBar();
      showBatchItem(batchIndex);
    });
  }
  function loadFile(file) { loadFiles([file]); }

  // 把当前 Cropper 裁剪框存成归一化坐标（相对图片自然尺寸）
  function saveCurrentCrop() {
    if (!cropper || batchIndex < 0 || !batch[batchIndex]) return;
    const d = cropper.getData();
    const nw = cropImg.naturalWidth, nh = cropImg.naturalHeight;
    if (!nw || !nh || !d || !d.width || !d.height) return;
    batch[batchIndex].crop = {
      x: d.x / nw, y: d.y / nh, w: d.width / nw, h: d.height / nh
    };
  }

  // 切换队列中的主图；批量模式下文字图层共用，不随切图清空
  function showBatchItem(i) {
    if (i < 0 || i >= batch.length) return;
    saveCurrentCrop();
    batchIndex = i;
    const item = batch[i];
    cropImg.src = item.src;
    dropZone.style.display = "none";
    reUpload.style.display = "inline-block";
    cropStage.style.display = "block";
    emptyHint.style.display = "none";
    renderLayerList();
    if (tpEmpty) tpEmpty.style.display = "";
    if (tpImg) { tpImg.removeAttribute("src"); tpImg.style.width = ""; tpImg.style.height = ""; }
    tpOverlay.innerHTML = "";
    // 窄屏：上传成功后自动收起①②③，裁剪区立即可见
    setPanelCollapsed($("#panelPreset"), true);
    setPanelCollapsed($("#panelExport"), true);
    setPanelCollapsed($("#textPanel"), true);
    if (cropper) cropper.destroy();
    cropper = new Cropper(cropImg, {
      viewMode: 1, autoCropArea: 0.85, background: true,
      responsive: true, checkOrientation: true,
      dragMode: isNarrow() ? "move" : "crop",
      toggleDragModeOnDblclick: false,
      zoomOnTouch: true, zoomOnWheel: true,
      ready() {
        const nw = cropImg.naturalWidth, nh = cropImg.naturalHeight;
        if (item.crop && nw && nh) {
          cropper.setData({
            x: item.crop.x * nw, y: item.crop.y * nh,
            width: item.crop.w * nw, height: item.crop.h * nh
          });
        } else {
          applyCurrentToCropper();
        }
        // 首张图定下取景后，同步给所有尚未定制的图（同规格）
        saveCurrentCrop();
        const tpl = batch[batchIndex] && batch[batchIndex].crop;
        if (tpl) batch.forEach((b) => { if (!b.crop) b.crop = { ...tpl }; });
        scheduleRefresh();
      },
      crop() { updateRatioReadout(); scheduleRefresh(); }
    });
    if (window.ResizeObserver) {
      if (cropObserver) cropObserver.disconnect();
      let lastW = 0, lastH = 0;
      cropObserver = new ResizeObserver(() => {
        const w = cropStage.clientWidth, h = cropStage.clientHeight;
        if (w && h && (w !== lastW || h !== lastH)) {
          lastW = w; lastH = h;
          clearTimeout(cropObserver._t);
          cropObserver._t = setTimeout(() => { if (cropper) window.dispatchEvent(new Event("resize")); }, 80);
        }
      });
      cropObserver.observe(cropStage);
    }
    if (isNarrow()) {
      setTimeout(() => {
        if (!cropStage || cropStage.style.display === "none") return;
        const top = window.scrollY + cropStage.getBoundingClientRect().top - 56;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }, 120);
    }
  }

  function renderBatchBar() {
    if (!batchBar) return;
    if (batch.length < 2) {
      batchBar.style.display = "none";
      if (batchExportBtn) batchExportBtn.style.display = "none";
      return;
    }
    batchBar.style.display = "block";
    if (batchExportBtn) batchExportBtn.style.display = "";
    if (batchCountEl) batchCountEl.textContent = batch.length;
    batchBar.innerHTML =
      '<div class="batch-head"><strong>' + escapeHtml(t("batch_label")) + ' · ' +
      escapeHtml(t("batch_count").replace("%s", batch.length)) + '</strong>' +
      '<button id="batchClear" class="batch-clear" type="button">' + escapeHtml(t("batch_clear")) + '</button></div>' +
      '<p class="muted tiny">' + escapeHtml(t("batch_tip")) + '</p><div class="batch-items"></div>';
    const itemsBox = batchBar.querySelector(".batch-items");
    batch.forEach((b, i) => {
      const div = document.createElement("div");
      div.className = "batch-item" + (i === batchIndex ? " active" : "");
      div.title = b.name;
      const im = document.createElement("img"); im.src = b.src; im.alt = b.name;
      const nm = document.createElement("span"); nm.className = "bi-name"; nm.textContent = b.name;
      const del = document.createElement("button");
      del.className = "bi-del"; del.type = "button"; del.textContent = "×"; del.title = t("batch_remove");
      del.addEventListener("click", (ev) => { ev.stopPropagation(); removeBatchItem(i); });
      div.appendChild(im); div.appendChild(nm); div.appendChild(del);
      div.addEventListener("click", () => { if (i !== batchIndex) { showBatchItem(i); renderBatchBar(); } });
      itemsBox.appendChild(div);
    });
    const clearBtn = batchBar.querySelector("#batchClear");
    if (clearBtn) clearBtn.addEventListener("click", clearBatch);
  }

  function removeBatchItem(i) {
    saveCurrentCrop();
    batch.splice(i, 1);
    if (!batch.length) { clearBatch(); return; }
    if (batchIndex >= batch.length) batchIndex = batch.length - 1;
    else if (i < batchIndex) batchIndex--;
    renderBatchBar();
    showBatchItem(batchIndex);
  }

  function clearBatch() {
    batch.length = 0; batchIndex = -1;
    if (cropper) { cropper.destroy(); cropper = null; }
    cropImg.removeAttribute("src");
    cropStage.style.display = "none";
    dropZone.style.display = "";
    reUpload.style.display = "none";
    emptyHint.style.display = "";
    if (batchBar) batchBar.style.display = "none";
    if (batchExportBtn) batchExportBtn.style.display = "none";
    if (tpImg) { tpImg.removeAttribute("src"); tpImg.style.width = ""; tpImg.style.height = ""; }
    if (tpEmpty) tpEmpty.style.display = "";
    tpOverlay.innerHTML = "";
    sizeEst.textContent = t("size_need_upload");
  }

  function onDrop(e) {
    e.preventDefault();
    dropZone.classList.remove("drag");
    if (e.dataTransfer.files && e.dataTransfer.files.length) loadFiles(e.dataTransfer.files);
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

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = src;
    });
  }

  // ---------- 批量导出：逐图按同一裁剪框/文字图层/输出尺寸生成，打包 ZIP ----------
  async function doBatchExport() {
    if (!batch.length || typeof window.makeZip !== "function") { alert(t("batch_empty")); return; }
    saveCurrentCrop();
    const btn = batchExportBtn;
    const originalHtml = btn ? btn.innerHTML : "";
    const label = btn ? btn.querySelector("[data-i18n]") : null;
    if (btn) btn.disabled = true;
    try {
      const opts = currentOpts();
      let W = opts.width, H = opts.height;
      if (!W || !H) {
        const c = cropper && cropper.getCroppedCanvas(opts);
        W = c ? c.width : 1000;
        H = c ? c.height : Math.round(1000 / normalizedRatio());
      }
      const fmt = fmtSel.value;
      const q = fmt === "image/png" ? undefined : parseFloat(quality.value);
      const ext = fmt === "image/png" ? "png" : fmt === "image/jpeg" ? "jpg" : "webp";
      const ratio = normalizedRatio();
      const entries = [];
      const usedNames = Object.create(null);

      for (let i = 0; i < batch.length; i++) {
        if (label) label.textContent = t("batch_processing").replace("%s", i + 1).replace("%s", batch.length);
        await new Promise((r) => setTimeout(r, 0));  // 让进度文字有机会绘制
        const item = batch[i];
        const img = await loadImage(item.src);
        const crop = item.crop || defaultCrop(ratio);
        const sx = clamp(crop.x, 0, 0.999) * img.naturalWidth;
        const sy = clamp(crop.y, 0, 0.999) * img.naturalHeight;
        const sw = Math.max(1, clamp(crop.w, 0.001, 1) * img.naturalWidth);
        const sh = Math.max(1, clamp(crop.h, 0.001, 1) * img.naturalHeight);
        const c = document.createElement("canvas");
        c.width = W; c.height = H;
        c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
        const composed = applyCircleMask(composeText(c, state.layers));
        const blob = await new Promise((res) => composed.toBlob(res, fmt, q));
        if (!blob) throw new Error("toBlob failed");
        const stem = (item.name.replace(/\.[^.]+$/, "") || "image").replace(/[\\/:*?"<>|]/g, "_");
        let name = `${stem}-${W}x${H}.${ext}`, n = 2;
        while (usedNames[name]) name = `${stem}-${W}x${H}-${n++}.${ext}`;
        usedNames[name] = 1;
        entries.push({ name: name, blob: blob });
      }

      const zip = await window.makeZip(entries);
      const url = URL.createObjectURL(zip);
      const a = document.createElement("a");
      a.href = url;
      a.download = `batch-${W}x${H}-${entries.length}images.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      alert(t("batch_done").replace("%s", entries.length));
    } catch (err) {
      console.error("batch export failed:", err);
      alert(t("err_batch_fail"));
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
    }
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

    fileInput.addEventListener("change", (e) => {
      loadFiles(e.target.files);
      e.target.value = "";  // 允许再次选择同一批文件
    });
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
    if (batchExportBtn) batchExportBtn.addEventListener("click", doBatchExport);
    dlLink.addEventListener("click", (e) => {
      if (!lastBlobUrl) { e.preventDefault(); doExport(); }  // 尚未导出过：先执行导出（完成后自动下载）
    });
    window.addEventListener("resize", () => { if (cropper) { fitPreviewImg(); buildOverlay(); } });

    qualityRow.style.display = fmtSel.value === "image/png" ? "none" : "flex";
    onPlatformChange();
    updateRatioReadout();
    renderLayerList();

    // 多语言：初始渲染当前语言文案/元信息/速查表；主题 / 语言切换
    document.documentElement.lang = getLang() === "zh" ? "zh-CN" : "en";
    applyI18n(false);
    bindChrome();
  }

  document.addEventListener("DOMContentLoaded", bind);
})();
