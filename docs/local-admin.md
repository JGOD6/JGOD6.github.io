# 本地写作后台

> 返回 [README](../README.md)｜相关：[网页后台 Pages CMS](pages-cms.md)

只在这台电脑上跑的写作面板：左边文章列表、中间表单 + Markdown 编辑、右边实时预览。零依赖（只用 Node 内置模块），发布走本机 git 凭据。

## 三个入口

| 打开方式 | 说明 |
| :--- | :--- |
| 双击 `..\myblog_admin.bat` | 最省事：已在跑就直接开页面，没跑就静默起一个（不弹黑窗） |
| 双击 `..\myblog_admin_autostart.bat` | 菜单式：开/关开机自启、立即启动、停止、打开页面 |
| 博客顶栏「管理 → 本地后台」 | 面板里有状态灯：绿＝在跑，红＝没跑 |

推荐设一次开机自启（`myblog_admin_autostart.bat` 选 1）：它往 `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\myblog-admin.lnk` 放一个指向 `admin/daemon.vbs` 的快捷方式（窗口样式 7＝最小化），登录后隐藏窗口拉起 `node admin/server.mjs`。不想要了就选 2，或直接删那个 lnk。

## 界面

```
┌─────────────┬──────────────────────────┬────────────────────┐
│ 文章 / 分区页 │ 标题 时间 分类 标签 摘要   │  iframe 预览        │
│ 功能页 分组   │ Markdown 工具栏 + 正文    │  hugo server :1414 │
│ 搜索 / 新建   │ 构建+体检  保存  移入回收站 │  改完自动刷新        │
└─────────────┴──────────────────────────┴────────────────────┘
```

| 能做什么 | 怎么用 | 落到哪里 |
| :--- | :--- | :--- |
| 新建文章 | 「+ 新建」选分区填标题；下拉里子分区缩进成 `　› 数学` | `content/<分区>/<标题>.md`，默认 `draft: true` |
| 新建分区 / 子分区 | 搜索框右边「＋分区」：上级留空＝顶层，选某分区＝建它的子分区 | 建目录 + `_index.md`（顶层自动排到已有分区之后）；勾着「同时写进 .pages.yml」会顺手插 Pages CMS 配置 |
| 改 front matter | 表单改标题/时间/分类/标签/摘要/草稿/Mermaid/隐藏导出 | 改写文件头部，未知字段原样保留 |
| 写正文 | 工具栏插入标题、加粗、链接、图片、代码块、公式、表格 | 文件正文 |
| 贴图 | 「图片」按钮选本地文件 | 存 `assets/images/uploads/YYYY-MM/`，正文插入 `![](/images/uploads/...)` |
| 保存 | `Ctrl/Cmd + S` | 写盘，预览自动刷新 |
| 构建 + 体检 | 「构建 + 体检」或 `Ctrl/Cmd + Enter` | `hugo --gc --minify` + `node scripts/check-content.mjs --public public`，结果打在下方控制台 |
| 发布 | 「发布」 | `git add -A` → 提交（弹框填信息）→ `git push origin HEAD` |
| 删除 | 「移入回收站」 | 移到 `.trash/<时间戳>/...`，不是真删 |
| 分区页 / 功能页 | 列表里单独分组 | 自动切「整篇源码」模式，避免表单改坏 `layout` / `url` |
| 挑文章 | 左栏「全部 / 已发布 / 草稿」+ 分区下拉；搜索框同时搜标题、路径、标签 | 只影响列表显示 |
| 批量改 | 每项 hover 出勾选框，选中后底部出现批量条：发布 / 转草稿 / ＋标签 / 删标签 / 移入回收站 | 逐篇改写 front matter；单篇失败不影响其它篇 |

## 工作台（Ctrl/Cmd + K）

顶栏「工作台」按钮，五个页签，都是只读或明确点确认才动文件：

| 页签 | 里面有什么 |
| :--- | :--- |
| 概览 | 已发布 / 草稿 / 总字数 / 标签数 / 图片数与体积 / `public` 体积 / 待提交文件数；最近编辑 8 条；待办四组（草稿没发、缺摘要、没标签、缺日期），点条目直接跳去改 |
| 图片库 | `assets/images` + `static/images` 合并去重（同 URL 优先 `assets` 版本），搜索、上传、插入正文、复制 URL、删除（进回收站）。缩略图走后端读盘，不依赖 Hugo 有没有处理过 |
| 分区 | 每个分区的目录名 / 标题 / `weight` 一行改完点保存；「改目录」重命名目录，「删除」只允许空分区 |
| 标签 | 全局标签与使用篇数；改名就是全局替换，改成已有名字等于合并，清空等于从所有文章删掉；「看文章」把左栏按该标签过滤 |
| 回收站 | `.trash/` 里的文件（含被删的图片），显示原路径、体积、时间；「恢复」搬回原位置，原位置有同名文件会拒绝 |
| 待发布改动 | `git diff HEAD --numstat` 逐文件增删行，新文件标「新文件」；提交前先看一眼都动了什么 |

### 分区页签做了什么

| 操作 | 会改哪些文件 | 要注意 |
| :--- | :--- | :--- |
| 保存 | `_index.md` 的 `title` / `summary` / `weight` | `weight` 越小排越前；填 `0` 等于「跟随默认」，会把这一行删掉而不是写 `weight: 0` |
| 改目录 | 目录名 + `.pages.yml` 里的 `path` / `label` / `values` / 「新建××笔记」 | **文章网址跟着变**；改的是顶层分区时，所有后代文章的 `categories` 会一起改名，避免站内分类分裂成新旧两份 |
| 删除 | 整目录搬进 `.trash/`，并摘掉 `.pages.yml` 里对应两段配置 | 只允许空分区（除 `_index.md` 外没有文件、也没有子目录）；非空会直接拒绝并告诉你有几个文件 |

## 设计上的取舍

- **零依赖**：只用 `node:http` / `node:fs`，不装 express、不打包，`node admin/server.mjs` 直接跑。
- **只绑本机**：监听 `127.0.0.1` 并校验 `Host` 头，别的机器连不上；每次启动生成随机 token 注入页面，写操作都要带 `x-admin-token`。跨源网页读不到响应体（无 CORS 头），表单 POST 又缺 token，所以风险面只有本机浏览器。
- **不依赖 CMS**：不读 `.pages.yml`、不走 GitHub App，发布用本机 git 凭据；删掉 `.pages.yml` 后台照常工作。
- **不是真删除**：误点最多进 `.trash/`（已 gitignore），回收站页签还能搬回来。
- **front matter 回写沿用原写法**：字符串照原文决定加不加引号，`["a", "b"]` 与「一行一个 `- a`」的块数组各按各的样子写回，`date` 不会被加引号，`---` 与正文之间的空行也不替人补或删。所以「只改了个标签」的提交里不会混进无关行，原样保存一遍 diff 是 0。新字段（比如原本没有的 `weight`）才会按默认格式插入。
- **预览带草稿**：后台拉起的 `hugo server` 带 `--buildDrafts --buildFuture`，草稿立刻可见。
- **预览地址不由后台瞎拼**：`previewUrl` 优先取 `hugo list all` 里 Hugo 自己算出的 permalink（缓存 5 秒），只有没构建过的新文件才按 urlize 近似拼。文件名里的空格、顿号、冒号都会被 Hugo 改写（`数学二 第一章 函数、极限与连续` → `/学习/数学/数学二-第一章-函数极限与连续/`）——这就是「有的文章点开找不到」的根因。
- **层级看目录**：`categories` 只写顶层，子分区靠目录 + `_index.md`，不往 `categories` 里塞「数学」，避免 `/categories/` 出现重复层级。

## 命令行

```powershell
node admin/server.mjs                  # 只启动，不自动开浏览器
node admin/server.mjs --port 8788 --hugo-port 1415
$env:ADMIN_HUGO = "D:\tools\hugo.exe"; node admin/server.mjs   # 指定 hugo 路径
```

## 接口

都在 `/api/` 下，除 `GET` 外都要带 `x-admin-token`：

| 接口 | 方法 | 作用 |
| :--- | :--- | :--- |
| `/api/ping` | GET | 心跳，给顶栏状态灯用（无鉴权） |
| `/api/posts` | GET | 文章清单 + git 状态 + 预览端口 |
| `/api/overview` | GET | 概览统计、最近编辑、待办 |
| `/api/diff` | GET | 未提交改动的逐文件增删行 |
| `/api/media` | GET | 图片清单（`assets` 与 `static` 合并去重） |
| `/api/media/raw?path=` | GET | 直接读盘返回图片二进制，给缩略图用 |
| `/api/media/delete` | POST | 图片进 `.trash/` |
| `/api/batch` | POST | 批量：`draft` / `publish` / `addTag` / `removeTag` / `trash` |
| `/api/tags` | GET | 标签与使用篇数 |
| `/api/tags/rename` | POST | 全局改名/合并；`to` 为空即删除该标签 |
| `/api/sections` | GET | 分区清单：目录、标题、weight、文章数 |
| `/api/sections/update` | POST | 改分区标题 / 简介 / weight |
| `/api/sections/rename` | POST | 改目录名（连带 `.pages.yml` 与顶层 `categories`） |
| `/api/sections/delete` | POST | 删空分区（进回收站并摘掉 `.pages.yml` 配置） |
| `/api/trash` | GET | 列回收站（`POST` 同名接口是「移入回收站」） |
| `/api/trash/restore` | POST | 从回收站搬回原位置 |
| `/api/file?path=` | GET | 读单篇（front matter 条目 + 正文） |
| `/api/file` | POST | 有 `path` 改写、无 `path` 新建 |
| `/api/file/raw` | POST | 整篇源码保存（分区页 / 功能页用） |
| `/api/upload` | POST | dataURL 图片落盘到 `assets/images/uploads/` |
| `/api/trash` | POST | 移入 `.trash/` |
| `/api/move` | POST | 文章换分区 / 改文件名 |
| `/api/section` | POST | 新建分区 / 子分区：建目录、写 `_index.md`、按需追加 `.pages.yml` |
| `/api/build` | POST | 构建 + 体检 |
| `/api/publish` | POST | 提交并推送 |

> 「发布」会真的 `git push`，用的是本机 git 凭据；第一次点之前确认分支是 `main`。

## 后台自身的两个日志

| 文件 | 谁写 | 内容 |
| :--- | :--- | :--- |
| `admin/daemon.log` | `daemon.vbs` | 每次启动、跳过的重复启动、找不到 node 这类错误 |
| `admin/server.log` | node（`>>` 重定向） | 服务启动信息与运行期输出 |

两个都不入库。`daemon.log` 超过 1MB 会在下次启动时自动改成 `daemon.log.1` 重新来。不要把 `daemon.log` 的写入塞进 `server.log` —— node 用 `>>` 独占着那个句柄，第二个写入者会静默失败。

## 防重复启动

`daemon.vbs` 启动前先探一次 8787 端口：已经在监听就直接退出（`daemon.log` 里记一行 `port 8787 already listening, skip`）。这样开机自启和手动双击撞车时不会出现「第二个 node 报 EADDRINUSE 又静默死掉」的情况。

## 外层 bat 脚本

放在 `D:\Class\Blog\`（仓库外，不提交）：

| 脚本 | 作用 |
| :--- | :--- |
| `myblog_update.bat` | `git add` → `commit`（可传提交信息）→ `push` 一条龙 |
| `myblog_cleanpublic.bat` | 删掉 `public/` 后用当前内容重建，清旧结构残留；也接受路径参数 |
| `myblog_admin.bat` | 打开后台：在跑就直接开页面，没跑就静默起一个 |
| `myblog_admin_autostart.bat` | 后台启停面板：开/关自启、启动、停止、打开页面 |

`myblog_update.bat` 和两个 admin 脚本是 UTF-8 + `chcp 65001`，`myblog_cleanpublic.bat` 是 GBK + `chcp 936`（换成 UTF-8 保存会乱码），改的时候别混。另外两点：必须 **CRLF 换行**（LF 会让多行 `if (...)` 块解析错乱），`if (...)` 块里不要写半角括号。

真正的启停逻辑在仓库里，bat 只是薄壳：

| 文件 | 作用 |
| :--- | :--- |
| `admin/daemon.vbs` | 隐藏窗口拉起 `node admin/server.mjs`。**必须纯 ASCII**：wscript 按系统 ANSI 读 .vbs，中文注释在 GBK 机器上直接语法报错，而且报得很安静 |
| `admin/autostart.ps1` | `-Action status/enable/disable/start/stop/open`，负责启动项快捷方式与进程启停 |

## 排查顺序

1. 顶栏「管理」面板的状态灯（绿＝8787 在听）；
2. `pwsh -File admin\autostart.ps1 -Action status`：显示 pid、端口、自启状态、日志时间；
3. `admin\daemon.log` 最后几行 → `admin\server.log` 最后 20 行；
4. 页面能打开但写不进去：多半是 token 过期（每次重启都换），刷新页面即可。
