---
title: "Git 常用命令速查"
date: 2026-12-24T22:05:00+08:00
draft: false
categories: ["工具"]
tags: ["Git", "版本控制"]
summary: "日常真正会用到的那十几条命令，按场景分组，附上这个博客里的实际用法。"
---

Git 的命令有几百条，日常真正反复用的就那十几条。这篇按「场景」而不是按「字母顺序」整理，忘了哪一步直接翻。

## 一、每天都会用的三条

```bash
git status -sb        # 当前分支、改了哪些文件，-s 简洁模式
git diff              # 看具体改了什么
git add -A && git commit -m "说明"
```

`-sb` 里的 `b` 是 branch，输出第一行形如 `## main...origin/main`，能一眼看出本地和远程有没有分叉。

提交信息别写 `update`。写「改了哪块、为什么」，三个月后的自己会感谢现在的自己。

## 二、发布前检查

```bash
git log --oneline -10          # 最近十次提交
git diff --stat HEAD           # 改了哪些文件、各多少行
git diff origin/main           # 和远程的差异
```

## 三、撤销，按危险程度排

| 想做的事 | 命令 | 危险度 |
| :--- | :--- | :--- |
| 丢弃工作区某个文件的修改 | `git restore 文件名` | 低，但改了就没了 |
| 把文件从暂存区撤回 | `git restore --staged 文件名` | 低 |
| 修改上一条提交信息 | `git commit --amend` | 中，别在已推送后改 |
| 撤回最近一次提交但保留改动 | `git reset --soft HEAD~1` | 中 |
| 撤回提交并丢弃改动 | `git reset --hard HEAD~1` | **高**，不可恢复 |
| 已经在远程了，想反向抵消 | `git revert <commit>` | 低，生成一个新提交 |

> 记住一条：**已经 push 的提交不要 `reset --hard` 后强推**，多人协作时会打架。用 `revert`。

## 四、分支

```bash
git switch -c feature/x     # 新建并切过去（比 checkout -b 语义清楚）
git switch main             # 切回来
git merge feature/x         # 合并
git branch -d feature/x     # 删掉已合并的分支
git branch -vv              # 看本地分支跟踪哪个远程分支
```

## 五、远程

```bash
git remote -v                       # 看远程地址
git fetch --all                     # 只拉信息不改工作区
git pull --rebase                   # 拉取并把自己的提交叠到最新之上
git push -u origin main             # 首次推送并建立跟踪
git submodule update --init --recursive   # 拉主题这类子模块
git submodule update --remote themes/PaperMod   # 升级子模块到最新
```

`pull --rebase` 比默认的 merge 更干净，不会因为一次拉取多出一堆「Merge branch」提交。

## 六、这个博客里的实际流程

```bash
cd D:\Class\Blog\myblog
git status -sb          # 先看有没有意外改动
git add .
git commit -m "新增：泰勒公式速查"
git push
```

推送后 GitHub Actions 自动构建，一两分钟后线上更新。如果在本地看到 `public/` 里出现奇怪的旧页面，那是构建产物没清干净，删掉 `public/` 重新构建即可。

## 七、中文文件名与换行符的坑

1. **中文路径在 `git status` 里会被转义**，显示成 `"\345\255\246\344\271\240/..."`。想直接看中文：

   ```bash
   git config --global core.quotepath false
   ```

2. **换行符**。Windows 默认 CRLF、仓库里通常 LF。最省心的配置：

   ```bash
   git config --global core.autocrlf true
   ```

   但 `.bat`、`.sh` 这类脚本最好固定成 CRLF / LF，别让 Git 自动转换——批处理文件被转成 LF 后，`if (...)` 块会解析错乱。

3. **文件名大小写**。Windows 不区分大小写，改个大小写 Git 可能认为没变化，用 `git mv a.md A.md` 显式改名。

## 小结

- 每天三条：`status -sb`、`diff`、`add` + `commit`。
- 撤销先想清楚「改动还要不要」，再选 `restore` / `reset` / `revert`。
- 已推送的东西用 `revert`，别强推。
