#!/usr/bin/env node
/**
 * 新建文章：按本仓库的 front matter 规范生成文件。
 *
 * 用法：
 *   node scripts/new-post.mjs 学习/数学 "泰勒公式：常用展开与求极限的用法"
 *   node scripts/new-post.mjs 工具 "Git 常用命令速查" --tags Hugo,Git
 *   node scripts/new-post.mjs 归档 "站点近况" --publish        # 直接 draft: false
 *   node scripts/new-post.mjs 工具 "草稿测试" --out ../tmp     # 输出到别处（测试用）
 *
 * 参数：
 *   第一个  相对 content 的目录，如 学习/数学
 *   第二个  标题
 *   --tags a,b      标签，逗号分隔
 *   --summary 文本   摘要
 *   --slug 名字      指定文件名（默认由标题生成，空格换 -）
 *   --publish        直接发布（默认 draft: true）
 *   --out 目录       输出根目录，默认 content
 */

import fs from "node:fs";
import path from "node:path";

const CWD = process.cwd();

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

const argv = process.argv.slice(2);
const positional = [];
const opt = { tags: [], summary: "", slug: "", publish: false, out: "content" };

for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--tags") opt.tags = (argv[++i] || "").split(",").map((s) => s.trim()).filter(Boolean);
  else if (a === "--summary") opt.summary = argv[++i] || "";
  else if (a === "--slug") opt.slug = argv[++i] || "";
  else if (a === "--publish") opt.publish = true;
  else if (a === "--out") opt.out = argv[++i] || "content";
  else if (a === "--help" || a === "-h") {
    console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
    process.exit(0);
  } else positional.push(a);
}

const [dirArg, title] = positional;
if (!dirArg || !title) fail("用法：node scripts/new-post.mjs <分区/子目录> \"标题\"");

const root = path.resolve(CWD, opt.out);
const targetDir = path.join(root, dirArg);

if (path.isAbsolute(dirArg) || dirArg.includes("..")) fail("目录必须是 content 下的相对路径");

const topDir = dirArg.split(/[\\/]/)[0];
if (fs.existsSync(root) && !fs.existsSync(path.join(root, topDir)) && root === path.resolve(CWD, "content")) {
  const tops = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  fail(`分区「${topDir}」不存在。现有分区：${tops.join(" / ")}`);
}

const slug = (opt.slug || title)
  .trim()
  // 半角与全角的非法/难用字符一起去掉（URL 里带全角标点只会变成一长串 %E F 编码）
  .replace(/[\\/:*?"<>|：；，。、！？（）《》【】“”‘’]/g, "")
  .replace(/\s+/g, "-")
  .replace(/-+/g, "-")
  .replace(/^-|-$/g, "");

const file = path.join(targetDir, `${slug}.md`);
if (fs.existsSync(file)) fail(`文件已存在，没覆盖：${path.relative(CWD, file)}`);

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const offsetMin = -now.getTimezoneOffset();
const sign = offsetMin >= 0 ? "+" : "-";
const offH = pad(Math.floor(Math.abs(offsetMin) / 60));
const offM = pad(Math.abs(offsetMin) % 60);
const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(
  now.getMinutes()
)}:${pad(now.getSeconds())}${sign}${offH}:${offM}`;

const categories = `["${topDir}"]`;
const tags = opt.tags.length ? `[${opt.tags.map((t) => `"${t}"`).join(", ")}]` : "[]";
const summary = opt.summary ? `\nsummary: "${opt.summary.replace(/"/g, '\\"')}"` : "";

const body = `---
title: "${title.replace(/"/g, '\\"')}"
date: ${date}
draft: ${opt.publish ? "false" : "true"}
categories: ${categories}
tags: ${tags}${summary}
---

## 小标题

正文从这里开始。公式用 $a^2+b^2=c^2$，独立成行用：

$$
\\int_a^b f(x)\\,dx
$$

图片放 \`static/images/\`，这样引用：\`![说明](/images/blog/desk.jpg)\`。
`;

fs.mkdirSync(targetDir, { recursive: true });

// 第一次往子目录里放文章时，顺手补一个 _index.md：
// 没有它，Hugo 只能拿目录名当标题、也没有摘要，`/学习/` 页的子分区磁贴会是空的。
const segs = dirArg.split(/[\\/]/).filter(Boolean);
let madeIndex = false;
if (segs.length > 1 && path.resolve(root) === path.resolve(CWD, "content")) {
  const indexFile = path.join(targetDir, "_index.md");
  if (!fs.existsSync(indexFile)) {
    const leaf = segs[segs.length - 1];
    fs.writeFileSync(
      indexFile,
      `---\ntitle: "${leaf}"\nsummary: "${leaf}学习笔记"\n---\n`,
      "utf8"
    );
    madeIndex = true;
  }
}

fs.writeFileSync(file, body, "utf8");

const relPath = path.relative(CWD, file).replace(/\\/g, "/");
console.log(`✓ 已创建 ${relPath}`);
if (madeIndex) {
  const indexRel = path.relative(CWD, path.join(targetDir, "_index.md")).replace(/\\/g, "/");
  console.log(`✓ 顺手补了子分区页 ${indexRel}（标题/简介按目录名填的，可改）`);
  console.log("  想让网页后台（Pages CMS）也能写这个子分区，记得在 .pages.yml 的 posts 里加一段同结构的 collection");
}
if (!opt.publish) console.log("  draft: true —— 预览用 hugo server -D，发布前改成 false");
console.log(`\n下一步：\n  hugo server -D\n  node scripts/check-content.mjs --public public`);
