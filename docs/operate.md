# 部署、配置与运维

> 返回 [README](../README.md)｜相关：[写文章](writing.md)、[本地后台](local-admin.md)

## 部署

推送到 `main` 即自动部署：

```powershell
git add .
git commit -m "更新文章"
git push
```

`.github/workflows/deploy.yml` 在 ubuntu 上装 Hugo 0.173.0、跑 `hugo --gc --minify`、把 `public/` 发到 Pages，约 1–2 分钟上线。也能在仓库 **Actions** 页面手动触发（`workflow_dispatch`）。

`checks.yml` 在每次推送和 PR 上并行跑内容体检：先构建，再 `node scripts/check-content.mjs --public public`。

**体检失败不会拦住发布**（两者是并行任务），它起的是「下次改之前先知道哪坏了」的作用。要拦住的话，把 `deploy.yml` 的 `build` 改成 `needs: check`，并在 `checks.yml` 里用 `workflow_call` 暴露成可复用工作流。

构建失败就先在本地复现：`hugo --gc --minify` 通常能看到同一条报错；内容问题跑 `node scripts/check-content.mjs --assets assets --public public`。

## hugo.yaml 关键项

| 配置 | 说明 |
| :--- | :--- |
| `baseURL` | 站点地址，改域名时必须同步改 |
| `title` | 站点标题「湫境剑」 |
| `theme` | `PaperMod` |
| `defaultContentLanguage` | `zh-cn`，决定 `<html lang>` 和主题文案语言（键名必须全小写） |
| `timeZone` | `Asia/Shanghai`，front matter 没写偏移量时按它解释 |
| `languages.zh-cn` | `label` / `title` / `locale`；**没有** `languageName` 这个键（Hugo 0.158 起移除） |
| `enableRobotsTXT` | 生成 `/robots.txt`（模板 `layouts/robots.txt`），指向 sitemap |
| `menu.main` | 顶部导航六项：首页 / 学习 / 工具 / 归档 / 时间线 / 搜索 |
| `params.mainSections` | 首页列出的分区：学习、工具、归档 |
| `params.author` | 输出 `<meta name="author">` 与分享卡片署名 |
| `params.assets.theme_color` | 浅色模式地址栏配色（深色那条在模板里） |
| `params.label` | 导航栏文字与图标（`icon` 指向 `assets/`，构建时缩到 32px 高） |
| `params.tagline` | 品牌副标「墨与剑的记事本」 |
| `params.heroKicker` | 首页 hero 上方那行小字 |
| `params.admin` | 顶栏「管理」入口：`enabled` 总开关、`local` 本地后台、`remote` Pages CMS（**3.x 的路由是 `/github/<owner>/<repo>/<branch>`，少写 `github/` 会 404**）、`note` 底注 |
| `params.description` | 站点描述，用于 `<meta name="description">` 和分享卡片 |
| `params.homeInfoParams` | 首页简介 |
| `params.dateFormat` | `2006年1月2日`，统一列表和文章页日期 |
| `params.search` | 站内搜索：`contentLength` 索引正文长度、`fields` 索引字段、`limit` / `fuzzy` 前端行为 |
| `params.ShowFullTextinRSS` | RSS 输出全文（`content:encoded`），配合 `layouts/rss.xml` |
| `params.math` | 全站强制加载 KaTeX；默认 `false`，按页自动判断 |
| `params.comments` / `params.giscus` | 评论区开关与参数 |
| `params.analytics` | 访问统计，`goatcounter` / `cloudflare` 填一个 |
| `markup.goldmark.renderer.unsafe` | 允许输出原始 HTML，公式脚本需要 |
| `markup.goldmark.extensions.passthrough` | 公式分隔符白名单，必须与 `math.html` 一致 |
| `outputs.page` | `[HTML, markdown]`，导出功能依赖它 |
| `outputs.home` | `[HTML, RSS, JSON]`，站内搜索依赖 `JSON` |
| `pagination.disableAliases` | `true`，不生成 `/page/1/` 这类空别名页（全站 20 个，只有一张跳转卡，没正文、没 h1） |

## 中文与本地化：两个坑

1. **主题只有 `zh.yaml`，没有 `zh-cn.yaml`。** 语言键写成 `zh-cn` 后主题文案会回退成英文（出现 `1 min`、`December`）。解法是根目录放一份 `i18n/zh-cn.yaml`，内容照抄 `themes/PaperMod/i18n/zh.yaml`；主题升级后同步新条目。
2. **Hugo 的日期本地化不认 `zh-cn`。** `:date_long` 仍输出英文月份，所以两处显式写死：`params.dateFormat: "2006年1月2日"` 管列表和文章页，`layouts/archives.html` 里把月份分组改成数字并手动拼「月」。

## 评论：Giscus

评论存在仓库的 GitHub Discussions 里，不用服务器、不用数据库、没有广告，访客用 GitHub 账号发言。实现在 `layouts/_partials/comments.html`：

- **懒加载**：离视口 800px 才下载 `giscus.app/client.js`；
- **主题跟随**：PaperMod 切主题是改 `html[data-theme]`，这里用 `MutationObserver` 把新主题推给评论 iframe；
- **全站默认开**，单篇在 front matter 写 `comments: false` 关掉。

开启三步（都在 GitHub 网页上点）：

1. 仓库 **Settings → General → Features** 勾上 **Discussions**；
2. **Discussions 标签 → 分类旁铅笔 → New category**，名字 `评论`、类型 **Announcements**（只有维护者能发新贴，读者只能回复）；
3. 打开 <https://giscus.app/zh-CN>，仓库填 `JGOD6/JGOD6.github.io`，分类选 `评论`，把生成的 `data-category-id` 填回 `hugo.yaml`：

```yaml
params:
  giscus:
    categoryId: "DIC_kwDOWeZt-84DOV1_"   # 填这一行就够了
```

`repoId` 已配好（`R_kgDOWeZt-w`）。`mapping: pathname` 表示「一个 URL 一个讨论帖」，文章改标题换 URL 后旧评论不会跟过来，所以定稿后再开评论比较稳。

## 统计：GoatCounter（已接入）

`layouts/_partials/analytics.html` 认两个开关，填哪个注入哪个，都空就一个字节都不加。**当前用的是 GoatCounter**：

```yaml
params:
  analytics:
    goatcounter: "https://jgod6.goatcounter.com/count"
    cloudflare: ""
```

看数据去 <https://jgod6.goatcounter.com/>（同一个 GitHub 账号登录）。每篇文章的路径就是它的页面标识，`/学习/数学/...` 这种中文路径在面板里会显示成解码后的样子。

| 方案 | 免费额度 | 能看到什么 | 要做什么 |
| :--- | :--- | :--- | :--- |
| **GoatCounter**（在用） | 个人非商业免费，站点不限 | 每篇浏览量、来源、国家、屏幕尺寸，有公开只读面板 | 已配好，换账号就改 `params.analytics.goatcounter` |
| **Cloudflare Web Analytics** | 免费 | PV/UV、来源、Core Web Vitals | Cloudflare 后台加站点（不用改 DNS），token 填 `params.analytics.cloudflare` |

都不写 cookie、不采集个人信息，脚本 3 KB 左右、`async`/`defer`。国内访问 `gc.zgo.at` 一般没问题，Cloudflare 的 `beacon.min.js` 偶尔慢，两个都填会同时跑两套。

**本地预览不计数**：`analytics.html` 用 `hugo.IsServer` 判断，`hugo server`（含后台的 1414）不注入脚本，只有 `hugo --gc --minify` 和 CI 构建才输出。否则你本地改稿刷新几百次，面板里的数据就没法看了。

另外装了 uBlock / AdGuard 的访客会被拦住，实际 PV 会比面板数字略高，这是所有前端统计的通病。

## 搜索索引与 RSS

两个都是「输出层」的东西：一个给站内搜索，一个给订阅器，都在构建时生成，不进版本库。

### 搜索索引 `/index.json`

由主题模板 `layouts/index.json` 生成，前端是 `assets/js/fastsearch.js`（项目里覆盖了一份，只加了一件事：结果条目在标题下多显示一行摘要）。

| 项 | 现在的值 | 说明 |
| :--- | :--- | :--- |
| `params.search.fields` | `title`、`summary`、`tags`、`content` | `title`/`permalink` 始终在条目里，不用重复写 |
| `params.search.contentLength` | `1000` | 正文只存前 1000 字；`0` = 全文 |
| `params.search.limit` | `20` | 最多列出 20 条结果 |
| `params.search.fuzzy` | `true` | 标题/标签允许错字容错 |

实测：7 篇文章的索引 15 KB（全文索引时 25.7 KB）。代价是**超长文章的后半段搜不到**，想补就把 `contentLength` 调大或设 `0`。

旧的 `params.fuseOpts` 已经删掉了：主题仍兼容它（`keys` / `limit` / `isCaseSensitive`），但本站统一写在 `search` 下，避免两处配置打架。`searchHidden: true` 的文章不进索引。

### RSS `/index.xml`

`params.ShowFullTextinRSS: true` 打开全文输出（`content:encoded`）。项目覆盖的 `layouts/rss.xml` 在主题版本上多做了两件事，靠 `layouts/_partials/rss-body.html` 完成：

| 处理 | 为什么 |
| :--- | :--- |
| `src` / `href` 的 `/...` 补成 `https://jgod6.github.io/...` | 阅读器会把 `/images/x.jpg` 解析到它自己的域名，图直接断 |
| 去掉 `<picture>` / `<source>` 和 `img` 的 `srcset` / `sizes` | 响应式图用的也是站内相对路径，留着就是一堆 404；只保留绝对地址的 `src` |

已知取舍：**正文里的公式在 RSS 里是 LaTeX 源码**（`\[ ... \]` 原样），阅读器不会渲染 —— 这是全文 RSS 的通病，点进网页才好看。另外 `<description>` 仍是摘要，全文只在 `content:encoded` 里。

## 产物与仓库卫生

- `public/`、`resources/`、`.hugo_build.lock`、`.trash/`、`admin/*.log` 都在 `.gitignore` 里，**不要手动提交**。
- `hugo` 不清理目标目录里已删除的页面，`public/` 会残留旧结构的幽灵页（本地看生产效果时会看到）。干净重建用 `hugo --gc --minify --cleanDestinationDir`，或双击外层 `myblog_cleanpublic.bat`。
- 用 `hugo server` 看效果时，建议加 `--renderToMemory`：否则开发版页面（`noindex`、`localhost` canonical）会被写进 `public/`，把手动构建的生产产物盖掉，体检也就查错了对象。本地后台已经在 `startHugo()` 里加了这个参数。
- 主题是 Git Submodule，**不要直接改 `themes/PaperMod/`**。升级：

  ```powershell
  git submodule update --remote themes/PaperMod
  ```

  升级后回头看 `layouts/archives.html`（抄主题模板改的），主题结构变了就得跟着同步。
- 文章始终是 `content/` 下的纯 Markdown，不依赖第三方平台，随时可迁走。

## 常见故障速查

| 现象 | 原因 | 处理 |
| :--- | :--- | :--- |
| 全站日期显示 `0001-01-01`，构建不报错 | `hugo.yaml` 里出现过 `frontmatter:` 白名单 | 删掉整个 `frontmatter:` 块，日期交给默认解析；详见 [Pages CMS · 日期坑](pages-cms.md#日期格式这个坑必看) |
| 本地 `hugo server` 看着正常，线上却是旧内容 / `public/` 里有 `noindex` | 开发服务器把页面写进了 `public/` | 用 `--renderToMemory`，然后 `hugo --gc --minify --cleanDestinationDir` 重建 |
| 后台点某篇文章预览 404 | 文件名里的空格 / 顿号被 Hugo 改写，后台朴素拼接算错 | 已修：`previewUrl` 走 `hugo list all` 的真实 permalink；实在不对就重启后台刷新缓存 |
| 后台页面能开，保存报 403 / 提示 token 不对 | 后台重启后 token 换了，旧标签页还带旧 token | 刷新页面 |
| 顶栏「管理」状态灯是红的 | 8787 没在听 | `pwsh -File admin\autostart.ps1 -Action start`，或双击 `myblog_admin.bat` |
| 双击 `daemon.vbs` 没反应、后台没起 | 文件里混进了中文注释（wscript 按 ANSI 读） | 保持 `.vbs` 纯 ASCII；看 `admin/daemon.log` 有无 `ERROR:` 行 |
| 外层 bat 双击后中文乱码 / 逻辑跳错 | 存成了 UTF-8 或 LF 换行 | 按各脚本既定的编码存（65001 / 936），换行用 CRLF |
| 列表页底色和首页不一致 | `.list{background:var(--code-bg)}` 压过 `body` | 皮肤里保留 `body, body.list{background-color:var(--bg)}` |
| 顶栏品牌区错位、按钮换行 | 主题 `.header-nav a{display:block}` 覆盖 | 用 `.header-nav > .brand` 这类更高特异性选择器 |
| Mermaid 图不显示，只有一段代码 | front matter 少了 `mermaid: true` | 补上；切主题后要刷新才换配色 |
| `check-content` 报「图片不存在」 | 图放错目录或路径不是 `/images/...` | 图放 `assets/images/` 或 `static/`，正文用绝对路径 |
