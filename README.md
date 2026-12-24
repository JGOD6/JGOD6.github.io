# 湫境剑

基于 [Hugo](https://gohugo.io/) + [PaperMod](https://github.com/adityatelange/hugo-PaperMod) 的个人博客，Markdown 写作，推送到 `main` 后由 GitHub Actions 自动构建并发布到 GitHub Pages。

> 在线地址：https://JGOD6.github.io/

## 技术栈

| 组件 | 用途 |
| :--- | :--- |
| Hugo v0.173.0 | 静态站点生成器 |
| PaperMod | 主题（Git Submodule 引入） |
| Markdown | 文章格式，公式用 LaTeX，图表用 Mermaid |
| GitHub Actions | 推送即自动构建部署 |
| GitHub Pages | 静态托管 |

## 目录结构

```
myblog/
├── .github/workflows/deploy.yml      # 构建 + 部署工作流
├── .vscode/tasks.json                # VS Code 任务：一键 hugo server
├── archetypes/default.md             # 新文章模板
├── assets/css/extended/export.css    # 自定义样式（导出按钮 + 打印排版）
├── content/
│   ├── 学习/
│   │   ├── _index.md                 # 分区页：学习
│   │   └── 数学/
│   │       ├── _index.md             # 分区页：数学
│   │       └── 数学二 第一章 ....md   # 文章
│   ├── 工具/
│   │   ├── _index.md
│   │   └── typora-guide.md
│   └── 归档/
│       ├── _index.md
│       └── WhyWrite.md
├── layouts/
│   ├── _default/single.md            # 导出 Markdown 用的输出模板
│   ├── _markup/render-codeblock-mermaid.html
│   └── _partials/
│       ├── extend_head.html          # 注入 MathJax / Mermaid 脚本
│       ├── extend_post_content.html  # 文章底部导出按钮
│       └── math.html                 # MathJax 配置
├── static/images/                    # 图片，按类目分目录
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
| `tags` | 标签（可选），填了才会生成标签页 |
| `summary` | 摘要，显示在列表页；不填则截取正文开头 |
| `mermaid` | `true` 时才加载 Mermaid 脚本，正文里画流程图必填 |
| `hideExport` | `true` 时隐藏该篇底部的导出按钮 |

文章必须放在 `content/<分区>/` 下，分区页（`_index.md`）已经建好，不要重复创建。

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

反引号里的内容（行内代码、代码块）不会被当成公式，可以放心写 `$`。

### 流程图 / 时序图

用 Mermaid 代码块，并且在 front matter 里写 `mermaid: true`，否则脚本不加载、页面上只会显示纯文本：

````markdown
```mermaid
graph TD
  A[开始] --> B{判断}
  B -->|是| C[执行]
```
````

### 图片

图片放 `static/images/<类目>/`，文章里用绝对路径引用（Hugo 会把 `static/` 映射到站点根）：

```markdown
![说明文字](/images/study/math/等价无穷小数轴1.png)
```

## 导出功能

每篇文章底部有一行按钮：「导出这篇文章：Markdown / PDF」。

- **Markdown**：构建时每篇文章会额外生成一份 `index.md`（带完整 front matter），点按钮直接下载，文件名是文章标题。导出的文件可以原样丢回 `content/` 当源文件用，方便备份和迁移。
- **PDF**：调用浏览器打印（`window.print()`），在打印对话框里选「另存为 PDF」。`export.css` 里的 `@media print` 会隐藏导航、页脚、目录、分享按钮和导出按钮本身，并把代码块、表格、图片、公式设为不跨页截断，输出的是矢量文字，清晰且可搜索。

> 为什么不是「点一下就下载 PDF」：静态站点没有后端，浏览器里要同时保住公式和中文清晰度，最稳的就是走打印；用 `html2canvas` 之类的截图方案会把公式糊成位图。真要一键下载，得在 Actions 里用无头 Chrome 预先生成 PDF（需装中文字体，构建时间会明显变长）。

实现位置：按钮在 `layouts/_partials/extend_post_content.html`，Markdown 输出格式在 `hugo.yaml` 的 `mediaTypes` / `outputFormats` / `outputs`，模板是 `layouts/_default/single.md`，样式在 `assets/css/extended/export.css`。

## 部署

推送到 `main` 即自动部署：

```powershell
git add .
git commit -m "更新文章"
git push
```

GitHub Actions（`.github/workflows/deploy.yml`）会在 ubuntu 上装 Hugo 0.173.0、执行 `hugo --gc --minify`，把 `public/` 发布到 Pages，约 1–2 分钟上线。也可以在仓库 **Actions** 页面手动触发（`workflow_dispatch`）。

构建失败时点开对应运行记录看日志，本地先跑一遍 `hugo --gc --minify` 通常就能复现问题。

## 配置说明

`hugo.yaml` 关键项：

| 配置 | 说明 |
| :--- | :--- |
| `baseURL` | 站点地址，改域名时必须同步改 |
| `title` | 站点标题「湫境剑」 |
| `theme` | `PaperMod` |
| `menu.main` | 顶部导航，当前为 首页 / 学习 / 工具 / 归档 |
| `params.mainSections` | 首页列出的分区：学习、工具、归档 |
| `params.math` | 全局注入 MathJax，关掉则全站公式失效 |
| `markup.goldmark.renderer.unsafe` | 允许输出原始 HTML，MathJax 脚本需要 |
| `markup.goldmark.extensions.passthrough` | 公式分隔符白名单，必须与 `math.html` 里的 MathJax 配置保持一致 |
| `outputs.page` | `[HTML, markdown]`，导出功能依赖它 |

### 已知问题：站点语言标记是 `en`

顶层的 `locale: "zh-CN"` 会被挂到默认语言 `en` 下面，**不改变 `<html lang>`**；站点语言由 `defaultContentLanguage` 决定，当前没设置，所以构建出来是 `<html lang="en">`，会影响阅读器的中文断行和朗读。

修法（键名必须全小写，写 `zh-CN` 会让 Hugo 直接报错退出）：

```yaml
defaultContentLanguage: zh-cn
languages:
  zh-cn:
    languageName: 中文
    weight: 1
    title: 湫境剑
```

## 注意事项

- `public/`、`resources/`、`.hugo_build.lock` 是构建产物，已在 `.gitignore` 中排除，**不要手动提交**。
- `hugo` 构建不会清理目标目录里已经不存在的页面，`public/` 可能残留旧结构的幽灵页面（本地预览时能看到）。需要干净重建就整个删掉 `public/` 再构建，或用仓库外层目录的 `myblog_cleanpublic.bat`。
- 主题是 Git Submodule，**不要直接改 `themes/PaperMod/` 里的文件**，所有定制走项目根目录的 `layouts/` 和 `assets/`（同名文件自动覆盖主题）。升级主题：

  ```powershell
  git submodule update --remote themes/PaperMod
  ```

- 文章始终是 `content/` 下的纯 Markdown，不依赖任何第三方平台，可随时迁移。

## 仓库外层的两个辅助脚本

放在 `D:\Class\Blog\`（仓库外，不会提交）：

| 脚本 | 作用 |
| :--- | :--- |
| `myblog_update.bat` | `git add` → `commit`（可传提交信息）→ `push`，一条龙发布 |
| `myblog_cleanpublic.bat` | 删掉 `public/` 后用当前内容重建，清掉旧结构残留；也接受路径参数，可把站点文件夹拖上去 |

两个脚本的编码不一样，改的时候别混：`myblog_update.bat` 是 UTF-8 + `chcp 65001`，`myblog_cleanpublic.bat` 是 GBK + `chcp 936`（换成 UTF-8 保存后中文会乱码）。另外两点容易踩：文件必须是 **CRLF 换行**（LF 会让多行 `if (...)` 块解析错乱），`if (...)` 块里也不要写半角括号，会提前闭合代码块。

## License

本仓库内容采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可协议。
