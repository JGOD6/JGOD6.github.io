# 湫境剑

基于 [Hugo](https://gohugo.io/) + [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 的个人博客，Markdown 写作，推送到 `main` 后由 GitHub Actions 自动构建并发布到 GitHub Pages。

> 在线地址：https://JGOD6.github.io/

## 技术栈

| 组件 | 用途 |
| :--- | :--- |
| Hugo v0.173.0 | 静态站点生成器 |
| PaperMod | 主题（Git Submodule 引入） |
| MathJax 3 | 数学公式渲染 |
| Mermaid 11 | 流程图 / 时序图 |
| Fuse.js | 站内搜索（构建时导出 JSON 索引，浏览器里模糊匹配） |
| Node.js 18+ | 本地脚本：内容体检、新建文章（无第三方依赖） |
| GitHub Actions | 推送即自动构建部署 + 每次推送跑内容体检 |
| GitHub Pages | 静态托管 |

## 站内能力

| 功能 | 入口 | 说明 |
| :--- | :--- | :--- |
| 首页 | `/` | 站点简介 + 按时间倒序的文章卡片 |
| 学习 / 工具 / 归档 | 顶部导航 | 三个内容分区，各自有分区页；`学习` 下还有子分区 `数学`（`content/学习/数学/`） |
| 子分区 | `/学习/` 页头下方 | 有子分区时自动列出磁贴（篇数 + 名称 + 摘要）；文章页面包屑走完整层级「首页 / 学习 / 数学」，卡片徽章显示「学习 / 数学」 |
| 时间线 | `/时间线/` | 全站文章按「年 → 月」分组，`layouts/archives.html` 覆盖主题模板以输出中文年月 |
| 搜索 | `/搜索/` | 纯前端搜索，索引为构建产物 `public/index.json` |
| 标签 | `/tags/<标签>/` | front matter 里写了 `tags` 才生成，标签汇总页在 `/tags/` |
| 导出 | 每篇文章底部 | Markdown 下载 + PDF（浏览器打印） |
| 管理入口 | 顶栏右上「管理」 | 点开是两项：本地后台（`127.0.0.1:8787`，要先跑 `myblog_admin.bat`）和网页后台（Pages CMS，换台电脑也能写）；`params.admin.enabled: false` 可整体隐藏 |
| 404 | 任意错误地址 | 中文提示 + 搜索/时间线/首页三个出口 + 最近 5 篇 |

## 版式与视觉

视觉是「墨底 + 剑光」：深色近墨（`#0a0b0e`）、浅色宣纸（`#f6f2ea`），暖金作主色（浅色 `#9a6c22` / 深色 `#d8b26a`），标题走宋体（`--font-serif`）、正文无衬线、代码等宽。

实现方式是**保留 PaperMod 当引擎，只换模板加皮肤**：主题的深浅切换、代码复制、搜索、锚点脚本一个没动，`layouts/` 里覆盖 `index.html`（首页）、`list.html`（列表）、`single.html`（文章页）、`_partials/header.html`（顶栏），皮肤全部在 `assets/css/extended/skin.css`。PaperMod 会把 `css/extended/*.css` 按字母序拼进同一个 bundle，所以 `skin.css` 天然排在 `site.css` 之后。

层级（学习 › 数学）只在这三处体现，都靠 `.Ancestors` / `.Sections`，不额外维护字段：列表页 `.subsections` 磁贴（`.Sections` 非空才出现）、文章页面包屑（`.Ancestors.Reverse` 过滤掉 home）、卡片徽章（`_partials/section-trail.html`，同一套逻辑输出「学习 / 数学」）。

改外观只需要动 `skin.css` 顶部的设计令牌：

| 令牌 | 作用 |
| :--- | :--- |
| `--bg` / `--bg-soft` / `--card` | 页面底色 / 次级底色 / 卡片底色（深浅各一套） |
| `--text` / `--dim` / `--line` | 正文色 / 次要文字 / 分隔线 |
| `--accent` / `--accent-2` / `--accent-wash` | 主色 / 渐变副色 / 主色淡底（选中态、悬停底色） |
| `--font-serif` | 标题字体栈，换字体改这一行 |
| `--radius` / `--header-height` / `--main-width` | 圆角 / 顶栏高度 / 内容宽度 |

两个和主题冲突的点已经写在注释里，改皮肤时别删：

1. PaperMod 给非文章页的 `body` 加 `.list`，且 `.list{background:var(--code-bg)}` 特异性高于 `body`，所以皮肤里必须写 `body, body.list{background-color:var(--bg)}`，否则列表页和首页底色会不一致。
2. 主题的 `.header-nav a{display:block}` 会盖掉 `.brand{display:flex}`，品牌区会错位，所以统一用 `.header-nav > .brand`、`.header-nav .tool-btn` 这种更高特异性的选择器。

## 目录结构

```
myblog/
├── .github/workflows/
│   ├── deploy.yml                    # 构建 + 部署工作流
│   └── checks.yml                    # 内容体检（front matter / 图片 / 死链）
├── .vscode/tasks.json                # VS Code 任务：一键 hugo server
├── archetypes/default.md             # 新文章模板
├── admin/                            # 本地写作后台（零依赖 Node，只在本机跑）
│   ├── server.mjs                    # HTTP 服务 + 接口 + 拉起 hugo server（含 /api/ping 心跳）
│   ├── daemon.vbs                    # 隐藏窗口启动，写 admin/server.log（纯 ASCII，别加中文）
│   ├── autostart.ps1                 # 开机自启 / 启停：status、enable、disable、start、stop、open
│   ├── lib/frontmatter.mjs           # front matter 解析 / 回写
│   └── public/                       # 后台界面：index.html / app.js / style.css
├── scripts/
│   ├── check-content.mjs             # 内容体检脚本
│   └── new-post.mjs                  # 新建文章脚本
├── assets/
│   ├── css/extended/
│   │   ├── export.css                # 导出按钮 + 打印排版
│   │   ├── site.css                  # 首页留白、时间线计数等微调
│   │   └── skin.css                  # 整套皮肤：设计令牌、顶栏、hero、卡片、正文、目录、时间线（约 1600 行）
│   └── images/                       # 会被 Hugo 处理成 WebP + 响应式尺寸
│       ├── blog/                     # 文章配图
│       ├── tool/typora/              # 教学截图
│       ├── study/math/               # 数轴图
│       └── brand/logo-512.png        # 导航栏图标（构建时缩到 32px 高）
├── content/
│   ├── 学习/
│   │   ├── _index.md                 # 分区页：学习
│   │   └── 数学/
│   │       ├── _index.md             # 分区页：数学
│   │       ├── 数学二 第一章 ....md
│   │       ├── 数学二-第二章-....md   # 示例草稿，draft: true
│   │       └── 泰勒公式与常用展开.md
│   ├── 工具/
│   │   ├── _index.md
│   │   ├── git-常用命令速查.md
│   │   ├── typora-guide.md
│   │   └── 用-hugo-写博客的完整流程.md
│   ├── 归档/
│   │   ├── _index.md
│   │   ├── WhyWrite.md
│   │   └── 站点近况-搜索与时间线.md
│   ├── search.md                     # 搜索页（layout: search，url: /搜索/）
│   └── 时间线.md                      # 时间线页（layout: archives，url: /时间线/）
├── i18n/zh-cn.yaml                   # 中文文案（主题只有 zh.yaml，zh-cn 需要自己补）
├── layouts/
│   ├── 404.html                      # 中文 404
│   ├── archives.html                 # 时间线模板（覆盖主题，月份输出「12月」）
│   ├── index.html                    # 首页：hero + 分区磁贴 + 最近 6 篇
│   ├── list.html                     # 分区 / 分类 / 标签列表卡片流 + 子分区入口 + 自定义分页
│   ├── single.html                   # 文章页：面包屑 + 正文 720px + 右侧吸顶目录 + 阅读进度条
│   ├── _default/single.md            # 导出 Markdown 用的输出模板
│   ├── _markup/
│   │   ├── render-codeblock-mermaid.html
│   │   └── render-image.html         # 图片 → WebP + 响应式尺寸 + 宽高 + 懒加载
│   └── _partials/
│       ├── analytics.html            # 访问统计（GoatCounter / Cloudflare，留空则不注入）
│       ├── comments.html             # Giscus 评论区（懒加载 + 跟随主题）
│       ├── extend_head.html          # 按需注入 MathJax / Mermaid（有公式才加载）
│       ├── extend_post_content.html  # 文章底部导出按钮
│       ├── header.html               # 顶栏：品牌 + 菜单 + 搜索 / 管理入口 / 主题切换
│       ├── math.html                 # MathJax 配置
│       └── section-trail.html        # 卡片上的分区层级文字（学习 / 数学）
├── static/                           # 只放原样发布的东西，不参与图片处理
│   ├── favicon.ico                   # 16/32/48 三个尺寸打包在一个 ICO 里
│   ├── favicon-16x16.png
│   ├── favicon-32x32.png
│   ├── apple-touch-icon.png          # 180×180
│   └── images/brand/logo-512.png     # 站点 Logo 原图（og / 备用）
├── themes/PaperMod/                  # 主题（Git Submodule，不要手改）
├── .gitignore
├── hugo.yaml                         # 站点配置
└── README.md
```

## 环境要求

- [Hugo](https://gohugo.io/installation/) **v0.173.0**：本站配置与模板都在这个版本下验证，CI 也固定该版本，本地尽量保持一致，避免构建结果有差异
- [Git](https://git-scm.com/)
- [VS Code](https://code.visualstudio.com/)（推荐）

```powershell
hugo version     # 期望输出 hugo v0.173.0 ... windows/amd64
git --version
```

## 本地开发

首次克隆要带上主题子模块：

```powershell
git clone --recurse-submodules https://github.com/JGOD6/JGOD6.github.io.git
cd JGOD6.github.io
```

忘了加参数就补拉：

```powershell
git submodule update --init --recursive
```

启动预览（默认 http://localhost:1313/ ，支持热重载）：

```powershell
hugo server          # 不含草稿
hugo server -D       # 含 draft: true 的草稿
```

在 VS Code 里按 `Ctrl+Shift+B` 也能直接跑（任务名 `Hugo Server`，已带 `-D`）。

构建一份生产版本到 `public/`：

```powershell
hugo --gc --minify
```

## 写文章

### 新建

```powershell
hugo new content 学习/数学/数学二-第二章-一元函数微分学.md
```

文件名建议用拼音或英文 slug，例如 `math2-ch2-derivative.md`。用中文文件名也能正常构建，只是线上 URL 会变成一长串 `%E6%95%B0%E5%AD%A6...`，不好记也不好分享。

模板只给三个字段，其余按需补：

```yaml
---
date: '2026-12-24T10:00:00+08:00'
draft: true
title: '新文章标题'
---
```

### front matter 字段

| 字段 | 说明 |
| :--- | :--- |
| `title` | 文章标题 |
| `date` | 发布时间，带时区，如 `2026-12-24T10:00:00+08:00` |
| `draft` | `true` 时不构建；**发布前必须改 `false`** |
| `categories` | 分类，用于生成分类页，如 `["学习"]`、`["工具"]`、`["归档"]` |
| `tags` | 标签，会生成标签页并进入搜索索引，如 `["数学二", "极限"]` |
| `summary` | 摘要，显示在列表页、搜索结果和 404 的最近文章里；不填则截取正文开头 |
| `mermaid` | `true` 时才加载 Mermaid 脚本，正文里画流程图必填 |
| `hideExport` | `true` 时隐藏该篇底部的导出按钮（搜索页、时间线页已默认关闭） |

文章必须放在 `content/<分区>/` 下，分区页（`_index.md`）已经建好，不要重复创建。子分区同理：`content/学习/数学/` 自带 `_index.md`，把文章丢进去它就是「学习 › 数学」，站点会自动在 `/学习/` 列表页列出它、在文章页面包屑里补上这一级。

搞不清楚就直接抄 `content/工具/git-常用命令速查.md` 的头部，或者把 `content/学习/数学/数学二-第二章-一元函数微分学.md`（草稿）改成 `draft: false` 当模板。

### 公式

`hugo.yaml` 里开了 Goldmark 的 passthrough，MathJax 负责渲染，四种写法都支持：

```markdown
行内：$a^2+b^2=c^2$  或  \(a^2+b^2=c^2\)

独立成行：
$$
\int_a^b f(x)\,dx
$$
或
\[
\lim_{x\to0}\frac{\sin x}{x}=1
\]
```

反引号里的内容（行内代码、代码块）不会被当成公式，可以放心写 `$`。公式多的时候注意别用 `\begin{aligned}` 之外的裸 HTML 包裹，passthrough 只认上面这四个分隔符。

**MathJax 现在按页加载**，不用记开关：`layouts/_partials/extend_head.html` 会先去掉正文里的 `<pre>` / `<code>`，再看有没有 `$$`、`\[`、`\(`，有才注入脚本；另外 front matter 写 `math: true` 可以强制加载。想退回「全站无脑加载」就把 `hugo.yaml` 的 `params.math` 改成 `true`。当前 54 个页面里只有 2 篇数学笔记会加载它（改之前是 38 个页面全部加载）。

### 流程图 / 时序图

用 Mermaid 代码块，并且在 front matter 里写 `mermaid: true`，否则脚本不加载、页面上只会显示纯文本：

````markdown
```mermaid
graph TD
  A[开始] --> B{判断}
  B -->|是| C[执行]
```
````

图会跟着站点主题走：亮色用 `neutral`、暗色用 `dark`。切换主题后需要刷新页面，图才会换配色。

### 图片

图片放 `assets/images/<类目>/`，文章里照样用绝对路径引用：

```markdown
![说明文字](/images/blog/desk.jpg)
```

放 `assets/` 而不是 `static/`，是因为构建时 `layouts/_markup/render-image.html` 会把它们过一遍 Hugo 图片处理：

| 处理 | 效果 |
| :--- | :--- |
| 转 WebP（q80）+ 保留原格式兜底 | 现有 9 张图从 560 KB 降到 238 KB，约省 58% |
| 生成 640w / 1280w 两档（原图更小就只用原尺寸） | 手机上不会下 1280 的大图 |
| 写死 `width` / `height` | 图没加载完也不会把正文顶来顶去 |
| `loading="lazy"` + `decoding="async"` | 首屏之外懒加载 |

输出长这样（浏览器自己挑合适的档）：

```html
<picture>
  <source type="image/webp" srcset="...640w.webp 640w, ...1280w.webp 1280w">
  <img src="...1280w.jpg" width="1280" height="720" loading="lazy" decoding="async" alt="书桌一角">
</picture>
```

解析不到资源的图（外链、`.svg`、`.gif`、路径写错）会退回普通 `<img>`，不阻断构建；`check-content.mjs` 会同时查 `assets/` 和 `static/`，路径写错照样报错。

现在库里的占位图在 `assets/images/blog/`（`ink-sword.jpg`、`desk.jpg`），教学截图在 `assets/images/tool/typora/`，数轴图在 `assets/images/study/math/`。换图时不用自己压，Hugo 会处理，但原图也别扔进来一张 4000px 的（构建会慢）。

## 搜索

- 索引：`hugo.yaml` 里 `outputs.home` 加了 `JSON`，构建时由主题的 `layouts/index.json` 生成 `public/index.json`，字段是 `title / permalink / summary / tags / content`（由 `params.fuseOpts.keys` 决定）。
- 匹配：`params.fuseOpts` 里 `threshold: 0.3`、`minMatchCharLength: 2`，对中文来说两个字起才算命中，避免单个字乱匹配。想要更宽松就调大 `threshold`。
- 不想被搜到的页面写 `searchHidden: true`；搜索页和时间线页在模板里已经排除了。

索引里带全文，站点文章多了以后 `index.json` 会变大（现在七篇文章不到 10 KB）。如果涨到几百 KB，可以在 `params.search.contentLength` 限制索引的正文长度。

## 写作流水线

从「想写」到「线上」的完整动作，已经尽量压到几条命令。

### 1. 新建

```powershell
node scripts/new-post.mjs 学习/数学 "泰勒公式：常用展开与求极限的用法" --tags 数学二,极限
```

生成的文件已经带好 `title / date / draft: true / categories / tags / summary`，文件名由标题生成（空格转 `-`，全角标点自动去掉，避免 URL 变成一长串 `%E6%95%B0`）。可选参数：

| 参数 | 作用 |
| :--- | :--- |
| `--tags a,b` | 标签 |
| `--summary 文本` | 摘要 |
| `--slug 名字` | 手动指定文件名 |
| `--publish` | 直接 `draft: false`（默认草稿） |
| `--out 目录` | 输出到别处，默认 `content` |

脚本不会覆盖已存在的文件，分区名写错会直接报错并列出可用分区。

**子分区怎么加**：第一个参数写成 `分区/子分区` 就行，`categories` 只自动写顶层（`["学习"]`），层级由目录表达：

```powershell
node scripts/new-post.mjs 学习/数学 "数学二 第三章 不定积分"      # 已有的子分区
node scripts/new-post.mjs 学习/英语 "考研英语二 阅读长难句拆解"    # 新的子分区
```

目标子目录里还没有 `_index.md` 时，脚本会自动补一个（标题按目录名、简介先占位），否则 Hugo 只能用目录名当标题、`/学习/` 页的子分区磁贴也没有简介。补完记得回头看两处：`content/学习/英语/_index.md` 的 `summary` 是否合意；想让网页后台也能写它，得在 `.pages.yml` 里加一段 collection（见「在别的设备上写」）。

### 2. 写、预览、体检

```powershell
hugo server -D                                   # 带草稿预览
hugo --gc --minify                               # 生产构建
node scripts/check-content.mjs --public public    # 内容体检
```

体检会查这些东西：

| 检查项 | 级别 | 说明 |
| :--- | :--- | :--- |
| `title` 缺失 | 错误 | 分区页、功能页除外 |
| `date` 缺失 / 无法解析 | 错误 | 要求 `2026-12-25T10:00:00+08:00` 这种可解析格式 |
| `draft` 不是布尔 | 错误 | 写成 `"true"` 字符串会失败 |
| 代码围栏未闭合 | 错误 | 会指出从第几行开始没关 |
| 图片文件不存在 | 错误 | 按 `static/` 下的真实文件校验 |
| 内部链接是死链 | 错误 | 加 `--public public` 时对构建产物校验 |
| `categories` 不在分区里 | 警告 | 只提示，不阻塞 |
| 正文出现 H1 | 警告 | 主题已渲染标题，正文从 `##` 开始 |
| 图片/链接用相对路径 | 警告 | 建议改成 `/images/...` |
| `summary` 过长 | 警告 | 超过 110 字列表页会截断 |

不加 `--public` 时会跳过死链检查（因为要对着 `public/` 才有意义）。加 `--strict` 则警告也算失败，适合发版前跑一遍。

### 3. 推送

推送后两个工作流并行跑：`deploy.yml` 负责构建发布，`checks.yml` 跑同一套体检。**体检失败不会回滚已发布的站点**（两者是并行任务），它起到的是「下次改之前先知道哪坏了」的作用；如果你希望体检失败就拦住部署，把 `deploy.yml` 的 `build` 改成 `needs: check` 并在 `checks.yml` 里用 `workflow_call` 暴露成可复用工作流即可。

> 想让写文章完全离开电脑（网页上写、提交）也能做：Pages CMS / Sveltia CMS 都是「读 GitHub 仓库 + 提交 commit」的模式，加一个 `.pages.yml` 配置 + 用 GitHub 账号授权即可，不需要服务器。这属于纯账号侧操作（要授权第三方 GitHub App），需要时再加，不装也不影响现有流程。
>
> 本机范围内的「网页里写文章」已经用下面的本地后台解决了，不需要第三方 CMS。

## 本地写作后台

不想在编辑器里手敲 front matter、也不想每次手动跑三条命令的话，有三个入口，效果一样：

| 打开方式 | 说明 |
| :--- | :--- |
| 双击 `..\myblog_admin.bat` | 最省事：已在跑就直接开页面，没跑就静默起一个（不弹黑窗） |
| 双击 `..\myblog_admin_autostart.bat` | 菜单式：开/关开机自启、立即启动、停止、打开页面 |
| 博客顶栏「管理 → 本地后台」 | 面板里有一颗状态灯：绿＝在跑，红＝没跑；设了开机自启后，开机就常驻，点开即用 |

推荐设一次开机自启（`myblog_admin_autostart.bat` 里选 1）：它会往当前用户的 `启动` 文件夹放一个指向 `admin/daemon.vbs` 的快捷方式，登录 Windows 后以隐藏窗口拉起 `node admin/server.mjs`，日志追加到 `admin/server.log`（已进 `.gitignore`）。之后写博客只要点顶栏那颗「管理」。

页面结构：左边文章列表、中间表单 + Markdown 编辑、右边实时预览。

```
┌─────────────┬──────────────────────────┬────────────────────┐
│ 文章 / 分区页 │ 标题 时间 分类 标签 摘要   │  iframe 预览        │
│ 功能页 分组   │ Markdown 工具栏 + 正文    │  hugo server :1414 │
│ 搜索 / 新建   │ 构建+体检  保存  移入回收站 │  改完自动刷新        │
└─────────────┴──────────────────────────┴────────────────────┘
```

| 能做什么 | 怎么用 | 落到哪里 |
| :--- | :--- | :--- |
| 新建文章 | 「+ 新建」选分区填标题；下拉里子分区会缩进成 `　› 数学` | `content/<分区>/<标题>.md`（子分区即 `content/学习/数学/`），默认 `draft: true` |
| 新建分区 / 子分区 | 搜索框右边「＋分区」：上级留空＝顶层新分区，选某个分区＝建它的子分区 | 建目录 + `_index.md`（顶层自动排到已有分区之后）；勾着「同时写进 .pages.yml」时顺手插一段 Pages CMS collection，网页后台立刻能写 |
| 改 front matter | 表单里改标题/时间/分类/标签/摘要/草稿/Mermaid/隐藏导出 | 直接改写文件头部，未知字段原样保留 |
| 写正文 | Markdown 工具栏插入标题、加粗、链接、图片、代码块、公式、表格 | 文件正文 |
| 贴图 | 「图片」按钮选本地文件 | 存 `assets/images/uploads/YYYY-MM/`，正文插入 `![](/images/uploads/...)`，构建时自动转 WebP |
| 保存 | `Ctrl/Cmd + S` | 写盘；`hugo server` 立刻热更新预览 |
| 构建 + 体检 | 顶栏「构建 + 体检」或 `Ctrl/Cmd + Enter` | 跑 `hugo --gc --minify` + `node scripts/check-content.mjs --public public`，两步结果打在下方控制台 |
| 发布 | 顶栏「发布」 | `git add -A` → 提交（弹框填信息）→ `git push origin HEAD`，之后由 Actions 部署 |
| 删除 | 「移入回收站」 | 移到 `.trash/<时间戳>/...`，不是真删，可以手动捞回来 |
| 分区页 / 功能页 | 列表里它们单独分组 | 自动切到「整篇源码」模式，避免表单改坏 `layout` / `url` |

几个刻意的取舍：

- **零依赖**：只用 Node 内置模块（`node:http` / `node:fs`），不装 express、不装打包器，`node admin/server.mjs` 直接跑。
- **只绑本机**：监听 `127.0.0.1`，并校验 `Host` 头，别的机器连不上；每次启动生成随机 token 注入页面，所有写操作都要带 `x-admin-token`，防止你本机别的网页顺手 POST 过来。常驻（开机自启）也守这两条，风险面只有「本机浏览器」，且跨源写请求会因缺 CORS 预检被挡。
- **不依赖 CMS**：本地后台不读 `.pages.yml`、不走 GitHub App，发布用的是本机已配好的 git 凭据；Pages CMS 只是另一条并行入口（见下一节），删掉它本地后台照常工作。
- **不是真删除**：误点最多是文件进了 `.trash/`（已加进 `.gitignore`），不会丢。
- **预览带草稿**：后台拉起的 `hugo server` 带 `--buildDrafts --buildFuture`，草稿也能立刻看到；正式构建仍然排除草稿。
- **预览地址不由后台瞎拼**：`previewUrl` 优先取 `hugo list all` 里 Hugo 自己算出的 permalink（缓存 5 秒），只有还没构建过的新文件才按 urlize 规则近似拼。文件名里的空格、顿号、冒号、逗号都会被 Hugo 处理（`数学二 第一章 函数、极限与连续` → `/学习/数学/数学二-第一章-函数极限与连续/`），后台原来朴素拼接会 404 —— 这就是「有的文章点开找不到」的原因。
- **层级看目录**：`categories` 只写顶层分区（`["学习"]`），子分区靠目录 + `_index.md` 表达，不往 `categories` 里塞「数学」，避免 `/categories/` 出现重复层级。

命令行等价物（不想开浏览器时）：

```powershell
node admin/server.mjs                 # 只启动，不自动开浏览器
node admin/server.mjs --port 8788 --hugo-port 1415
$env:ADMIN_HUGO = "D:\tools\hugo.exe"; node admin/server.mjs   # 指定 hugo 路径
```

接口一览（都在 `/api/` 下，除 `GET` 外都要 token）：

| 接口 | 方法 | 作用 |
| :--- | :--- | :--- |
| `/api/posts` | GET | 文章清单 + git 状态 + 预览端口 |
| `/api/file?path=` | GET | 读单篇（front matter 条目 + 正文） |
| `/api/file` | POST | 有 `path` 改写、无 `path` 新建 |
| `/api/file/raw` | POST | 整篇源码保存（分区页 / 功能页用） |
| `/api/upload` | POST | dataURL 图片落盘到 `assets/images/uploads/`（构建时转 WebP） |
| `/api/trash` | POST | 移入 `.trash/` |
| `/api/section` | POST | 新建分区 / 子分区：建目录、写 `_index.md`、按需追加 `.pages.yml` |
| `/api/build` | POST | 构建 + 体检两步 |
| `/api/publish` | POST | 提交并推送 |

> 「发布」会真的执行 `git push`，用的是本机 git 凭据；第一次点之前确认一下当前分支是 `main`。

## 在别的设备上写（Pages CMS）

本地后台只能在这台电脑上跑。要在手机、平板或别的电脑上写，用 Pages CMS 的免费托管版——它不是另一套存储，只是「读仓库 + 提交 commit」的网页表单，配置就是仓库根目录的 `.pages.yml`。

使用步骤：

1. 打开 <https://app.pagescms.org/>，用 GitHub 登录；
2. 选择仓库 `JGOD6/JGOD6.github.io`，首次会让你安装它的 GitHub App（只授权这一个仓库就够）；
3. 左侧读到「文章 / 分区页 / 功能页」三组，说明 `.pages.yml` 生效了。

| 它在做什么 | 落到仓库 |
| :--- | :--- |
| 每个分区一个 collection：学习 · 数学 / 工具 / 归档 | `content/<分区>/*.md`，`_index.md` 通过 `exclude` 排除 |
| 新建文章 | 文件名 `{标题}.md`，文件名框可手动改（中文标题转出来的名字不满意就改） |
| 图片上传 | 存 `assets/images/`（构建时转 WebP），正文写入 `/images/<文件名>` |
| 草稿 | `draft: true`，不进构建 |
| 保存 = 发布 | 每次保存是一次 commit，直接触发 Actions 部署 |

三个必须知道的限制：

- **没有渲染预览**（免费版就是没有）。要看完整体效果，还是回本地后台，或者等 Actions 跑完看线上；
- 保存只重写表单里列出的键，`layout` / `url` / `outputs` / `placeholder` 这些靠 `settings.content.merge: true` 原样保留；搜索页和时间线页干脆不给 `fields`，以源码方式打开，想改就手改；
- 不想用了：删掉 `.pages.yml`（再在 GitHub 的 Applications 里撤销它的授权），站点构建完全不受影响。

分工建议：重活（写长文、调排版、看公式和图、构建体检）留在本地后台；轻活（改错字、补标签、发张图、把草稿转正）用 Pages CMS，在手机上就能干。

### 加一个子分区

不用再开终端、不用手改 YAML：本地后台「＋分区」→ 上级选 `学习` → 填名字（比如 `英语`）→ 建。它会做三件事：

1. 建 `content/学习/英语/` 和 `_index.md`（标题＝名字，简介＝你填的那行）；
2. 立刻出现在「＋新建」的分区下拉里（缩进成 `　› 英语`）；
3. 勾着「同时写进 .pages.yml」时，顺手在 `.pages.yml` 的 `posts` 里插一段 collection、在 `sections` 里插一段 `file`，网页后台刷新即可写这个子分区。

第 3 步是纯文本插入，只在 `.pages.yml` 结构可识别时执行；结构对不上（比如你把 `sections` / `utility` 组改名了）它不硬改，只在提示里说明原因，这时照下面的模板手改：

```yaml
      - name: english            # 唯一标识，别和别的 collection 重名
        label: 学习 · 英语        # 后台里显示的名字
        type: collection
        path: content/学习/英语   # 必须和真实目录一致
        exclude: [_index.md]
        subfolders: false
        create:
          label: 新建英语笔记
        filename:
          template: "{primary}.md"
          field: true
        view:
          fields: [title, date, draft]
          primary: title
          default: { sort: date, order: desc }
        fields:
          - { name: title, label: 标题, type: string, required: true }
          - name: date
            label: 发布时间
            type: date
            required: true
            options: { time: false }
          - { name: draft, label: 草稿（不进构建）, type: boolean, default: true }
          - name: categories
            label: 分区
            type: select
            required: true
            options:
              multiple: true
              values: [学习]      # 只写顶层，子分区靠目录
          - { name: tags, label: 标签, type: string, list: true }
          - { name: summary, label: 摘要, type: text }
          - { name: mermaid, label: 含 Mermaid 图, type: boolean }
          - name: body
            label: 正文
            type: rich-text
            options:
              preserve: [hugo-shortcodes]
```

同时在 `sections` 组里加一行（后台自动写时会一起加，`name` 用 `section-` 前缀 + 上面那个 id）：

```yaml
      - name: section-yingyu
        label: 学习 · 英语
        type: file
        path: content/学习/英语/_index.md
        operations: false
        fields:
          - { name: title, label: 标题, type: string, required: true }
          - { name: summary, label: 简介, type: text }
```

手改的话改完提交推送，刷新 Pages CMS 就能看到新分组。本地后台不用改任何配置——它每次直接扫 `content/` 目录，`_index.md` 一存在，新建下拉里就会出现 `　› 英语`。

## 导出功能

每篇文章底部有一行按钮：「导出这篇文章：Markdown / PDF」。

- **Markdown**：构建时每篇文章会额外生成一份 `index.md`（带完整 front matter），点按钮直接下载，文件名是文章标题。导出的文件可以原样丢回 `content/` 当源文件用，方便备份和迁移。
- **PDF**：调用浏览器打印（`window.print()`），在打印对话框里选「另存为 PDF」。`export.css` 里的 `@media print` 会隐藏导航、页脚、目录、分享按钮和导出按钮本身，并把代码块、表格、图片、公式设为不跨页截断，输出的是矢量文字，清晰且可搜索。

> 为什么不是「点一下就下载 PDF」：静态站点没有后端，浏览器里要同时保住公式和中文清晰度，最稳的就是走打印；用 `html2canvas` 之类的截图方案会把公式糊成位图。真要一键下载，得在 Actions 里用无头 Chrome 预先生成 PDF（需装中文字体，构建时间会明显变长）。

实现位置：按钮在 `layouts/_partials/extend_post_content.html`，Markdown 输出格式在 `hugo.yaml` 的 `mediaTypes` / `outputFormats` / `outputs`，模板是 `layouts/_default/single.md`，样式在 `assets/css/extended/export.css`。

## 性能

静态站点没有后端，能省的只有「不该传的字节」和「不该跑的脚本」，所以做了三件事：

| 项 | 之前 | 现在 | 做法 |
| :--- | :--- | :--- | :--- |
| MathJax | 54 个 HTML 页面里 38 个都加载（含首页、标签页、纯文字文章） | 只有 2 篇数学笔记加载 | `extend_head.html` 先剥掉 `<pre>`/`<code>`，再看正文有没有 `$$` / `\[` / `\(`；另可用 `math: true` 强制 |
| 文章图片 | 原图直出 9 张共 560 KB（JPG/PNG） | WebP 共 238 KB，省 58%；手机还只下 640w | `layouts/_markup/render-image.html`：WebP q80 + 640w/1280w + 宽高 + 懒加载，原格式做兜底 |
| 布局跳动 | 图片没有尺寸，加载完页面会往下顶 | 无 | `width` / `height` 直接用图片真实尺寸 |

还有一条不属于页面性能、但属于「打开目录会犯迷糊」的问题：Hugo 不会清理目标目录里的孤儿文件，`public/` 里可能留着已删除文章的旧页面和旧指纹 CSS。两种清法：

```powershell
hugo --gc --minify --cleanDestinationDir   # 构建时顺手删掉多余产物（推荐）
# 或者双击外层目录的 myblog_cleanpublic.bat，删掉 public/ 后重建
```

## 评论与统计

两块都是「代码已就位、开关留空」，填一行配置就生效，不填就一个字节都不多下。

### 评论：Giscus

评论存在仓库的 GitHub Discussions 里，不用服务器、不用数据库、没有广告，访客用 GitHub 账号发言。实现在 `layouts/_partials/comments.html`：

- **懒加载**：离视口 800px 才开始下载 `giscus.app/client.js`，没人评论的文章不多花一个请求；
- **主题跟随**：PaperMod 切主题是改 `html[data-theme]`，这里用 `MutationObserver` 把新主题推给评论 iframe；
- **全站默认开**，不想开的页面在 front matter 写 `comments: false`。

开启需要三步（都在 GitHub 网页上点）：

1. 仓库 **Settings → General → Features** 勾上 **Discussions**；
2. 进 **Discussions 标签 → 分类旁的铅笔图标 → New category**，名字 `评论`、类型选 **Announcements**（只有维护者能发新贴，读者只能回复，正是评论该有的形态）；
3. 打开 <https://giscus.app/zh-CN>，仓库填 `JGOD6/JGOD6.github.io`，分类选 `评论`，页面下方生成的 `data-category-id`（形如 `DIC_kwDOWeZt-84C...`）复制回来填到 `hugo.yaml`：

```yaml
params:
  giscus:
    categoryId: "DIC_kwDOWeZt-84C..."   # 填这一行就够了，其余已配好
```

`repoId` 已经填好（`R_kgDOWeZt-w`），`mapping: pathname` 表示「一个 URL 一个讨论帖」——文章改标题换 URL 的话旧评论不会跟过来，所以定稿后再开评论比较稳。

### 统计：GoatCounter 或 Cloudflare

`layouts/_partials/analytics.html` 认两个开关，二选一，两个都空就什么都不注入：

| 方案 | 免费额度 | 能看到什么 | 要做什么 |
| :--- | :--- | :--- | :--- |
| **GoatCounter** | 个人非商业免费，无限站点 | 每篇文章浏览量、来源、国家、屏幕尺寸，有公开只读面板 | 注册拿 `https://<子域>.goatcounter.com`，填 `params.analytics.goatcounter: "https://<子域>.goatcounter.com/count"` |
| **Cloudflare Web Analytics** | 免费 | PV/UV、来源、Core Web Vitals | Cloudflare 后台加站点（不用改 DNS），复制 token 填 `params.analytics.cloudflare` |

两者都不写 cookie、不采集个人信息，脚本 3 KB 左右、`async`/`defer`，不挡渲染。国内访问 `gc.zgo.at` 一般没问题，Cloudflare 的 `beacon.min.js` 偶尔慢，哪个顺手用哪个。

## Logo 与图标

现在是占位版：深色圆角底 + 白色剑身 + 金色护手。要换的话按这三处来，尺寸别改：

| 文件 | 尺寸 | 用途 |
| :--- | :--- | :--- |
| `static/favicon.ico` | 内含 16/32/48 | 浏览器标签页 |
| `static/favicon-16x16.png` | 16×16 | 标签页、书签 |
| `static/favicon-32x32.png` | 32×32 | 高分屏标签页 |
| `static/apple-touch-icon.png` | 180×180 | iOS 添加到主屏 |
| `static/images/brand/logo-512.png` | 512×512 | 原图、分享预览 |
| `assets/images/brand/logo-512.png` | 512×512 | 导航栏图标来源（构建时缩到 26px 高） |

`assets/` 和 `static/` 各放一份是因为导航栏图标走 Hugo 的图片处理（需要 `assets/`），而 favicon 只要求能被原样访问（`static/`）。换图时两份都替换，保持一致。

## 部署

推送到 `main` 即自动部署：

```powershell
git add .
git commit -m "更新文章"
git push
```

GitHub Actions（`.github/workflows/deploy.yml`）会在 ubuntu 上装 Hugo 0.173.0、执行 `hugo --gc --minify`，把 `public/` 发布到 Pages，约 1–2 分钟上线。也可以在仓库 **Actions** 页面手动触发（`workflow_dispatch`）。

同时 `.github/workflows/checks.yml` 会在每次推送和 PR 上跑一遍内容体检：先构建，再用 `node scripts/check-content.mjs --public public` 查 front matter、图片和死链。它和部署是并行任务，体检失败不会阻止发布，但能第一时间指出哪篇文件有问题。

构建失败时点开对应运行记录看日志，本地先跑一遍 `hugo --gc --minify` 通常就能复现问题；内容问题则跑 `node scripts/check-content.mjs --public public`。

## 配置说明

`hugo.yaml` 关键项：

| 配置 | 说明 |
| :--- | :--- |
| `baseURL` | 站点地址，改域名时必须同步改 |
| `title` | 站点标题「湫境剑」 |
| `theme` | `PaperMod` |
| `defaultContentLanguage` | `zh-cn`，决定 `<html lang>` 和主题文案语言（键名必须全小写） |
| `languages.zh-cn` | `label`（语言名）、`title`、`locale`；**没有** `languageName` 这个键，Hugo 0.158 起已移除 |
| `menu.main` | 顶部导航，当前 6 项：首页 / 学习 / 工具 / 归档 / 时间线 / 搜索 |
| `params.mainSections` | 首页列出的分区：学习、工具、归档 |
| `params.label` | 导航栏文字与图标（`icon` 指向 `assets/` 下的图，构建时缩到 32px 高） |
| `params.tagline` | 品牌副标「墨与剑的记事本」，显示在顶栏站名下面 |
| `params.heroKicker` | 首页 hero 上方那行小字 |
| `params.admin` | 顶栏「管理」入口：`enabled` 总开关，`local` 本地后台地址，`remote` Pages CMS 地址，`note` 面板底注 |
| `params.description` | 站点描述，用于 `<meta name="description">` 和分享卡片 |
| `params.homeInfoParams` | 首页简介的标题和正文 |
| `params.dateFormat` | `2006年1月2日`，统一列表和文章页的日期格式 |
| `params.fuseOpts` | 搜索参数与索引字段 |
| `params.math` | 全站强制注入 MathJax；默认 `false`，改成按页自动判断（正文有公式才加载） |
| `params.comments` | 全站开评论区；单篇不想开就在 front matter 写 `comments: false` |
| `params.giscus` | 评论区参数，`categoryId` 留空则整块不渲染 |
| `params.analytics` | 访问统计，`goatcounter` / `cloudflare` 填一个，都空则不注入脚本 |
| `markup.goldmark.renderer.unsafe` | 允许输出原始 HTML，MathJax 脚本需要 |
| `markup.goldmark.extensions.passthrough` | 公式分隔符白名单，必须与 `math.html` 里的 MathJax 配置保持一致 |
| `outputs.page` | `[HTML, markdown]`，导出功能依赖它 |
| `outputs.home` | `[HTML, RSS, JSON]`，站内搜索依赖 `JSON` |

### 中文与本地化：两个坑

1. **主题只有 `zh.yaml`，没有 `zh-cn.yaml`。** 语言键写成 `zh-cn` 后，主题文案会回退成英文（出现 `1 min`、`December`）。解决办法是在项目根目录放一份 `i18n/zh-cn.yaml`，内容照抄 `themes/PaperMod/i18n/zh.yaml`；主题升级后如果多出新文案，把新条目同步过来即可。
2. **Hugo 的日期本地化不认 `zh-cn`。** `:date_long` 仍会输出英文月份，所以两处都改成显式格式：`params.dateFormat: "2006年1月2日"` 管列表和文章页，`layouts/archives.html` 里把月份分组从 `"January"` 改成 `"1"` 并手动拼「月」。动过这两处就不用再管语言标记了。

## 注意事项

- `public/`、`resources/`、`.hugo_build.lock` 是构建产物，已在 `.gitignore` 中排除，**不要手动提交**。
- `hugo` 构建不会清理目标目录里已经不存在的页面，`public/` 可能残留旧结构的幽灵页面（本地预览时能看到）。需要干净重建就整个删掉 `public/` 再构建，或用仓库外层目录的 `myblog_cleanpublic.bat`。
- 主题是 Git Submodule，**不要直接改 `themes/PaperMod/` 里的文件**，所有定制走项目根目录的 `layouts/`、`assets/`、`i18n/`（同名文件自动覆盖主题）。升级主题：

  ```powershell
  git submodule update --remote themes/PaperMod
  ```

  升级后记得回头看：`layouts/archives.html` 是抄主题模板改的，主题那边改了模板结构就得跟着同步。
- 文章始终是 `content/` 下的纯 Markdown，不依赖任何第三方平台，可随时迁移。

## 仓库外层的四个辅助脚本

放在 `D:\Class\Blog\`（仓库外，不会提交）：

| 脚本 | 作用 |
| :--- | :--- |
| `myblog_update.bat` | `git add` → `commit`（可传提交信息）→ `push`，一条龙发布 |
| `myblog_cleanpublic.bat` | 删掉 `public/` 后用当前内容重建，清掉旧结构残留；也接受路径参数，可把站点文件夹拖上去 |
| `myblog_admin.bat` | 打开本地后台：已在跑就直接开页面，没跑就静默起一个 |
| `myblog_admin_autostart.bat` | 本地后台的启停面板：开/关开机自启、立即启动、停止、打开页面 |

`myblog_update.bat` 和这两个 admin 脚本是 UTF-8 + `chcp 65001`，`myblog_cleanpublic.bat` 是 GBK + `chcp 936`（换成 UTF-8 保存后中文会乱码），改的时候别混。另外两点容易踩：文件必须是 **CRLF 换行**（LF 会让多行 `if (...)` 块解析错乱），`if (...)` 块里也不要写半角括号，会提前闭合代码块。

真正的启停逻辑在仓库里，bat 只是薄壳：

| 文件 | 作用 |
| :--- | :--- |
| `admin/daemon.vbs` | 以隐藏窗口拉起 `node admin/server.mjs`，日志追加到 `admin/server.log`。**必须是纯 ASCII**：wscript 按系统 ANSI 读 .vbs，中文注释在 GBK 机器上会直接语法报错 |
| `admin/autostart.ps1` | `-Action status/enable/disable/start/stop/open`，负责启动项快捷方式与进程启停 |

开机自启落在一个快捷方式上：`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\myblog-admin.lnk` → `wscript.exe "…\admin\daemon.vbs"`（窗口样式 7 = 最小化隐藏）。不想要了就 `myblog_admin_autostart.bat` 选 2，或者直接删这个 lnk。

排查顺序永远是：顶栏「管理」面板的状态灯 → `admin\server.log` 最后 20 行 → `myblog_admin_autostart.bat` 的状态区（会显示 pid 与端口占用）。

## 日期格式这个坑（Pages CMS 用户必看）

Pages CMS 保存的日期是 `2026-12-25T20:38+08:00`——带时区、**但没有秒**。Hugo 默认只认带秒的 RFC3339，遇到这种日期会直接报 `the "date" front matter field is not a parsable date` 并中止构建。

最初的解法是在 `hugo.yaml` 里加 `frontmatter.date` 白名单，把无秒写法收进来。**这个做法是错的**：实测（4 种变体：列表形式、只留一条、写成字符串、整段保留）都会让 Hugo 日期解析静默失败，全站文章日期变成 `0001-01-01`，`hugo list all` 一眼就能看到。现在的做法是：

1. `hugo.yaml` 里**没有** `frontmatter:` 配置块，日期完全交给 Hugo 默认解析；
2. `.pages.yml` 里三处 `date` 字段都设成 `time: false`——Pages CMS 只把日期存到「天」（`2026-12-25`），不写时分和时区，这个格式 Hugo 永远认；
3. `scripts/check-content.mjs` 仍按 Hugo 的白名单校验（`HUGO_DATE` 正则），无秒的 ISO 时间会被判错，作为护栏拦住手写 front matter 的失误。

要精确到时间的文章，直接在文件里手写带秒的 `date: 2026-12-25T20:38:00+08:00` 即可。

## License

本仓库内容采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可协议。
