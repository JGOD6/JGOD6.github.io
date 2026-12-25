---
title: "用 Hugo 写博客：从新建到上线"
date: 2026-12-24T23:20:00+08:00
draft: false
categories: ["工具"]
tags: ["Hugo", "写作流程", "Markdown"]
summary: "在这个站上写一篇文章的完整动作：建文件、写正文、本地预览、推送上线，以及中途会踩的坑。"
---

这个站点没有后台，写作就是「在本机建一个 Markdown 文件，写完推上去」。流程短，但第一次做容易漏步骤。

![书桌一角](/images/blog/desk.jpg)

## 一、新建文件

```powershell
cd D:\Class\Blog\myblog
hugo new content 学习/数学/数学二-第二章-一元函数微分学.md
```

文件会落在 `content/学习/数学/` 下，模板只给三个字段：

```yaml
---
date: '2026-12-25T10:00:00+08:00'
draft: true
title: '数学二 第二章 一元函数微分学'
---
```

`draft: true` 是默认值，**发布前要改成 `false`**，否则构建时整篇被跳过。

## 二、补 front matter

我习惯补齐这几项，列表页和搜索引擎都会用到：

```yaml
---
title: "数学二 第二章 一元函数微分学"
date: 2026-12-25T10:00:00+08:00
draft: false
categories: ["学习"]
tags: ["数学二", "导数", "微分"]
summary: "一句话说清这篇在讲什么。"
---
```

- `categories` 决定它归到 学习 / 工具 / 归档 哪个分区
- `tags` 用来做细分，比如「极限」「Git」「Typora」
- `summary` 会显示在首页和列表页，不写就截取正文开头

## 三、正文怎么写

普通 Markdown 就行，另外有三件事和普通编辑器不一样：

**公式**用 LaTeX，行内 `$...$`，独立成行用 `$$...$$` 或 `\[...\]`：

```markdown
行内：$f'(x)=\lim_{\Delta x\to0}\dfrac{f(x+\Delta x)-f(x)}{\Delta x}$
```

**流程图**用 Mermaid 代码块，**并且 front matter 里必须写 `mermaid: true`**：

````markdown
```mermaid
graph LR
  A[写] --> B[预览] --> C[推送]
```
````

**图片**放到 `assets/images/` 下，文章里还是用 `/images/...` 引用，不要用相对路径：

```markdown
![书桌一角](/images/blog/desk.jpg)
```

放 `assets/` 的好处是构建时会自动转 WebP、生成 640w/1280w 两档、补上宽高和懒加载，不用自己压图、也不用担心手机下大图（详见 README「性能」一节）。

## 四、本地预览

```powershell
hugo server -D
```

`-D` 表示连草稿也渲染，浏览器打开 http://localhost:1313/ ，保存文件自动刷新。VS Code 里 `Ctrl+Shift+B` 也是这个命令。

预览时如果看到早就不存在的旧页面，那是 `public/` 里的残留——`hugo` 不会清理目标目录。用外层目录的 `myblog_cleanpublic.bat` 重建一次就好。

## 五、发布

```powershell
git add .
git commit -m "新增：第二章 导数与微分"
git push
```

GitHub Actions 收到推送，跑 `hugo --gc --minify`，把 `public/` 发到 Pages，一两分钟后线上生效。要么直接跑外层目录的 `myblog_update.bat`，它把这三步串好了。

## 六、发布后确认

1. 打开线上地址，看文章在不在、公式和流程图出来没有
2. 点一下文末的「导出 Markdown」，确认能下载到原文
3. 去「搜索」页搜一下标题里的关键词，能搜到说明索引已更新
4. 「时间线」页能看到这篇

## 七、几个反复踩的坑

| 现象 | 原因 | 处理 |
| :--- | :--- | :--- |
| 推上去但线上没有 | `draft` 还是 `true` | 改 `false` 再推 |
| 页面空白一片 | front matter 少了 `title` 或格式写坏 | 本地 `hugo` 会报错，先本地构建 |
| 流程图显示成一堆文字 | 忘了 `mermaid: true` | 补上 |
| 图片 404 | 放在 `static/images/` 以外的位置，或用了相对路径 | 放 `assets/images/`，用 `/images/...` 引用 |
| URL 是一长串 `%E6%95%B0` | 文件名是中文 | 换成拼音或英文 slug |

## 小结

建文件 → 补 front matter → 写 → `hugo server -D` 看效果 → 改成 `draft: false` → push。整套动作熟练后五分钟能发一篇。
