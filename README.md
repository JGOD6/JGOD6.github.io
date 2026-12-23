# 我的博客

基于 [Hugo](https://gohugo.io/) + [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 搭建的个人博客，通过 GitHub Actions 自动构建并部署到 GitHub Pages。

> 在线访问：https://JGOD6.github.io/

## 技术栈

| 组件 | 用途 |
| :--- | :--- |
| [Hugo](https://gohugo.io/) | 静态站点生成器 |
| [PaperMod](https://github.com/adityatelange/hugo-PaperMod) | 主题（以 Git Submodule 引入） |
| Markdown | 文章写作格式 |
| Git + GitHub | 版本控制与代码托管 |
| GitHub Actions | 自动构建与部署 |
| GitHub Pages | 静态托管 |

## 目录结构

```
myblog/
├── .github/workflows/deploy.yml   # GitHub Actions 部署工作流
├── archetypes/                    # 新文章模板
├── content/
│   └── posts/                     # 文章目录（Markdown）
├── themes/PaperMod/               # 主题（Git Submodule）
├── .gitignore
├── .gitattributes
├── hugo.yaml                      # 站点配置
└── README.md
```

## 环境要求

- [Hugo](https://gohugo.io/installation/) v0.173.0 或更高版本
- [Git](https://git-scm.com/)
- [VS Code](https://code.visualstudio.com/)（推荐，配合 Markdown 插件）

验证环境：

```powershell
hugo version
git --version
```

## 本地开发

克隆仓库（含主题子模块）：

```powershell
git clone --recurse-submodules https://github.com/JGOD6/JGOD6.github.io.git
cd JGOD6.github.io
```

启动本地预览服务器：

```powershell
hugo server
```

浏览器打开 http://localhost:1313/ ，支持热重载，保存文件页面自动刷新。

如果克隆时忘记加 `--recurse-submodules`，补拉主题：

```powershell
git submodule update --init --recursive
```

## 写文章

新建文章：

```powershell
hugo new content posts/文章名.md
```

文章会生成在 `content/posts/` 下，front matter 中 `draft` 默认为 `true`。**发布前需改为 `draft: false`**，否则构建时会被跳过。

示例 front matter：

```yaml
---
title: "文章标题"
date: 2026-12-23T10:00:00+08:00
draft: false
tags: ["随笔"]
categories: ["生活"]
summary: "一句话摘要。"
---
```

正文用标准 Markdown 写作即可。

## 部署

推送到 `main` 分支即自动部署：

```powershell
git add .
git commit -m "更新文章"
git push
```

GitHub Actions 会自动执行 `hugo --gc --minify` 构建，并把 `public/` 发布到 GitHub Pages，约 1–2 分钟上线。

在仓库的 **Actions** 标签页可以查看构建状态。构建失败时点击对应运行记录查看日志。

## 配置说明

站点配置位于 `hugo.yaml`，常用项：

```yaml
baseURL: "https://JGOD6.github.io/"   # 站点地址，发布前务必改对
title: "湫境剑"                           # 站点标题
theme: "PaperMod"
locale: "zh-CN"                            # 语言（注意：新版 Hugo 用 locale，不是 languageCode）
```

> **注意**：Hugo v0.158.0 起移除了 `languageCode` 配置键，改用 `locale`。本项目已适配。

## 注意事项

- `public/` 和 `resources/` 是构建产物，已在 `.gitignore` 中排除，**不要手动提交**。
- 主题通过 Git Submodule 管理，升级主题：

  ```powershell
  git submodule update --remote themes/PaperMod
  ```

- 文章始终以 Markdown 形式保存在 `content/posts/`，不依赖任何第三方平台，可随时迁移。

## License

本仓库内容采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可协议（按需修改或删除本节）。