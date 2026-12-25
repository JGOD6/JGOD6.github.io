# 写文章

> 返回 [README](../README.md)｜相关：[本地后台](local-admin.md)、[网页后台](pages-cms.md)

## 新建

两条路，选一条：

```powershell
# 1）Hugo 自带，只生成 title / date / draft 三个字段
hugo new content 学习/数学/数学二-第二章-一元函数微分学.md

# 2）仓库脚本，顺手写好 categories / tags / summary
node scripts/new-post.mjs 学习/数学 "泰勒公式：常用展开与求极限的用法" --tags 数学二,极限
```

`new-post.mjs` 的参数：

| 参数 | 作用 |
| :--- | :--- |
| `--tags a,b` | 标签，逗号分隔 |
| `--summary 文本` | 摘要（列表页、搜索结果、分享卡片都用它） |
| `--slug 名字` | 手动指定文件名 / URL 段 |
| `--publish` | 直接 `draft: false`，默认是草稿 |
| `--out 目录` | 输出到别处，默认 `content` |

文件名会由标题自动生成（空格转 `-`，全角标点去掉），已存在就报错不覆盖，分区名写错会列出可用分区。

**子分区**：第一个参数写 `分区/子分区` 即可，`categories` 只写顶层：

```powershell
node scripts/new-post.mjs 学习/数学 "数学二 第三章 不定积分"    # 已有子分区
node scripts/new-post.mjs 学习/英语 "考研英语二 阅读长难句拆解"  # 新子分区，会自动补 _index.md
```

文件名建议用拼音或英文 slug（`math2-ch2-derivative.md`）。中文文件名也能构建，只是 URL 会变成一长串 `%E6%95%B0%E5%AD%A6...`。

## front matter 字段

```yaml
---
title: '泰勒公式与常用展开'
date: '2026-12-25T10:00:00+08:00'
draft: true
categories: ['学习']
tags: ['数学二', '极限']
summary: '一句话摘要'
mermaid: false
---
```

| 字段 | 说明 |
| :--- | :--- |
| `title` | 标题，必填 |
| `date` | 发布时间，带时区；`draft: false` 时必填 |
| `draft` | `true` 不进构建，发布前必须改 `false` |
| `categories` | 分类，**只能写文章所在的顶层分区**（`["学习"]`），子分区靠目录 |
| `tags` | 标签，生成标签页并进入搜索索引 |
| `summary` | 摘要，不填则截正文开头；建议 60–80 字 |
| `mermaid` | 正文有 Mermaid 图时必须为 `true` |
| `math` | 强制加载 KaTeX（本地包）（通常不用写，自动判断） |
| `hideExport` | `true` 隐藏底部导出按钮 |
| `searchHidden` | `true` 不进搜索索引 |
| `comments` | `false` 关闭本文评论区 |
| `slug` | 手动指定 URL 段，不写就用文件名 |

搞不清就抄 `content/工具/git-常用命令速查.md` 的头部。

## 公式

渲染器是本地 KaTeX（`static/vendor/katex/`），四种写法都支持：

```markdown
行内：$a^2+b^2=c^2$ 或 \(a^2+b^2=c^2\)

独立成行：
$$
\int_a^b f(x)\,dx
$$
或
\[
\lim_{x\to0}\frac{\sin x}{x}=1
\]
```

- 行内代码和代码块里的 `$` 不会被当成公式。
- 只认上面四个分隔符，别用裸 HTML 包公式。
- **按页加载**：`layouts/_partials/extend_head.html` 先剥掉 `<pre>`/`<code>`，看正文里有没有 `$$`、`$…$`、`\[`、`\(`，有才注入 KaTeX 的样式和脚本；写 `math: true` 可强制加载，`params.math: true` 可让全站都加载。

几条踩过的坑，写的时候照着来：

| 症状 | 原因 | 正确写法 |
| :--- | :--- | :--- |
| 页面上整块显示 `\frac{a}{b}` 源码 | 反斜杠写了两遍（从某些工具导出会被转义一层） | `\frac{a}{b}` |
| 公式里出现 `x_0` 而不是下标 | 下划线被转义成 `\_` | `x_0` |
| 一整块公式不渲染，附近能看到 `\[` | 用了 `\\left\[` 这种双重转义 | `\left[`、`\right]` |
| 多行公式挤成一行 | 用了 `\\qquad`，KaTeX 会当成一个命令 | `\\[8pt]` 换行，或拆成多个 `$$` 块 |
| 公式显示成红色源码 | 语法错，`throwOnError: false` 会保留原文方便定位 | 按红色提示改 |
| 目录里的标题挤成两行 | 标题里带了公式，目录很窄 | 标题尽量用文字，比如「展开到 x→0」 |

## 流程图 / 时序图

front matter 写 `mermaid: true`，然后：

````markdown
```mermaid
graph TD
  A[开始] --> B{判断}
  B -->|是| C[执行]
```
````

图会跟随主题（亮色 `neutral`、暗色 `dark`），切主题后需刷新页面。

## 图片

图片放 `assets/images/<类目>/`，正文用绝对路径引用：

```markdown
![书桌一角](/images/blog/desk.jpg)
```

放 `assets/` 而不是 `static/`，是因为 `layouts/_markup/render-image.html` 会过一遍 Hugo 图片处理：

| 处理 | 效果 |
| :--- | :--- |
| 转 WebP（q80）+ 原格式兜底 | 现有 9 张图 560 KB → 238 KB，省约 58% |
| 生成 640w / 1280w 两档 | 手机不会下 1280 的大图 |
| 写死 `width` / `height` | 图片没加载完也不会把正文顶来顶去 |
| `loading="lazy"` + `decoding="async"` | 首屏之外懒加载 |

输出是 `<picture>` + `<source srcset>`，浏览器自己挑档。解析不到资源的图（外链、`.svg`、`.gif`、路径写错）退回普通 `<img>`，不阻断构建；`check-content.mjs` 会同时查 `assets/` 和 `static/`，路径写错照样报错。

别往仓库里塞 4000px 的原图，构建会明显变慢。

## 搜索

- 索引来自 `outputs.home` 里的 `JSON`，构建成 `public/index.json`，字段是 `title / permalink / summary / tags / content`。
- 匹配逻辑在 `assets/js/fastsearch.js`（项目覆盖主题版，只额外加了一行摘要显示）：标题权重最高，摘要和正文命中次之，标题/标签还带错字容错。
- 可调项都在 `params.search`：`limit`（最多 20 条）、`fuzzy`（是否容错）、`contentLength`（正文索引长度）。
- 不想被搜到写 `searchHidden: true`；搜索页和时间线页在模板里已排除。
- `contentLength: 1000` 意味着超过 1000 字的长文，后半段搜不到；想搜全就设成 `0`，代价是索引变大（现在 7 篇文章 15 KB，全文时 25.7 KB）。

## 导出

每篇文章底部有「导出这篇文章：Markdown / PDF」。- **Markdown**：构建时每篇额外生成 `index.md`（带完整 front matter），点了直接下载，文件名是文章标题；导出的文件可以原样丢回 `content/` 当源文件。
- **PDF**：走浏览器打印（`window.print()`），`export.css` 的 `@media print` 会隐藏导航、页脚、目录和按钮本身，并把代码块、表格、图片、公式设为不跨页截断；输出矢量文字，清晰可搜索。

为什么不做「一键下载 PDF」：静态站没有后端，要同时保住公式和中文清晰度，最稳的是打印；截图方案会把公式糊成位图，预生成 PDF 则要在 CI 里装无头 Chrome 和中文字体。

实现位置：`layouts/_partials/extend_post_content.html`、`hugo.yaml` 的 `mediaTypes`/`outputFormats`/`outputs`、`layouts/_default/single.md`、`assets/css/extended/export.css`。

## 接着读（相关文章）

文章底部会自动列出 3 篇相关文章，规则写在 `layouts/single.html` 里，不用你手工维护：共享一个 `tags` 记 3 分，同 `categories` 记 1 分，按分数取前三；一篇都沾不上就整块不出现。

所以**想让文章被互相推荐，就把 tags 写准**：同一条备考线用同样的标签（`数学二`、`极限`），比什么标签都不写效果好得多。没有 tags 的文章只能靠同分区凑，选择会很少。

## 预览与体检

```powershell
hugo server -D                                   # 带草稿预览，http://localhost:1313/
hugo --gc --minify --cleanDestinationDir         # 生产构建
node scripts/check-content.mjs --assets assets --public public   # 内容体检
```

体检项：

| 检查项 | 级别 | 说明 |
| :--- | :--- | :--- |
| `title` 缺失 | 错误 | 分区页、功能页除外 |
| `date` 缺失 / 格式 Hugo 不认 | 错误 | 要 `2026-12-25` 或带秒的 RFC3339 |
| `draft` 不是布尔 | 错误 | 写成 `"true"` 字符串会失败 |
| 代码围栏未闭合 | 错误 | 会指出从第几行开始没关 |
| 图片文件不存在 | 错误 | 同时查 `assets/` 和 `static/` |
| 两个文件输出到同一个 URL | 错误 | `slug` 或文件名归一化后撞车，后构建的会覆盖前一个 |
| 内部链接是死链 | 错误 | 需加 `--public public`，对构建产物校验 |
| `categories` 不对应任何分区 | 警告 | 只提示，不阻塞 |
| `categories` 与文件所在目录不一致 | 警告 | 例如文件在 `content/工具/` 却写 `["学习"]`，徽章会和 URL 打架 |
| `tags` 归一化后重复 | 警告 | `Hugo` 和 `hugo` 会合并成同一个标签页 |
| 正文出现 H1 | 警告 | 主题已渲染标题，正文从 `##` 开始 |
| 图片 / 链接用相对路径 | 警告 | 建议改成 `/images/...` 这种绝对路径 |
| `summary` 过长 | 警告 | 超过 110 字列表页会截断 |
| 图片缺 alt | 提示 | 读屏软件会念成「图片」 |

不加 `--public` 会跳过死链检查；加 `--strict` 则警告也算失败，适合发版前跑。`--assets` 后面必须跟目录名，别漏。
