# 版式、皮肤与图片

> 返回 [README](../README.md)｜相关：[目录结构](structure.md)

## 视觉

「墨底 + 剑光」：深色近墨（`#0a0b0e`）、浅色宣纸（`#f6f2ea`），暖金作主色（浅色 `#9a6c22` / 深色 `#d8b26a`），标题走宋体（`--font-serif`）、正文无衬线、代码等宽。

实现方式是**保留 PaperMod 当引擎，只换模板加皮肤**：主题的深浅切换、代码复制、搜索、锚点脚本一个没动，`layouts/` 里覆盖 `index.html`、`list.html`、`single.html`、`_partials/header.html`，皮肤全部在 `assets/css/extended/skin.css`。PaperMod 会把 `css/extended/*.css` 按字母序拼进同一个 bundle，所以 `skin.css` 天然排在 `site.css` 之后。

## 层级（学习 › 数学）

只在这三处体现，全部靠 `.Ancestors` / `.Sections`，不额外维护字段：

| 位置 | 实现 |
| :--- | :--- |
| 分区页顶部磁贴 | `list.html` 里 `.Sections` 非空才出现的 `.subsections` |
| 文章页面包屑 | `single.html` 遍历 `.Ancestors.Reverse`，过滤掉 home |
| 卡片徽章 | `_partials/section-trail.html`，输出「学习 / 数学」 |

## 设计令牌

改外观只需要动 `skin.css` 顶部那几个变量：

| 令牌 | 作用 |
| :--- | :--- |
| `--bg` / `--bg-soft` / `--card` | 页面底色 / 次级底色 / 卡片底色（深浅各一套） |
| `--text` / `--dim` / `--line` | 正文色 / 次要文字 / 分隔线 |
| `--accent` / `--accent-2` / `--accent-wash` | 主色 / 渐变副色 / 主色淡底 |
| `--font-serif` | 标题字体栈，换字体改这一行 |
| `--radius` / `--header-height` / `--main-width` | 圆角 / 顶栏高度 / 内容宽度 |

## 两个和主题冲突的点（改皮肤时别删）

1. PaperMod 给非文章页的 `body` 加 `.list`，而 `.list{background:var(--code-bg)}` 特异性高于 `body`，所以皮肤里必须写 `body, body.list{background-color:var(--bg)}`，否则列表页和首页底色会不一致。
2. 主题的 `.header-nav a{display:block}` 会盖掉 `.brand{display:flex}`，品牌区会错位，所以统一用 `.header-nav > .brand`、`.header-nav .tool-btn` 这种更高特异性的选择器。

## 图片处理

`layouts/_markup/render-image.html` 把 `assets/images/` 下的图过一遍 Hugo 图片管线：转 WebP（q80，原格式兜底）、生成 640w/1280w 两档、写死宽高、懒加载。详见 [写文章 · 图片](writing.md#图片)。

现在库里的占位图在 `assets/images/blog/`（`ink-sword.jpg`、`desk.jpg`），教学截图在 `assets/images/tool/typora/`，数轴图在 `assets/images/study/math/`，后台贴图落在 `assets/images/uploads/`。

## 公式：本地 KaTeX，按页加载

`layouts/_partials/extend_head.html` 先剥掉 `<pre>` / `<code>`，再看正文有没有 `$$`、`$…$`、`\[`、`\(`，有才注入。效果：只有数学笔记会加载这三个文件，普通文章零负担。写 `math: true` 可强制加载，`params.math: true` 可退回全站加载。

| 文件 | 大小 | 说明 |
| :--- | ---: | :--- |
| `static/vendor/katex/katex.min.css` | 23 KB | 样式，字体只留 woff2（20 个，共约 230 KB） |
| `static/vendor/katex/katex.min.js` | 275 KB | 渲染引擎 |
| `static/vendor/katex/contrib/auto-render.min.js` | 3.7 KB | 扫描正文里的分隔符 |

原来走 MathJax + cdnjs，实测本机 12 秒超时打不开，公式一直裸奔，所以换成本地 KaTeX，不再依赖境外 CDN。

`layouts/_partials/math.html` 里有两个坑，改之前先读注释：

- **脚本要同步加载，渲染要等正文出现**。渲染不能用 `DOMContentLoaded`：本站 head 里有外部脚本可能长期挂住，DCL 迟迟不触发（实测本地预览 4 秒仍未触发），用事件会静默不渲染。现在改成轮询等 `.post-single`。
- **渲染范围是 `.post-single` 而不是 `.md-content`**，这样目录里的标题公式（「展开 ($x\to0$)」）也会渲染。代价是目录窄，长公式会折行。

## 图表：本地 Mermaid，也按页加载

| 文件 | 大小 | 说明 |
| :--- | ---: | :--- |
| `static/vendor/mermaid/mermaid.min.js` | 3.4 MB（Pages 会 gzip，实际传输约 0.7–0.9 MB） | Mermaid 11.17.2 全量包 |

同样只给需要的页面付账：front matter 写 `mermaid: true` 才注入，平时零请求。正文里写 ```` ```mermaid ```` 代码块，`layouts/_partials/extend_post_content.html` 把它转成 `<div class="mermaid">`，`extend_head.html` 里的内联脚本再 `mermaid.initialize({startOnLoad:false, theme: 跟随深浅色})` + `mermaid.run({querySelector:".mermaid"})`。

这条 2026-12 刚从 `unpkg.com` 换下来：和 KaTeX 当年一样是境外 CDN，实测这次能打开纯属网络运气，国内访客随时可能白屏。代价是仓库多 3.4 MB；如果哪天嫌大，退路是改回 CDN、或把图改成表格 / 静态图片。全站目前只有 [`泰勒公式与常用展开`](../content/学习/数学/泰勒公式与常用展开.md) 一篇在用。

## 阅读体验：目录折叠、图片放大、深色图柔化

三件都在 `layouts/single.html` 尾部和 `assets/css/extended/skin.css`：

| 功能 | 行为 |
| :--- | :--- |
| 目录折叠 | 点标题栏右侧「收起 / 展开」；选择记进 `localStorage["pref-toc-collapsed"]`；没有记录时，宽度 ≤1080px 且目录条目 ≥6 条才默认收起 |
| 图片放大 | 点正文图开全屏（`role=dialog`），取 `<picture>` 里最大宽度的 WebP；Esc / 点遮罩 / 点右上按钮关闭，关闭后焦点回到原图；空 alt 不显示图注 |
| 深色图柔化 | `html[data-theme="dark"] .md-content img { filter: brightness(.88) contrast(.96) }`，只压暗正文里的白底截图，放大后的原图不受影响 |

图片放大对 `a` 标签内的图不接管（那些是外链图，点击应该跳转）。手机上（≤820px）目录整块隐藏，折叠按钮随之不出现。

## 分享卡片

默认图是 `static/images/brand/og-1200x630.jpg`：墨底 + 金色渐变站名 + 一道斜向剑光，1200×630，微信 / QQ / Telegram / 推特都能正常出大图。它由一份 HTML + 无头 Chrome 截图生成（改了设计就同样方式重出一张，别用图片编辑器硬改，字会糊）。

选图逻辑集中在 `layouts/_partials/social-image.html`，返回 `url`（绝对地址）与 `fallback`（是否用了默认卡），由它决定每页用哪张：

| 页面 | 图片 |
| :--- | :--- |
| 文章有 `cover` | 用 `cover.image` |
| 文章正文有图 | 取正文第一个 `<img src>`（会跟着变成 WebP 后的地址） |
| 其余（首页 / 分区 / 标签 / 纯文字文章） | 上面那张默认卡，额外输出 `og:image:width/height` |

**推特 / 社交平台一律走大图卡**：项目里覆盖了主题的 `layouts/_partials/templates/twitter_cards.html`，每页都输出 `twitter:card = summary_large_image`，再带 `twitter:image` / `twitter:image:alt` / `twitter:title` / `twitter:description` / `twitter:site`。主题原版只在页面有 `cover` 或 page bundle 图时才给大卡，本站图片都放 `assets/`、正文写 `/images/...`，所以原版会全部退成小卡。

`extend_head.html` 只负责 `og:image` 系列，不再输出 `twitter:image`，避免和上面的覆盖版重复。`og:image:alt` / `twitter:image:alt` 取图片自己的描述（正文图的 `alt`、`cover.alt`），没有描述才退回「站点名 · 副标」。

移动端地址栏配色分两套：浅色 `#f6f2ea`、深色 `#0a0b0e`（`hugo.yaml` 的 `params.assets.theme_color` + 模板里带 `media` 的那一条）。

## Logo 与图标

现在是占位版：深色圆角底 + 白色剑身 + 金色护手。换图按这几处来，尺寸别改：

| 文件 | 尺寸 | 用途 |
| :--- | :--- | :--- |
| `static/favicon.ico` | 内含 16/32/48 | 浏览器标签页 |
| `static/favicon-16x16.png` | 16×16 | 标签页、书签 |
| `static/favicon-32x32.png` | 32×32 | 高分屏标签页 |
| `static/apple-touch-icon.png` | 180×180 | iOS 添加到主屏 |
| `static/images/brand/logo-512.png` | 512×512 | 原图、分享预览 |
| `assets/images/brand/logo-512.png` | 512×512 | 导航栏图标来源（构建时缩到 32px 高） |

`assets/` 和 `static/` 各放一份：导航栏图标要走 Hugo 图片处理（需要 `assets/`），favicon 只要能被原样访问（`static/`）。换图时两份都替换。
