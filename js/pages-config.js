/* 人群页配置（单一来源）
 * 每个垂直页在 <head> 里先写 window.PAGE_ID，再引入本文件。
 * app.js 读 PAGE_CONFIG.platforms 过滤平台/规格；i18n.js 的 t() 读 PAGE_CONFIG.copy 覆盖文案。
 */
(function () {
  "use strict";

  var COMMON_F2 = {
    zh: "所有图片仅在你的浏览器内用 Canvas 处理，零上传到任何服务器，敏感素材不外泄，比云端工具更安心。",
    en: "All processing happens in your browser via Canvas — zero upload to any server. Sensitive images never leave your device."
  };
  var COMMON_F3 = {
    zh: "既能按常用比例一键锁定，也能输入精确的像素宽高，输出严格等于目标尺寸；自定义兜底支持任意尺寸。",
    en: "Lock common ratios in one tap, or enter exact pixel dimensions. Custom mode supports any size."
  };
  var COMMON_F4 = {
    zh: "支持 PNG（无损/透明）、JPEG、WebP，并实时预估导出文件大小，清晰与体积一目了然。",
    en: "PNG (lossless/transparent), JPEG, WebP, with a live file-size estimate."
  };
  var COMMON_F6 = {
    zh: "无后端、无数据库，部署在 CDN 边缘，打开即用，手机电脑都适配。",
    en: "No backend, no database, served from the CDN edge — instant on mobile and desktop."
  };
  var TRUST = {
    zh: "🔒 图片全程本地处理，零上传任何服务器",
    en: "🔒 Processed locally — zero upload to any server"
  };

  var PAGES = {
    wechat: {
      id: "wechat",
      platforms: ["wechat", "weapp"],
      specRows: [
        ["wechat","wx-cover"], ["wechat","wx-square"], ["wechat","wx-share"],
        ["wechat","wx-h"], ["wechat","wx-v"], ["wechat","wx-avatar"], ["wechat","wx-qrcode"],
        ["weapp","wa-share"], ["weapp","wa-promo-h"], ["weapp","wa-promo-v"], ["weapp","wa-icon"]
      ],
      copy: {
        meta_title: { zh: "公众号封面裁剪工具 | 封面大图 900×383、方形封面、朋友圈海报一键裁剪", en: "WeChat Cover Cropper | 900×383 article cover, square cover & Moments poster" },
        meta_desc: { zh: "专为微信公众号运营者设计的配图裁剪工具：封面大图 900×383、次条方形封面、正文横竖配图、二维码引导图、小程序分享图。按比例或精确像素裁剪，支持文字图层与平铺水印。图片全程本地处理、零上传。", en: "A cropper built for WeChat Official Account operators: 900×383 article covers, square feed covers, in-article images, QR guide images and Mini Program share cards. Crop by ratio or exact pixels, add text layers. Local processing, zero upload." },
        meta_title_short: { zh: "公众号配图裁剪", en: "WeChat Cover Cropper" },
        crumbs: { zh: "工具 / 公众号配图", en: "Tools / WeChat covers" },
        tagline: { zh: "公众号运营专用：封面大图、方形封面、正文配图、二维码引导图，一键裁到刚好", en: "For WeChat operators: article covers, square covers, in-article images and QR guides — cropped right" },
        trust_badge: TRUST,
        features_h2: { zh: "公众号运营，为什么用这个工具？", en: "Why WeChat operators use this tool" },
        f1_t: { zh: "🎯 公众号尺寸全覆盖", en: "🎯 Every WeChat cover size" },
        f1_p: { zh: "封面大图 900×383、次条方形封面 1080×1080、正文横竖配图、朋友圈海报、小程序分享卡，选完直接裁。", en: "900×383 article covers, 1080×1080 feed covers, in-article images, Moments posters and Mini Program share cards — pick and crop." },
        f2_t: { zh: "🔒 零上传 · 本地处理，隐私安全", en: "🔒 No upload · private & local" },
        f2_p: COMMON_F2,
        f3_t: { zh: "📐 比例 / 像素双模式", en: "📐 Ratio & pixel modes" },
        f3_p: COMMON_F3,
        f4_t: { zh: "📦 多格式 + 大小预估", en: "📦 Formats & size estimate" },
        f4_p: COMMON_F4,
        f5_t: { zh: "✍️ 文字图层 + 平铺水印", en: "✍️ Text layers & tiled watermark" },
        f5_p: { zh: "给封面加标题文字、半透明底条或平铺水印，拖拽定位，所见即所得。", en: "Add titles, backing bars or tiled watermarks — drag to position, see the result live." },
        f6_t: { zh: "⚡ 纯静态，秒开", en: "⚡ Static & instant" },
        f6_p: COMMON_F6,
        spec_h2: { zh: "公众号 / 小程序常用尺寸速查", en: "WeChat & Mini Program sizes at a glance" }
      }
    },

    xhs: {
      id: "xhs",
      platforms: ["xhs"],
      specRows: [["xhs","xhs-v"], ["xhs","xhs-sq"], ["xhs","xhs-h"]],
      copy: {
        meta_title: { zh: "小红书封面裁剪工具 | 3:4 竖版封面 1242×1660 一键裁剪", en: "Xiaohongshu Cover Cropper | 3:4 portrait cover 1242×1660" },
        meta_desc: { zh: "专为小红书博主设计的封面裁剪工具：3:4 竖版封面 1242×1660、正方形 1080×1080、横版 1440×1080。按平台推荐尺寸裁剪，支持文字图层与水印，图片本地处理、零上传。", en: "A cropper built for Xiaohongshu creators: 3:4 portrait covers (1242×1660), square (1080×1080) and landscape (1440×1080). Add text and watermarks. Local processing, zero upload." },
        meta_title_short: { zh: "小红书封面裁剪", en: "RED Cover Cropper" },
        crumbs: { zh: "工具 / 小红书配图", en: "Tools / Xiaohongshu covers" },
        tagline: { zh: "小红书专用：3:4 竖版封面、正方形、横版配图，按推荐尺寸一键裁好", en: "For Xiaohongshu: 3:4 portrait covers, square and landscape posts — cropped to the recommended size" },
        trust_badge: TRUST,
        features_h2: { zh: "小红书博主，为什么用这个工具？", en: "Why Xiaohongshu creators use this tool" },
        f1_t: { zh: "🎯 小红书尺寸一步到位", en: "🎯 The right RED sizes, instantly" },
        f1_p: { zh: "竖版封面 1242×1660（3:4，信息流更占屏）、正方形 1080×1080、横版 1440×1080，选完直接裁。", en: "Portrait 1242×1660 (3:4, takes more screen in the feed), square 1080×1080, landscape 1440×1080 — pick and crop." },
        f2_t: { zh: "🔒 零上传 · 本地处理，隐私安全", en: "🔒 No upload · private & local" },
        f2_p: COMMON_F2,
        f3_t: { zh: "📐 比例 / 像素双模式", en: "📐 Ratio & pixel modes" },
        f3_p: COMMON_F3,
        f4_t: { zh: "📦 多格式 + 大小预估", en: "📦 Formats & size estimate" },
        f4_p: COMMON_F4,
        f5_t: { zh: "✍️ 封面文字 + 平铺水印", en: "✍️ Cover text & tiled watermark" },
        f5_p: { zh: "加标题、贴纸感底条或平铺水印，拖拽定位，封面更抓眼。", en: "Add titles, backing bars or tiled watermarks — drag to position for a scroll-stopping cover." },
        f6_t: { zh: "⚡ 纯静态，秒开", en: "⚡ Static & instant" },
        f6_p: COMMON_F6,
        spec_h2: { zh: "小红书常用尺寸速查", en: "Xiaohongshu sizes at a glance" }
      }
    },

    douyin: {
      id: "douyin",
      platforms: ["douyin"],
      specRows: [["douyin","dy-v"], ["douyin","dy-h"]],
      copy: {
        meta_title: { zh: "抖音视频封面裁剪工具 | 9:16 竖屏封面 1080×1920 一键裁剪", en: "Douyin Cover Cropper | 9:16 portrait cover 1080×1920" },
        meta_desc: { zh: "专为抖音 / 视频号创作者设计的封面裁剪工具：9:16 竖屏封面 1080×1920、16:9 横屏封面 1920×1080。支持文字图层、平铺水印与多格式导出，图片本地处理、零上传。", en: "A cropper built for Douyin / Video Account creators: 9:16 portrait covers (1080×1920) and 16:9 landscape covers (1920×1080). Text layers, watermarks and local processing, zero upload." },
        meta_title_short: { zh: "抖音封面裁剪", en: "Douyin Cover Cropper" },
        crumbs: { zh: "工具 / 抖音配图", en: "Tools / Douyin covers" },
        tagline: { zh: "抖音 / 视频号专用：9:16 竖屏封面、16:9 横屏封面，一键裁到刚好", en: "For Douyin / Video Account: 9:16 portrait and 16:9 landscape covers, cropped right" },
        trust_badge: TRUST,
        features_h2: { zh: "短视频创作者，为什么用这个工具？", en: "Why short-video creators use this tool" },
        f1_t: { zh: "🎯 竖屏 / 横屏封面一键切换", en: "🎯 Portrait & landscape covers in one tap" },
        f1_p: { zh: "竖屏 1080×1920（9:16，全屏观看）、横屏 1920×1080（16:9），选完直接裁，不用记尺寸。", en: "Portrait 1080×1920 (9:16, full-screen) and landscape 1920×1080 (16:9) — pick and crop, no size memorising." },
        f2_t: { zh: "🔒 零上传 · 本地处理，隐私安全", en: "🔒 No upload · private & local" },
        f2_p: COMMON_F2,
        f3_t: { zh: "📐 比例 / 像素双模式", en: "📐 Ratio & pixel modes" },
        f3_p: COMMON_F3,
        f4_t: { zh: "📦 多格式 + 大小预估", en: "📦 Formats & size estimate" },
        f4_p: COMMON_F4,
        f5_t: { zh: "✍️ 封面文字 + 平铺水印", en: "✍️ Cover text & tiled watermark" },
        f5_p: { zh: "给封面加大标题、半透明底条或平铺水印，拖拽定位，提升完播点击。", en: "Add big titles, backing bars or tiled watermarks — drag to position and boost click-through." },
        f6_t: { zh: "⚡ 纯静态，秒开", en: "⚡ Static & instant" },
        f6_p: COMMON_F6,
        spec_h2: { zh: "抖音 / 视频号常用尺寸速查", en: "Douyin sizes at a glance" }
      }
    },

    bili: {
      id: "bili",
      platforms: ["bili", "weibo"],
      specRows: [
        ["bili","bili-cover"], ["bili","bili-h"], ["bili","bili-head"],
        ["weibo","wb-cover"], ["weibo","wb-h"], ["weibo","wb-sq"]
      ],
      copy: {
        meta_title: { zh: "B站封面裁剪工具 | 视频封面 1146×717、专栏头图一键裁剪", en: "Bilibili Cover Cropper | 1146×717 video thumbnail & column header" },
        meta_desc: { zh: "专为 B 站 UP 主与微博创作者设计的封面裁剪工具：视频封面 1146×717、动态配图 16:9、专栏头图 1125×375、微博主页封面与九宫格。支持文字图层、水印，本地处理、零上传。", en: "A cropper built for Bilibili UP creators and Weibo users: 1146×717 video thumbnails, 1125×375 column headers, dynamic posts, Weibo banners and grids. Text layers, local processing, zero upload." },
        meta_title_short: { zh: "B站封面裁剪", en: "Bilibili Cover Cropper" },
        crumbs: { zh: "工具 / B站配图", en: "Tools / Bilibili covers" },
        tagline: { zh: "B站 / 微博专用：视频封面、专栏头图、动态配图、主页封面，一键裁到刚好", en: "For Bilibili / Weibo: video thumbnails, column headers, dynamic posts and banners — cropped right" },
        trust_badge: TRUST,
        features_h2: { zh: "B站 UP 主，为什么用这个工具？", en: "Why Bilibili creators use this tool" },
        f1_t: { zh: "🎯 视频封面与专栏头图全覆盖", en: "🎯 Thumbnails & column headers covered" },
        f1_p: { zh: "视频封面 1146×717、动态配图 1080×607、专栏头图 1125×375，微博封面与九宫格一并支持。", en: "1146×717 video thumbnails, 1080×607 dynamic posts, 1125×375 column headers — plus Weibo banners and square grids." },
        f2_t: { zh: "🔒 零上传 · 本地处理，隐私安全", en: "🔒 No upload · private & local" },
        f2_p: COMMON_F2,
        f3_t: { zh: "📐 比例 / 像素双模式", en: "📐 Ratio & pixel modes" },
        f3_p: COMMON_F3,
        f4_t: { zh: "📦 多格式 + 大小预估", en: "📦 Formats & size estimate" },
        f4_p: COMMON_F4,
        f5_t: { zh: "✍️ 封面文字 + 平铺水印", en: "✍️ Cover text & tiled watermark" },
        f5_p: { zh: "给封面加大标题、半透明底条或平铺水印，拖拽定位，一眼看懂视频主题。", en: "Add titles, backing bars or tiled watermarks — drag to position so the topic reads at a glance." },
        f6_t: { zh: "⚡ 纯静态，秒开", en: "⚡ Static & instant" },
        f6_p: COMMON_F6,
        spec_h2: { zh: "B站 / 微博常用尺寸速查", en: "Bilibili & Weibo sizes at a glance" }
      }
    },

    global: {
      id: "global",
      platforms: ["youtube", "instagram", "facebook", "twitter", "linkedin", "pinterest", "tiktok"],
      specRows: [
        ["youtube","yt-banner"], ["youtube","yt-thumb"], ["youtube","yt-shorts"],
        ["instagram","ig-square"], ["instagram","ig-portrait"], ["instagram","ig-story"],
        ["facebook","fb-cover"], ["facebook","fb-post"],
        ["twitter","tw-header"], ["twitter","tw-post"],
        ["linkedin","li-banner"], ["pinterest","pin-vertical"], ["tiktok","tk-cover"]
      ],
      copy: {
        meta_title: { zh: "海外社媒配图裁剪工具 | YouTube / Instagram / Facebook / X 封面尺寸", en: "Social Media Cover Cropper | YouTube, Instagram, Facebook, X & more" },
        meta_desc: { zh: "面向海外社媒运营的配图裁剪工具：YouTube 频道封面 2560×1440 与缩略图 1280×720、Instagram 1080×1350、Facebook 封面 820×312、X 头图 1500×500、LinkedIn、Pinterest、TikTok。全英文界面，图片本地处理、零上传。", en: "A cropper for social media managers: YouTube channel art 2560×1440 and thumbnails 1280×720, Instagram 1080×1350, Facebook covers 820×312, X headers 1500×500, LinkedIn, Pinterest and TikTok. Full English UI, local processing, zero upload." },
        meta_title_short: { zh: "海外社媒配图裁剪", en: "Social Media Cropper" },
        crumbs: { zh: "工具 / 海外社媒配图", en: "Tools / Social covers" },
        tagline: { zh: "YouTube / Instagram / Facebook / X / LinkedIn / Pinterest / TikTok 配图，按平台尺寸一键裁剪", en: "Covers for YouTube, Instagram, Facebook, X, LinkedIn, Pinterest & TikTok — cropped to each platform's size" },
        trust_badge: TRUST,
        features_h2: { zh: "海外社媒运营，为什么用这个工具？", en: "Why social media managers use this tool" },
        f1_t: { zh: "🎯 主流海外平台尺寸全覆盖", en: "🎯 Every major platform size" },
        f1_p: { zh: "YouTube 频道封面与缩略图、Instagram 帖子与 Story、Facebook 封面与分享图、X 头图、LinkedIn 横幅、Pinterest Pin、TikTok 封面，选完直接裁。", en: "YouTube channel art & thumbnails, Instagram posts & Stories, Facebook covers, X headers, LinkedIn banners, Pinterest Pins and TikTok covers — pick and crop." },
        f2_t: { zh: "🔒 零上传 · 本地处理，隐私安全", en: "🔒 No upload · private & local" },
        f2_p: COMMON_F2,
        f3_t: { zh: "📐 比例 / 像素双模式", en: "📐 Ratio & pixel modes" },
        f3_p: COMMON_F3,
        f4_t: { zh: "📦 多格式 + 大小预估", en: "📦 Formats & size estimate" },
        f4_p: COMMON_F4,
        f5_t: { zh: "🌐 全英文界面", en: "🌐 Full English interface" },
        f5_p: { zh: "一键切换英文界面，平台名与规格名均为英文，方便海外团队协作与分享。", en: "Switch to a full English UI — platform and size names in English, ready for international teams." },
        f6_t: { zh: "⚡ 纯静态，秒开", en: "⚡ Static & instant" },
        f6_p: COMMON_F6,
        spec_h2: { zh: "海外社媒常用尺寸速查", en: "Social media sizes at a glance" }
      }
    },

    all: {
      id: "all",
      platforms: null, // null = 保留原平台下拉 + 自定义模式（通用兜底页）
      specRows: null,  // null = 用全部 SPEC_ROWS
      copy: {}         // 用默认 i18n 文案
    }
  };

  var id = window.PAGE_ID || "all";
  var cfg = PAGES[id] || PAGES.all;
  window.PAGE_CONFIG = cfg;
  window.PAGE_CONFIG.__known = true;

  // 全部人群页元信息（垂直页之间交叉导流用；当前页由 app.js 自动排除）
  window.ALL_PAGES = [
    { id: "wechat", zh: "公众号 / 小程序", en: "WeChat & Mini Program" },
    { id: "xhs",    zh: "小红书",          en: "Xiaohongshu" },
    { id: "douyin", zh: "抖音 / 视频号",   en: "Douyin / Video Account" },
    { id: "bili",   zh: "B站 / 微博",      en: "Bilibili / Weibo" },
    { id: "global", zh: "海外社媒",        en: "Global social" },
    { id: "all",    zh: "全部平台",        en: "All platforms" }
  ];
})();
