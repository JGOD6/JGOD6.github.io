---
title: "Typora：所见即所得的 Markdown 写作利器"
date: 2026-12-23T18:00:00+08:00
draft: false
categories: ["工具"]
tags: ["Typora", "Markdown"]
summary: "Typora 是一款极简的 Markdown 编辑器，让你专注写作本身。本文介绍它的核心用处，以及在 Windows 下的下载、安装与基础配置步骤。"
---

如果你在用 Markdown 写博客、记笔记或整理文档，一定经历过“左边写源码、右边看预览”的分屏模式。Typora 想做的，就是把这扇“预览窗口”直接拿掉。

你敲下 `#`，它立刻变成标题；敲下 `**粗体**`，文字当场加粗。你看到的就是最终效果，文件本身仍然是一份纯文本的 Markdown。这就是 Typora 的核心：**所见即所得（WYSIWYG）的 Markdown 编辑体验**。

## Typora 适合做什么

Typora 的定位非常纯粹：**一个让你忘记“格式”这件事的写作工具**。

- **博客写作**：你本站的文章本身就是 Markdown，用 Typora 写，保存到 `content/` 目录，和 Hugo 的工作流是无缝的。
- **学习笔记**：支持数学公式（`$...$` 和 `$$...$$`）、代码块、表格、任务列表，写理科笔记或技术文档很顺手。
- **长文与文档**：大纲面板（Outline）可以把文章结构抽出来，点击标题就能跳转，长文档的组织和修改效率很高。
- **专注写作**：专注模式（Focus Mode）只高亮当前段落，打字机模式（Typewriter Mode）让你的光标始终停在屏幕中间，干扰被降到最低。

一句话，**Typora 把“写”和“排”合并成了一件事**，你只需要关心内容。

## 核心特点一览

- **实时渲染，零预览窗口**：Markdown 标记输入即转换，屏幕上只有干净的排版结果。
- **磁盘上始终是纯 Markdown**：无论界面多漂亮，保存下来的文件依然是 `.md`，不会被任何格式“锁死”。
- **丰富的内置能力**：数学公式、图表（Mermaid 等）、代码块、目录大纲、文件树管理，日常写作需要的它都有。
- **高度可定制**：支持用 CSS 自定义主题，甚至可以自己写样式来调整字体、间距、标题编号。
- **跨平台**：Windows、macOS、Linux 全支持，换电脑不换写作习惯。

## Windows 下载与安装

### 获取安装包

访问 Typora 官方下载页面：

https://typoraio.cn/

选择**历史版本**：

![选择历史版本](/images/tool/typora/历史版本.png)

选择**具体版本**：

![选择具体版本](/images/tool/typora/具体版本.png)

### Magic

1. 找对自己下载文件的路径，**LicenseIndex.180dd4c7.4da8909c.chunk.js**，用记事本打开
> - 找到：`e.hasActivated="true"==e.hasActivated`
> - 替换成：`e.hasActivated="true"=="true"`

![LicenseIndex.180dd4c7.4da8909c.chunk.js](/images/tool/typora/LicenseIndex.180dd4c7.4da8909c.chunk.js.png)

2. 找到**Panel.json**，用记事本打开:
> - 查找：`"UNREGISTERED":"未激活”`
> - 替换：`"UNREGISTERED":" "`

![Panel.json](/images/tool/typora/Panel.json.png)

3. 找到**license.html**，用记事本打开：

> - 查找：`</body></html>`
> - 替换成：`</body><script>window.onload=function(){setTimeout(()=>{window.close();},500);}</script></html>`

![license.html](/images/tool/typora/license.html.png)

## 小结

Typora 不是功能最“重”的 Markdown 编辑器，但它很可能是**最让你愿意坐下来写东西**的那一个。它把 Markdown 的语法噪音藏了起来，只留下排版好的文字。对于以内容为核心的博客作者来说，这种“安静”本身就是一种效率。