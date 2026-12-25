# 湫境剑

基于 [Hugo](https://gohugo.io/) + [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 的个人博客。Markdown 写作，推到 `main` 后由 GitHub Actions 构建并发布到 GitHub Pages。

> 在线地址：<https://jgod6.github.io/>

## 站内能力

| 功能 | 入口 | 说明 |
| :--- | :--- | :--- |
| 首页 | `/` | 站点简介 + 分区磁贴 + 按时间倒序的文章卡片 |
| 分区 | 顶部导航 | 学习 / 工具 / 归档三个分区，各有分区页 |
| 子分区 | `/学习/` 页头下方 | 有子分区时自动列磁贴（篇数 + 名称 + 摘要）；文章页面包屑走完整层级「首页 / 学习 / 数学」 |
| 时间线 | `/时间线/` | 全站文章按「年 → 月」分组 |
| 搜索 | `/搜索/` | 前端手写检索（`fastsearch.js`），结果带标题 + 摘要；索引是构建产物 `index.json` |
| 标签 | `/tags/` | 写了 `tags` 才生成 |
| 导出 | 每篇文章底部 | Markdown 下载 + PDF（浏览器打印） |
| 接着读 | 每篇文章底部 | 按 tags / 分区自动推荐 3 篇相关文章 |
| 分享卡片 | 任意页面被分享时 | 统一的 1200×630 墨金卡片；文章有正文图就用那张；推特等平台一律出大图卡 |
| 订阅 | `/index.xml` | RSS 全文输出（`content:encoded`），图片与链接都是绝对地址 |
| 统计 | 后台面板 | GoatCounter，看 <https://jgod6.goatcounter.com/> |
| 管理入口 | 顶栏右上「管理」 | 本地后台（`127.0.0.1:8787`）与网页后台（Pages CMS 3.x，链接必须带 `/github/` 前缀）两个入口 |
| 评论 | 文章底部 | Giscus（存在 GitHub Discussions） |
| 阅读体验 | 文章页 | 目录可折叠、点图放大、深色模式压暗白底截图、公式由本地 KaTeX 渲染 |
| 404 | 任意错误地址 | 中文提示 + 搜索/时间线/首页三个出口 + 最近 5 篇 |

| 组件 | 用途 |
| :--- | :--- |
| Hugo v0.173.0 | 静态站点生成器，CI 固定同一版本 |
| PaperMod | 主题，Git Submodule 引入 |
| KaTeX 0.16 / Mermaid 11 | 公式 / 图表，都按页按需加载（KaTeX 已内置到 `static/vendor/`，不走 CDN） |
| Node.js 18+ | 本地脚本：内容体检、新建文章、写作后台（零第三方依赖） |
| GitHub Actions + Pages | 推送即构建部署，同时跑内容体检 |

## 快速开始

需要 Hugo **v0.173.0**（与 CI 一致）、Git、Node 18+。

```powershell
git clone --recurse-submodules https://github.com/JGOD6/JGOD6.github.io.git
cd JGOD6.github.io
hugo server -D                     # http://localhost:1313/，含草稿，热重载
```

忘了带子模块就补一句 `git submodule update --init --recursive`。VS Code 里按 `Ctrl+Shift+B` 也能直接跑（任务名 `Hugo Server`，已带 `-D`）。

## 日常四条命令

```powershell
node scripts/new-post.mjs 学习/数学 "文章标题" --tags 数学二,极限   # 1. 新建（默认草稿）
hugo server -D                                                    # 2. 预览
hugo --gc --minify --cleanDestinationDir && node scripts/check-content.mjs --assets assets --public public   # 3. 构建 + 体检
git add . ; git commit -m "更新文章" ; git push                     # 4. 发布（Actions 自动上线）
```

不想敲命令就用本地后台：双击仓库外层的 `myblog_admin.bat`，或在博客顶栏点「管理」——那里有表单、实时预览、贴图、构建体检和发布按钮。

## 目录一览

```
myblog/
├── content/            文章与页面（分区靠目录表达）
├── layouts/            覆盖主题的模板（首页 / 列表 / 文章 / 顶栏 / 404 / RSS / 图片渲染）
├── assets/             skin.css 皮肤、搜索前端、图片源文件
├── static/             favicon 等原样发布的东西
├── admin/              本地写作后台（Node，只在本机跑）
├── scripts/            内容体检、新建文章
├── docs/               本项目的详细文档
├── i18n/zh-cn.yaml     中文文案（主题只带 zh.yaml）
├── .pages.yml          Pages CMS（网页后台）配置
├── hugo.yaml           站点配置
└── themes/PaperMod/    主题 Submodule，不要手改
```

每个文件的职责见 [docs/structure.md](docs/structure.md)。

## 文档

| 文档 | 内容 |
| :--- | :--- |
| [docs/structure.md](docs/structure.md) | 完整目录树、每个文件的职责、放文件的三条规矩 |
| [docs/writing.md](docs/writing.md) | 新建文章、front matter 字段、公式、Mermaid、图片、导出、搜索、体检项 |
| [docs/local-admin.md](docs/local-admin.md) | 本地后台：三个入口、开机自启、界面、能力、接口、日志、排查 |
| [docs/pages-cms.md](docs/pages-cms.md) | 网页后台 Pages CMS：配置、限制、加子分区、日期格式的坑 |
| [docs/theme.md](docs/theme.md) | 版式与皮肤：设计令牌、模板覆盖、层级展示、图片处理、Logo |
| [docs/operate.md](docs/operate.md) | 部署与 CI、hugo.yaml 配置表、中文本地化、评论统计、常见故障速查 |

## 三条约定

1. **内容只进 `content/`**：文章是纯 Markdown，不依赖任何第三方平台，随时能迁走。
2. **不改 `themes/PaperMod/`**：所有定制走根目录同名模板、`assets/css/`、`i18n/`，自动覆盖主题。
3. **不提交构建产物**：`public/`、`resources/`、`.trash/`、`admin/*.log` 已在 `.gitignore`。

## License

本仓库内容采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可协议。
