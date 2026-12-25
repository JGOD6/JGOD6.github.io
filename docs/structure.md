# 目录结构与文件职责

> 返回 [README](../README.md)

## 全量结构

```
myblog/
├── .github/workflows/
│   ├── deploy.yml                    # 构建 + 部署到 GitHub Pages
│   └── checks.yml                    # 每次推送跑内容体检（front matter / 图片 / 死链）
├── .vscode/tasks.json                # VS Code 任务：一键 hugo server（带草稿）
├── archetypes/default.md             # hugo new 用的文章模板
├── admin/                            # 本地写作后台（零依赖 Node，只在本机跑）
│   ├── server.mjs                    # HTTP 服务：接口 + 拉起 hugo server + 心跳
│   ├── daemon.vbs                    # 隐藏窗口启动 node（纯 ASCII，别加中文注释）
│   ├── autostart.ps1                 # 开机自启与启停：status/enable/disable/start/stop/open
│   ├── lib/frontmatter.mjs           # front matter 解析与回写
│   ├── public/                       # 后台界面：index.html / app.js / style.css
│   ├── daemon.log                    # 后台自身的启动记录（不入库，超 1MB 自动换 .1）
│   └── server.log                    # node 的运行输出（不入库）
├── scripts/
│   ├── check-content.mjs             # 内容体检
│   └── new-post.mjs                  # 命令行新建文章
├── assets/                           # 走 Hugo 处理管线的东西
│   ├── js/fastsearch.js              # 站内搜索前端（覆盖主题版：结果条目多一行摘要）
│   ├── css/extended/
│   │   ├── skin.css                  # 整套皮肤：设计令牌、顶栏、hero、卡片、正文、目录、时间线
│   │   ├── site.css                  # 首页留白、时间线计数、搜索结果摘要等微调
│   │   └── export.css                # 导出按钮 + 打印排版
│   └── images/
│       ├── blog/                     # 文章配图
│       ├── study/math/               # 数轴图
│       ├── tool/typora/              # 教学截图
│       ├── uploads/                  # 后台贴图落盘处（按月分目录）
│       └── brand/logo-512.png        # 导航栏图标来源（构建时缩到 32px 高）
├── content/                          # 所有文章与页面
│   ├── 学习/
│   │   ├── _index.md                 # 分区页：学习
│   │   └── 数学/
│   │       ├── _index.md             # 分区页：数学（学习 › 数学）
│   │       └── *.md
│   ├── 工具/
│   │   ├── _index.md
│   │   └── *.md
│   ├── 归档/
│   │   ├── _index.md
│   │   └── *.md
│   ├── search.md                     # 搜索页（layout: search，url: /搜索/）
│   └── 时间线.md                      # 时间线页（layout: archives，url: /时间线/）
├── i18n/zh-cn.yaml                   # 中文文案（主题只带 zh.yaml，zh-cn 要自己补）
├── layouts/                          # 覆盖主题模板，同名文件优先级更高
│   ├── 404.html                      # 中文 404
│   ├── archives.html                 # 时间线（年 → 月分组，月份输出「12月」）
│   ├── index.html                    # 首页：hero + 分区磁贴 + 最近文章
│   ├── list.html                     # 分区 / 分类 / 标签列表 + 子分区入口 + 分页
│   ├── single.html                   # 文章页：面包屑 + 正文 + 右侧目录 + 阅读进度
│   ├── robots.txt                    # 生成 /robots.txt
│   ├── rss.xml                       # RSS：全文 content:encoded + 图片/链接绝对化
│   ├── _default/single.md            # 导出 Markdown 用的输出模板
│   ├── _markup/
│   │   ├── render-image.html         # 图片 → WebP + 响应式 + 宽高 + 懒加载
│   │   └── render-codeblock-mermaid.html
│   └── _partials/
│       ├── header.html               # 顶栏：品牌 + 菜单 + 搜索 / 管理 / 主题切换
│       ├── section-trail.html        # 卡片上的层级文字（学习 / 数学）
│       ├── social-image.html         # 每页分享卡用哪张图（cover → 正文首图 → 默认卡）
│       ├── templates/twitter_cards.html  # 推特大图卡（覆盖主题版，恒 summary_large_image）
│       ├── rss-body.html             # RSS 正文改造：去 picture/srcset、链接绝对化
│       ├── extend_head.html          # 按需注入 KaTeX / Mermaid + og:image 系列
│       ├── extend_post_content.html  # 文章底部导出按钮
│       ├── comments.html             # Giscus 评论区（懒加载 + 跟随主题）
│       ├── analytics.html            # 访问统计（留空不注入）
│       └── math.html                 # KaTeX 配置
├── static/                           # 原样发布，不参与图片处理
│   ├── favicon.ico                   # 16/32/48 打包在一个 ICO
│   ├── favicon-16x16.png
│   ├── favicon-32x32.png
│   ├── apple-touch-icon.png
│   └── images/brand/
│       ├── logo-512.png
│       └── og-1200x630.jpg           # 分享卡片（微信 / 推特出大图用）
├── themes/PaperMod/                  # 主题（Git Submodule，不要手改）
├── .pages.yml                        # Pages CMS 的配置（网页后台读它）
├── hugo.yaml                         # 站点配置
└── README.md
```

## 放文件的三条规矩

1. **图片进 `assets/images/`**：会经过 WebP 转换、生成两档宽度、写死宽高。只有 favicon 这类必须原样访问的才放 `static/`。
2. **文章进 `content/<分区>/`**：分区和子分区靠目录表达，`categories` 只写顶层分区名。
3. **定制进根目录同名文件**：`layouts/`、`assets/css/`、`i18n/` 里的同名文件会自动覆盖主题，永远不要改 `themes/PaperMod/` 里的东西。
