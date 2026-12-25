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

## MathJax 按页加载

`layouts/_partials/extend_head.html` 先剥掉 `<pre>` / `<code>`，再看正文有没有 `$$`、`\[`、`\(`，有才注入脚本。效果：54 个 HTML 页面里只有少数数学笔记会加载它（早先是 38 个页面全加载）。写 `math: true` 可强制，`params.math: true` 可退回全站加载。

`layouts/_partials/math.html` 里的 MathJax 分隔符配置必须和 `hugo.yaml` 的 `markup.goldmark.extensions.passthrough` 保持一致，改一个就要改另一个。

## 分享卡片

默认图是 `static/images/brand/og-1200x630.jpg`：墨底 + 金色渐变站名 + 一道斜向剑光，1200×630，微信 / QQ / Telegram / 推特都能正常出大图。它由一份 HTML + 无头 Chrome 截图生成（改了设计就同样方式重出一张，别用图片编辑器硬改，字会糊）。

`layouts/_partials/extend_head.html` 决定每页用哪张：

| 页面 | og:image |
| :--- | :--- |
| 文章有 `cover` | 交给 PaperMod 输出 `cover.image` |
| 文章正文有图 | 取正文第一个 `<img src>`（会跟着变成 WebP 后的地址） |
| 其余（首页 / 分区 / 标签 / 纯文字文章） | 上面那张默认卡，同时输出 `og:image:width/height` 和 `twitter:image` |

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
