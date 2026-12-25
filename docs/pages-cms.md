# 网页后台（Pages CMS）

> 返回 [README](../README.md)｜相关：[本地后台](local-admin.md)

本地后台只能在这台电脑上跑。要在手机、平板或别的电脑上写，用 Pages CMS 的免费托管版——它不是另一套存储，只是「读仓库 + 提交 commit」的网页表单，配置就是仓库根目录的 `.pages.yml`。

## 使用步骤

1. 打开 <https://app.pagescms.org/>，用 GitHub 登录；
2. 选仓库 `JGOD6/JGOD6.github.io`，首次会让你装它的 GitHub App（只授权这一个仓库就够）；
3. 左侧出现「文章 / 分区页 / 功能页」三组，说明 `.pages.yml` 生效了。

**记一个入口地址的坑**：Pages CMS 2026-12 升到 3.0（React 重写）后，路由改成了 `/github/<owner>/<repo>/<branch>`。旧教程里的 `app.pagescms.org/JGOD6/JGOD6.github.io/main` 会直接落进它自己的 404「找不到页面」。本站 `hugo.yaml` 里填的是新格式：

```yaml
params:
  admin:
    remote: "https://app.pagescms.org/github/JGOD6/JGOD6.github.io/main"
```

万一以后又改版、这个深链接再次 404，退回 <https://app.pagescms.org/> 首页登录，从「最近项目 / 搜索仓库」点进去也一样。`.pages.yml` 本身不用跟着改：3.0 明确兼容 2.x 的写法（`media` 仍是单对象 `input`/`output`，`type: group` 照旧）。

| 它在做什么 | 落到仓库 |
| :--- | :--- |
| 每个分区一个 collection：学习 · 数学 / 工具 / 归档 | `content/<分区>/*.md`，`_index.md` 通过 `exclude` 排除 |
| 新建文章 | 文件名 `{标题}.md`，文件名框可手动改 |
| 图片上传 | 存 `assets/images/`（构建时转 WebP），正文写入 `/images/<文件名>` |
| 草稿 | `draft: true`，不进构建 |
| 保存 = 发布 | 每次保存是一次 commit，直接触发 Actions 部署 |

## 三个限制

- **没有渲染预览**（免费版就是没有）。要看整体效果，回本地后台，或等 Actions 跑完看线上。
- 保存只重写表单里列出的键，`layout` / `url` / `outputs` 这些靠 `settings.content.merge: true` 原样保留；搜索页和时间线页干脆不给 `fields`，以源码方式打开。
- 不想用了：删掉 `.pages.yml`（再到 GitHub → Settings → Applications 撤销授权），站点构建完全不受影响。

## 分工建议

重活（写长文、调排版、看公式和图、构建体检）留在本地后台；轻活（改错字、补标签、发张图、把草稿转正）用 Pages CMS，手机上就能干。

## 加一个子分区

不用开终端：本地后台「＋分区」→ 上级选 `学习` → 填名字（比如 `英语`）→ 建。它会做三件事：

1. 建 `content/学习/英语/` 和 `_index.md`（标题＝名字，简介＝你填的那行）；
2. 立刻出现在「＋新建」的分区下拉里（缩进成 `　› 英语`）；
3. 勾着「同时写进 .pages.yml」时，顺手在 `posts` 组插一段 collection、在 `sections` 组插一段 `file`，网页后台刷新就能写这个子分区。

第 3 步是纯文本插入，只在 `.pages.yml` 结构可识别时执行（靠 `- name: sections` / `- name: utility` 两个锚点）；结构对不上就不硬改，只在提示里说明原因。这时照下面的模板手改：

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

同时在 `sections` 组里加一段（后台自动写时会一起加，`name` 用 `section-` 前缀）：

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

改完提交推送，刷新 Pages CMS 就能看到新分组。本地后台不用改配置——它每次直接扫 `content/`，`_index.md` 一存在就会出现 `　› 英语`。

## 日期格式这个坑（必看）

Pages CMS 保存的日期是 `2026-12-25T20:38+08:00`——带时区、**但没有秒**。Hugo 默认只认带秒的 RFC3339，遇到这种日期会报 `the "date" front matter field is not a parsable date` 并中止构建。

曾经的做法是在 `hugo.yaml` 里加 `frontmatter.date` 白名单把无秒写法收进来，**这条路是错的**：实测四种写法（列表形式、只留一条、写成字符串、整段保留）都会让 Hugo 日期解析静默失败，全站文章日期变成 `0001-01-01`，`hugo list all` 一眼可见，页面上却不报错。现在的做法是：

1. `hugo.yaml` 里**没有** `frontmatter:` 配置块，日期完全交给 Hugo 默认解析；
2. `.pages.yml` 里三处 `date` 字段都设了 `time: false`——Pages CMS 只把日期存到「天」（`2026-12-25`），这个格式 Hugo 永远认；
3. `scripts/check-content.mjs` 按 Hugo 的格式校验，无秒的 ISO 时间判错，作为护栏拦住手写 front matter 的失误。

要精确到时间的文章，直接在文件里手写 `date: 2026-12-25T20:38:00+08:00`。
