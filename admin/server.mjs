#!/usr/bin/env node
/**
 * 本地写作后台：管理 content/ 下的 Markdown，实时预览，一键构建 / 发布。
 * 只监听 127.0.0.1，不需要数据库，也不依赖任何第三方 CMS。
 *
 * 用法：
 *   node admin/server.mjs                 # 默认 http://127.0.0.1:8787
 *   node admin/server.mjs --port 9000
 *   ADMIN_HUGO="C:\\path\\hugo.exe" node admin/server.mjs
 *
 * 预览用的是 `hugo server`（后台自动拉起，端口 1414，含草稿）。
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as fm from "./lib/frontmatter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTENT = path.join(ROOT, "content");
const STATIC_DIR = path.join(ROOT, "static");
const ASSET_DIR = path.join(ROOT, "assets");
const TRASH = path.join(ROOT, ".trash");
const PUBLIC_DIR = path.join(__dirname, "public");

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const PORT = Number(argOf("--port", process.env.ADMIN_PORT || 8787));
const HUGO_PORT = Number(argOf("--hugo-port", 1414));
const TOKEN = crypto.randomBytes(16).toString("hex");

const log = (...a) => console.log("[admin]", ...a);
const nowISO = () => new Date().toISOString();

/* ---------- hugo 可执行文件 ---------- */

function resolveHugo() {
  if (process.env.ADMIN_HUGO && fs.existsSync(process.env.ADMIN_HUGO)) return process.env.ADMIN_HUGO;
  const which = spawnSync(process.platform === "win32" ? "where" : "which", ["hugo"], { encoding: "utf8" });
  const first = (which.stdout || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0];
  return first || "hugo";
}
const HUGO = resolveHugo();

/* ---------- 文章扫描 ---------- */

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.isFile() && entry.name.endsWith(".md")) out.push(p);
  }
  return out;
}

const toPosix = (p) => p.replace(/\\/g, "/");
const relToRoot = (p) => toPosix(path.relative(ROOT, p));

function readPage(file) {
  const text = fs.readFileSync(file, "utf8");
  const { raw, body, hasFrontMatter } = fm.split(text);
  const entries = raw ? fm.parse(raw) : [];
  const data = fm.toObject(entries);
  const base = path.basename(file);
  const kind = base === "_index.md" ? "section" : typeof data.layout === "string" ? "utility" : "article";
  return { file, text, raw, body, entries, data, kind, hasFrontMatter };
}

function previewUrl(relPath, data) {
  if (data.url) return String(data.url);

  const rel = toPosix(relPath);
  // 首选 Hugo 自己算出来的 permalink：文件名里的空格、顿号、逗号都会影响 URL，
  // 自己拼十有八九对不上（例如「数学二 第一章 函数、极限与连续」→「数学二-第一章-函数极限与连续」）
  const built = hugoPermalinks().get(rel);
  if (built) return built;

  // 兜底：还没构建过的新文章，按 Hugo urlize 的规则近似拼一个
  const parts = rel.replace(/^content\//, "").replace(/\.md$/, "").split("/").map(urlSegment).filter(Boolean);
  const base = parts.pop() || "";
  if (base === "_index" || base === "index") return "/" + (parts.length ? parts.join("/") + "/" : "");
  const slug = data.slug ? urlSegment(String(data.slug)) : base;
  return "/" + [...parts, slug].join("/") + "/";
}

/** 简化版 CSV 行解析：hugo list all 的标题里可能有逗号 */
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** 近似 Hugo 的 urlize：去掉标点、空格转连字符，中文原样保留 */
function urlSegment(s) {
  return String(s)
    .trim()
    .replace(/[,.;:!?'"()[\]{}<>《》【】「」『』“”‘’、，。：；！？…—–]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}

let permalinkCache = { at: 0, map: new Map() };

/** 跑一次 hugo list all，拿到「源文件 → 真实 permalink」的映射，缓存 5 秒 */
function hugoPermalinks() {
  const now = Date.now();
  if (now - permalinkCache.at < 5000) return permalinkCache.map;

  const map = new Map();
  const res = spawnSync(HUGO, ["list", "all"], { cwd: ROOT, encoding: "utf8", timeout: 20000 });
  if (res.status === 0 && res.stdout) {
    const lines = res.stdout.split(/\r?\n/).filter(Boolean).slice(1);
    for (const line of lines) {
      const cols = parseCsvLine(line);
      const rel = cols[0];
      const link = cols[7];
      if (!rel || !link) continue;
      let pathname = link;
      try {
        pathname = new URL(link).pathname;
      } catch {}
      try {
        pathname = decodeURIComponent(pathname);
      } catch {}
      map.set(toPosix(rel), pathname);
    }
  }
  permalinkCache = { at: now, map };
  return map;
}

function listPosts() {
  return walk(CONTENT)
    .map((file) => {
      const page = readPage(file);
      const rel = relToRoot(file);
      const section = toPosix(path.relative(CONTENT, path.dirname(file)));
      const words = page.body.replace(/[\s#>|*`~\-\[\]()]/g, "").length;
      return {
        path: rel,
        title: String(page.data.title || path.basename(file, ".md")),
        date: page.data.date ? String(page.data.date) : "",
        draft: page.data.draft === true,
        categories: Array.isArray(page.data.categories) ? page.data.categories : [],
        tags: Array.isArray(page.data.tags) ? page.data.tags : [],
        summary: String(page.data.summary || ""),
        section,
        kind: page.kind,
        words,
        mtime: fs.statSync(file).mtimeMs,
        previewUrl: previewUrl(rel, page.data),
      };
    })
    .sort((a, b) => {
      const rank = { article: 0, section: 1, utility: 2 };
      if (rank[a.kind] !== rank[b.kind]) return rank[a.kind] - rank[b.kind];
      return String(b.date).localeCompare(String(a.date)) || a.title.localeCompare(b.title);
    });
}

/* ---------- 路径安全 ---------- */

function safeContentPath(rel, { mustExist = false } = {}) {
  if (!rel || typeof rel !== "string") throw httpError(400, "缺少 path");
  const abs = path.resolve(ROOT, rel);
  const contentRoot = CONTENT + path.sep;
  if (!abs.startsWith(contentRoot) && abs !== CONTENT) throw httpError(400, "path 必须位于 content/ 之内");
  if (!abs.endsWith(".md")) throw httpError(400, "只处理 .md 文件");
  if (mustExist && !fs.existsSync(abs)) throw httpError(404, `文件不存在：${rel}`);
  return abs;
}

function slugify(title) {
  return String(title)
    .trim()
    .replace(/[\\/:*?"<>|：；，。、！？（）《》【】“”‘’]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "untitled";
}

function uniquePath(dir, slug) {
  let candidate = path.join(dir, `${slug}.md`);
  let i = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${slug}-${i}.md`);
    i++;
  }
  return candidate;
}

/** 分区名 → 目录。优先当相对路径（学习/数学），再按 _index.md 的 title 递归找（数学） */
function sectionDirByName(name) {
  const rel = toPosix(String(name)).replace(/^\/+|\/+$/g, "");
  if (!rel) return null;

  const direct = path.resolve(CONTENT, rel);
  if (direct.startsWith(CONTENT) && fs.existsSync(direct) && fs.statSync(direct).isDirectory()) return direct;

  const stack = [CONTENT];
  while (stack.length) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith(".")) continue;
      const child = path.join(dir, e.name);
      stack.push(child);
      const idx = path.join(child, "_index.md");
      let title = "";
      if (fs.existsSync(idx)) {
        try {
          title = String(readPage(idx).data.title || "");
        } catch {}
      }
      if (title === rel || e.name === rel) return child;
    }
  }
  return null;
}

/* ---------- 新建分区 / 子分区 ---------- */

/** 生成不冲突的 .pages.yml collection id：sec-1、sec-2 … */
function nextPagesId(text) {
  let i = 1;
  while (new RegExp(`name: sec-${i}(?!\\d)`).test(text)) i++;
  return `sec-${i}`;
}

/** 在锚点前插入一段（锚点找不到就返回 null，交给调用方降级） */
function insertBefore(text, anchor, block) {
  const at = text.indexOf(anchor);
  if (at < 0) return null;
  return text.slice(0, at) + "\n" + block + "\n" + text.slice(at);
}

function pagesCollectionBlock({ id, label, dirRel, top, leaf }) {
  const L = (s) => JSON.stringify(s);
  return [
    `      - name: ${id}`,
    `        label: ${L(label)}`,
    `        type: collection`,
    `        path: content/${dirRel}`,
    `        exclude: [_index.md]`,
    `        subfolders: false`,
    `        create:`,
    `          label: ${L(`新建${leaf}笔记`)}`,
    `        filename:`,
    `          template: "{primary}.md"`,
    `          field: true`,
    `        view:`,
    `          fields: [title, date, draft]`,
    `          primary: title`,
    `          default: { sort: date, order: desc }`,
    `        fields:`,
    `          - { name: title, label: 标题, type: string, required: true }`,
    `          - name: date`,
    `            label: 发布时间`,
    `            type: date`,
    `            required: true`,
    `            options:`,
    `              time: false`,
    `          - { name: draft, label: 草稿（不进构建）, type: boolean, default: true }`,
    `          - name: categories`,
    `            label: 分区`,
    `            type: select`,
    `            required: true`,
    `            options:`,
    `              multiple: true`,
    `              values: [${L(top)}]`,
    `          - { name: tags, label: 标签, type: string, list: true }`,
    `          - { name: summary, label: 摘要, type: text }`,
    `          - { name: mermaid, label: 含 Mermaid 图, type: boolean }`,
    `          - name: body`,
    `            label: 正文`,
    `            type: rich-text`,
    `            options:`,
    `              preserve: [hugo-shortcodes]`,
  ].join("\n");
}

function pagesSectionFileBlock({ id, label, dirRel }) {
  const L = (s) => JSON.stringify(s);
  return [
    `      - name: ${id}`,
    `        label: ${L(label)}`,
    `        type: file`,
    `        path: content/${dirRel}/_index.md`,
    `        operations: false`,
    `        fields:`,
    `          - { name: title, label: 标题, type: string, required: true }`,
    `          - { name: summary, label: 简介, type: text }`,
  ].join("\n");
}

/** 把新分区写进 .pages.yml，让网页后台（Pages CMS）也能直接写；结构对不上就只报告，不硬改 */
function appendToPagesYml(dirRel, label) {
  const file = path.join(ROOT, ".pages.yml");
  if (!fs.existsSync(file)) return { ok: false, reason: "仓库里没有 .pages.yml" };
  const text = fs.readFileSync(file, "utf8");
  if (text.includes(`path: content/${dirRel}\n`)) return { ok: true, skipped: true };

  const top = dirRel.split("/")[0];
  const leaf = dirRel.split("/").pop();
  const id = nextPagesId(text);
  let out = insertBefore(text, "\n  - name: sections", pagesCollectionBlock({ id, label, dirRel, top, leaf }));
  if (!out) return { ok: false, reason: ".pages.yml 结构变了（没找到 sections 组），没有改动" };
  out = insertBefore(out, "\n  - name: utility", pagesSectionFileBlock({ id: `section-${id}`, label, dirRel }));
  if (!out) return { ok: false, reason: ".pages.yml 结构变了（没找到 utility 组），没有改动" };

  fs.writeFileSync(file, out, "utf8");
  return { ok: true, id };
}

/* ---------- 工具 ---------- */

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(httpError(413, "请求体太大"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function run(cmd, args, { timeout = 180000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: ROOT, shell: false });
    let out = "";
    const cap = (buf) => {
      out += buf.toString("utf8");
      if (out.length > 20000) out = out.slice(-20000);
    };
    child.stdout.on("data", cap);
    child.stderr.on("data", cap);
    const timer = setTimeout(() => child.kill(), timeout);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, code, output: out.trim() });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, code: -1, output: String(err.message) });
    });
  });
}

function gitStatus() {
  const branch = spawnSync("git", ["branch", "--show-current"], { cwd: ROOT, encoding: "utf8" });
  const status = spawnSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" });
  const changes = (status.stdout || "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => ({ code: line.slice(0, 2).trim(), file: line.slice(3).trim() }));
  const ahead = spawnSync("git", ["rev-list", "--count", "@{u}..HEAD"], { cwd: ROOT, encoding: "utf8" });
  return {
    branch: (branch.stdout || "").trim(),
    changes,
    ahead: Number((ahead.stdout || "0").trim()) || 0,
  };
}

/** 发布前看一眼：相对 HEAD 的改动，按改动量排序。关掉 quotepath 才不会把中文文件名转义成 \345\255 */
function gitDiff() {
  const numstat = spawnSync("git", ["-c", "core.quotepath=false", "diff", "HEAD", "--numstat"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  const files = (numstat.stdout || "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [added, deleted, ...rest] = line.split("\t");
      return { file: rest.join("\t"), added: Number(added) || 0, deleted: Number(deleted) || 0, untracked: false };
    });

  const status = gitStatus();
  const tracked = new Set(files.map((f) => f.file));
  for (const c of status.changes) {
    if (c.code === "??" && !tracked.has(c.file)) files.push({ file: c.file, added: 0, deleted: 0, untracked: true });
  }

  files.sort((a, b) => b.added + b.deleted - (a.added + a.deleted));
  return {
    branch: status.branch,
    ahead: status.ahead,
    files,
    totals: {
      files: files.length,
      added: files.reduce((s, f) => s + f.added, 0),
      deleted: files.reduce((s, f) => s + f.deleted, 0),
    },
  };
}

/* ---------- 素材库（assets/images + static/images） ---------- */

const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]);

function mediaRoots() {
  return [
    { dir: path.join(ASSET_DIR, "images"), kind: "assets" },
    { dir: path.join(STATIC_DIR, "images"), kind: "static" },
  ].filter((r) => fs.existsSync(r.dir));
}

/**
 * 图片清单。assets/images/x.png 和 static/images/x.png 对外的 URL 都是 /images/x.png，
 * 前者会被 Hugo 处理成 WebP，所以同一个 URL 出现两次时保留 assets 的那份。
 */
function listMedia() {
  const out = [];
  const push = (root, dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        push(root, p);
        continue;
      }
      if (!IMAGE_EXT.has(path.extname(e.name).toLowerCase())) continue;
      const st = fs.statSync(p);
      const relInside = toPosix(path.relative(root.dir, p));
      out.push({
        path: relToRoot(p),
        url: `/images/${relInside}`,
        name: e.name,
        folder: path.posix.dirname(relInside) === "." ? "" : path.posix.dirname(relInside),
        bytes: st.size,
        mtime: st.mtimeMs,
        kind: root.kind,
      });
    }
  };
  for (const root of mediaRoots()) push(root, root.dir);

  const seen = new Map();
  for (const m of out) {
    const prev = seen.get(m.url);
    if (!prev || m.kind === "assets") seen.set(m.url, m);
  }
  return [...seen.values()].sort((a, b) => b.mtime - a.mtime);
}

function safeMediaPath(rel) {
  if (!rel || typeof rel !== "string") throw httpError(400, "缺少 path");
  const abs = path.resolve(ROOT, rel);
  const inside = mediaRoots().some((r) => abs.startsWith(r.dir + path.sep));
  if (!inside) throw httpError(400, "只能访问 assets/images 或 static/images 下的文件");
  if (!IMAGE_EXT.has(path.extname(abs).toLowerCase())) throw httpError(400, "只处理图片");
  if (!fs.existsSync(abs)) throw httpError(404, `文件不存在：${rel}`);
  return abs;
}

function dirSize(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else {
        try {
          total += fs.statSync(p).size;
        } catch {}
      }
    }
  }
  return total;
}

const brief = (p) => ({ path: p.path, title: p.title, draft: p.draft });

/** 后台首屏用的站点概览：够一眼看完，不做花活 */
function overview() {
  const posts = listPosts();
  const articles = posts.filter((p) => p.kind === "article");
  const drafts = articles.filter((p) => p.draft);
  const media = listMedia();

  return {
    counts: {
      articles: articles.length,
      published: articles.length - drafts.length,
      drafts: drafts.length,
      sections: posts.filter((p) => p.kind === "section").length,
      utility: posts.filter((p) => p.kind === "utility").length,
      words: articles.reduce((s, p) => s + p.words, 0),
      tags: new Set(articles.flatMap((p) => p.tags)).size,
      media: media.length,
      mediaBytes: media.reduce((s, m) => s + m.bytes, 0),
      publicBytes: dirSize(path.join(ROOT, "public")),
    },
    todo: {
      drafts: drafts.map(brief),
      noSummary: articles.filter((p) => !String(p.summary || "").trim()).map(brief),
      noTags: articles.filter((p) => !p.tags.length).map(brief),
      noDate: articles.filter((p) => !p.date).map(brief),
    },
    recent: [...posts]
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 8)
      .map((p) => ({ path: p.path, title: p.title, mtime: p.mtime, draft: p.draft, kind: p.kind, words: p.words })),
    git: gitStatus(),
    hugoPort: HUGO_PORT,
  };
}

/* ---------- 批量改动 ---------- */

function nowWithOffset() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const local = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(
    now.getMinutes()
  )}:${pad(now.getSeconds())}`;
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return `${local}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** 逐篇套用同一个改动；单篇失败不影响其它篇，最后一起返回结果 */
async function batchEdit({ paths, action, value }) {
  if (!Array.isArray(paths) || !paths.length) throw httpError(400, "没有选中文件");
  const tag = String(value || "").trim();
  if ((action === "addTag" || action === "removeTag") && !tag) throw httpError(400, "缺少标签");

  const results = [];
  for (const rel of paths) {
    try {
      const abs = safeContentPath(rel, { mustExist: true });

      if (action === "trash") {
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const dest = path.join(TRASH, stamp, path.relative(ROOT, abs));
        await fsp.mkdir(path.dirname(dest), { recursive: true });
        await fsp.rename(abs, dest);
        results.push({ path: rel, ok: true });
        continue;
      }

      const page = readPage(abs);
      if (page.kind !== "article") {
        results.push({ path: rel, ok: false, reason: "只对文章生效" });
        continue;
      }

      const entries = JSON.parse(JSON.stringify(page.entries));
      const setKey = (key, v, type) => {
        const i = entries.findIndex((e) => e.key === key);
        // 保留 style / quoted：原文是「一行一个 - 」的块数组就别压成 ["a","b"]
        if (i >= 0) entries[i] = { ...entries[i], key, value: v, type };
        else entries.push({ key, value: v, type });
      };

      if (action === "draft") {
        setKey("draft", true, "bool");
      } else if (action === "publish") {
        setKey("draft", false, "bool");
        // 日期是空的或写在未来时，Hugo 不会把它当已发布文章，顺手改成现在
        const date = String(fm.get(entries, "date", "") || "");
        if (!date || new Date(date).getTime() > Date.now()) setKey("date", nowWithOffset(), "string");
      } else if (action === "addTag") {
        const tags = Array.isArray(fm.get(entries, "tags")) ? fm.get(entries, "tags") : [];
        if (!tags.includes(tag)) setKey("tags", [...tags, tag], "array");
      } else if (action === "removeTag") {
        const tags = Array.isArray(fm.get(entries, "tags")) ? fm.get(entries, "tags") : [];
        const next = tags.filter((t) => t !== tag);
        if (next.length) setKey("tags", next, "array");
        else {
          const i = entries.findIndex((e) => e.key === "tags");
          if (i >= 0) entries.splice(i, 1);
        }
      } else {
        throw httpError(400, `未知批量操作：${action}`);
      }

      await fsp.writeFile(abs, fm.build(fm.stringify(entries), page.body), "utf8");
      results.push({ path: rel, ok: true });
    } catch (e) {
      results.push({ path: rel, ok: false, reason: e.message || String(e) });
    }
  }

  return { ok: results.every((r) => r.ok), results };
}


/* ---------- 回收站 ---------- */

/** .trash/<时间戳>/<原相对路径>，只列不删；恢复靠 rename 搬回原位 */
function listTrash() {
  if (!fs.existsSync(TRASH)) return [];
  const out = [];
  const walkAll = (dir, acc = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walkAll(p, acc);
      else if (entry.isFile()) acc.push(p);
    }
    return acc;
  };
  for (const stampDir of fs.readdirSync(TRASH, { withFileTypes: true })) {
    if (!stampDir.isDirectory()) continue;
    const base = path.join(TRASH, stampDir.name);
    for (const file of walkAll(base)) {
      const rel = toPosix(path.relative(base, file));
      out.push({
        path: relToRoot(file),
        stamp: stampDir.name,
        original: rel,
        name: path.basename(file),
        bytes: (() => {
          try {
            return fs.statSync(file).size;
          } catch {
            return 0;
          }
        })(),
        mtime: (() => {
          try {
            return fs.statSync(file).mtimeMs;
          } catch {
            return 0;
          }
        })(),
      });
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

async function restoreTrash(rel) {
  if (!rel || typeof rel !== "string") throw httpError(400, "缺少 path");
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(TRASH + path.sep)) throw httpError(400, "只能恢复回收站里的文件");
  if (!fs.existsSync(abs)) throw httpError(404, `回收站里没有这个文件：${rel}`);

  const inside = path.relative(TRASH, abs); // <stamp>/<原相对路径>
  const stamp = inside.split(path.sep)[0];
  const original = inside.slice(stamp.length + 1);
  if (!original) throw httpError(400, "无法判断原路径");

  const dest = path.join(ROOT, original);
  if (fs.existsSync(dest)) throw httpError(409, `原位置已经有同名文件：${original}`);

  await fsp.mkdir(path.dirname(dest), { recursive: true });
  await fsp.rename(abs, dest);

  // 空的 stamp 目录顺手清掉，别在回收站里堆一串空壳
  try {
    const left = fs.readdirSync(path.dirname(abs));
    if (!left.length) fs.rmdirSync(path.dirname(abs));
  } catch {}
  return { ok: true, restoredTo: toPosix(original) };
}

/* ---------- 标签管理 ---------- */

function tagStats() {
  const counts = new Map();
  for (const p of listPosts()) {
    if (p.kind !== "article") continue;
    for (const t of p.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh"));
}

/** 全局重命名/合并标签；to 为空即从所有文章里删掉这个标签 */
async function renameTag({ from, to }) {
  const src = String(from || "").trim();
  const dst = String(to || "").trim();
  if (!src) throw httpError(400, "缺少原标签");
  if (/[\[\],]/.test(dst)) throw httpError(400, "新标签不能包含方括号或逗号");

  const touched = [];
  for (const p of listPosts()) {
    if (p.kind !== "article") continue;
    const tags = p.tags || [];
    if (!tags.includes(src)) continue;

    const abs = safeContentPath(p.path, { mustExist: true });
    const page = readPage(abs);
    const entries = JSON.parse(JSON.stringify(page.entries));
    const next = [];
    for (const t of tags) {
      if (t !== src) {
        if (!next.includes(t)) next.push(t);
      } else if (dst && !next.includes(dst)) {
        next.push(dst);
      }
    }
    const i = entries.findIndex((e) => e.key === "tags");
    if (i >= 0) {
      if (next.length) entries[i] = { ...entries[i], value: next, type: "array" };
      else entries.splice(i, 1);
    }
    await fsp.writeFile(abs, fm.build(fm.stringify(entries), page.body), "utf8");
    touched.push(p.path);
  }
  return { ok: true, changed: touched.length, paths: touched };
}

/* ---------- 分区管理（重命名 / 排序 / 删除） ---------- */

/** 分区清单：目录 + _index.md 里的标题与 weight + 文章数（含子分区） */
function listSections() {
  const out = [];

  // 只数 .md，不碰 listPosts：那边要调 hugo list all，分区页会被拖慢到一两秒
  const countMd = (dir) => {
    let direct = 0;
    let total = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        total += e.name.startsWith(".") ? 0 : countMd(path.join(dir, e.name)).total;
      } else if (e.isFile() && e.name.endsWith(".md") && e.name !== "_index.md") {
        direct++;
        total++;
      }
    }
    return { direct, total };
  };

  const visit = (dir, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith(".")) continue;
      const child = path.join(dir, e.name);
      const dirRel = toPosix(path.relative(CONTENT, child));
      const idx = path.join(child, "_index.md");
      let title = e.name;
      let summary = "";
      let weight = 0;
      let hasIndex = false;
      if (fs.existsSync(idx)) {
        try {
          const page = readPage(idx);
          title = String(page.data.title || e.name);
          summary = String(page.data.summary || "");
          weight = Number(page.data.weight || 0);
          hasIndex = true;
        } catch {}
      }
      const n = countMd(child);
      out.push({
        path: dirRel,
        name: e.name,
        parent: depth === 1 ? "" : dirRel.slice(0, dirRel.lastIndexOf("/")),
        depth,
        title,
        summary,
        weight,
        hasIndex,
        articles: n.direct,
        total: n.total,
      });
      visit(child, depth + 1);
    }
  };

  visit(CONTENT, 1);
  return out.sort((a, b) => a.path.localeCompare(b.path, "zh"));
}

/** 从 .pages.yml 里摘掉引用某个目录的块（collection 与 section file 各一块） */
function removePagesBlocks(text, dirRel) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let removed = 0;
  let i = 0;

  while (i < lines.length) {
    if (/^      - name: /.test(lines[i])) {
      let j = i + 1;
      while (j < lines.length && !/^ {0,6}- name: /.test(lines[j]) && !/^\S/.test(lines[j])) j++;
      const block = lines.slice(i, j).join("\n");
      const hit =
        block.includes(`path: content/${dirRel}\n`) ||
        block.includes(`path: content/${dirRel}/_index.md\n`) ||
        block.endsWith(`path: content/${dirRel}`) ||
        block.endsWith(`path: content/${dirRel}/_index.md`);
      if (hit) {
        removed++;
        // 块前后各有一个空行，删完只留一个，否则会留下双空行
        const prevBlank = out.length > 0 && out[out.length - 1].trim() === "";
        const nextBlank = j < lines.length && lines[j].trim() === "";
        i = prevBlank && nextBlank ? j + 1 : j;
        continue;
      }
      out.push(...lines.slice(i, j));
      i = j;
      continue;
    }
    out.push(lines[i]);
    i++;
  }

  return { text: out.join("\n"), removed };
}

/** 改 _index.md 的 title / summary / weight；不存在就建一个最小分区页 */
function writeSectionMeta(dirAbs, { title, summary, weight }) {
  const idx = path.join(dirAbs, "_index.md");
  if (!fs.existsSync(idx)) {
    if (title === undefined && summary === undefined && weight === undefined) return;
    const lines = ["---"];
    if (title !== undefined) lines.push(`title: ${JSON.stringify(title)}`);
    if (summary !== undefined) lines.push(`summary: ${JSON.stringify(summary)}`);
    if (weight !== undefined) lines.push(`weight: ${weight}`);
    lines.push("---", "", `# ${title || path.basename(dirAbs)}`, "");
    fs.writeFileSync(idx, lines.join("\n"), "utf8");
    return;
  }

  const page = readPage(idx);
  const entries = JSON.parse(JSON.stringify(page.entries || []));
  const hadWeight = entries.some((e) => e.key === "weight");
  const setKey = (key, value, type) => {
    const i = entries.findIndex((e) => e.key === key);
    if (i >= 0) entries[i] = { ...entries[i], key, value, type };
    else entries.push({ key, value, type });
  };
  if (title !== undefined) setKey("title", String(title), "string");
  if (summary !== undefined) setKey("summary", String(summary), "string");
  // 0 就是「跟随默认」：原本没写过的不新增，原本写过的删掉，排序改回默认时文件也回到原样
  if (weight !== undefined) {
    const n = Number(weight);
    const at = entries.findIndex((e) => e.key === "weight");
    if (n === 0) {
      if (at >= 0) entries.splice(at, 1);
    } else if (at >= 0) {
      entries[at] = { key: "weight", value: n, type: "number" };
    } else {
      entries.push({ key: "weight", value: n, type: "number" });
    }
  }

  const raw = fm.stringify(entries);
  const body = page.body || "";
  // 分区页大多只有 front matter，没有正文：照原文件尾部有没有换行来写，别凭空多一行
  const out = body.trim()
    ? fm.build(raw, body)
    : `---\n${raw}\n---${/\n$/.test(page.text || "") ? "\n" : ""}`;
  fs.writeFileSync(idx, out, "utf8");
}

/** 顶栏「改名」联动：.pages.yml 里的路径、label、categories 取值一起搬 */
function retargetPagesYml(oldRel, newRel, { label, topOld, topNew } = {}) {
  const file = path.join(ROOT, ".pages.yml");
  if (!fs.existsSync(file)) return { touched: false };
  let text = fs.readFileSync(file, "utf8");
  const before = text;

  text = text.split(`path: content/${oldRel}/_index.md`).join(`path: content/${newRel}/_index.md`);
  text = text.split(`path: content/${oldRel}\n`).join(`path: content/${newRel}\n`);

  if (topOld && topNew && topOld !== topNew) {
    // categories 的下拉取值、以及「新建××笔记」这种按钮文案，都跟着顶层分区走
    text = text.split(`values: [${topOld}]`).join(`values: [${topNew}]`);
    text = text.split(`values: ["${topOld}"]`).join(`values: ["${topNew}"]`);
    text = text.split(`新建${topOld}笔记`).join(`新建${topNew}笔记`);
  }
  if (label) {
    // collection 块里 label 排在 path 前面，所以按 path 行往回找块内的 label 行
    const lines = text.split("\n");
    let touchedLabel = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line !== `path: content/${newRel}` && line !== `path: content/${newRel}/_index.md`) continue;
      for (let j = i; j >= 0 && j > i - 12; j--) {
        if (/^ {8}label: /.test(lines[j])) {
          lines[j] = `        label: ${JSON.stringify(label)}`;
          touchedLabel = true;
          break;
        }
        if (/^ {0,6}- name: /.test(lines[j])) break;
      }
    }
    if (touchedLabel) text = lines.join("\n");
  }

  if (text !== before) {
    fs.writeFileSync(file, text, "utf8");
    return { touched: true };
  }
  return { touched: false };
}

/** 顶层分区改名时，后代文章的 categories 也要跟着改，不然站内分类会分裂成新旧两份 */
async function retargetCategories(oldTop, newTop) {
  let changed = 0;
  for (const p of listPosts()) {
    if (p.kind !== "article") continue;
    if (!p.categories.includes(oldTop)) continue;
    const abs = safeContentPath(p.path, { mustExist: true });
    const page = readPage(abs);
    const entries = JSON.parse(JSON.stringify(page.entries));
    const i = entries.findIndex((e) => e.key === "categories");
    if (i < 0) continue;
    const next = [...new Set(p.categories.map((c) => (c === oldTop ? newTop : c)))];
    entries[i] = { ...entries[i], value: next, type: "array" };
    await fsp.writeFile(abs, fm.build(fm.stringify(entries), page.body), "utf8");
    changed++;
  }
  return changed;
}

async function renameSection({ path: rel, name, title, label }) {
  const dirAbs = sectionDirByName(rel);
  if (!dirAbs) throw httpError(404, `分区不存在：${rel}`);
  if (dirAbs === CONTENT) throw httpError(400, "不能重命名 content 根目录");

  const oldRel = toPosix(path.relative(CONTENT, dirAbs));
  const oldName = path.basename(dirAbs);
  const oldTop = oldRel.split("/")[0];
  const parentRel = oldRel.includes("/") ? oldRel.slice(0, oldRel.lastIndexOf("/")) : "";

  const newName = String(name || oldName).trim();
  if (!newName) throw httpError(400, "目录名不能为空");
  if (newName.length > 40) throw httpError(400, "目录名太长（40 字以内）");
  if (/[\\/:*?"<>|\r\n\t]/.test(newName) || newName.startsWith(".")) {
    throw httpError(400, '目录名不能包含 \\ / : * ? " < > | 或以 . 开头');
  }

  const newRel = parentRel ? `${parentRel}/${newName}` : newName;
  const newAbs = path.join(CONTENT, newRel);
  const dirChanged = newName !== oldName;
  if (dirChanged && fs.existsSync(newAbs)) throw httpError(409, `已经存在同名目录：${newRel}`);

  if (dirChanged) await fsp.rename(dirAbs, newAbs);

  const target = dirChanged ? newAbs : dirAbs;
  const meta = {};
  if (title !== undefined) meta.title = String(title);
  if (Object.keys(meta).length) writeSectionMeta(target, meta);

  let categoriesChanged = 0;
  if (dirChanged) {
    retargetPagesYml(oldRel, newRel, {
      label: label || title,
      topOld: oldRel.includes("/") ? "" : oldName,
      topNew: oldRel.includes("/") ? "" : newName,
    });
    // 只有顶层目录改名才动 categories：子分区不进 categories
    if (!parentRel) categoriesChanged = await retargetCategories(oldName, newName);
  } else if (label) {
    retargetPagesYml(oldRel, newRel, { label });
  }

  return { ok: true, path: newRel, renamed: dirChanged, categoriesChanged };
}

async function updateSection({ path: rel, title, summary, weight }) {
  const dirAbs = sectionDirByName(rel);
  if (!dirAbs) throw httpError(404, `分区不存在：${rel}`);
  if (weight !== undefined && !Number.isFinite(Number(weight))) throw httpError(400, "weight 必须是数字");
  writeSectionMeta(dirAbs, {
    title: title === undefined ? undefined : String(title).trim(),
    summary: summary === undefined ? undefined : String(summary).trim(),
    weight: weight === undefined ? undefined : Number(weight),
  });
  return { ok: true, sections: listSections() };
}

/** 删除分区：只允许空目录（除了 _index.md），整目录进回收站，.pages.yml 里的块一起摘掉 */
async function deleteSection({ path: rel }) {
  const dirAbs = sectionDirByName(rel);
  if (!dirAbs) throw httpError(404, `分区不存在：${rel}`);
  const dirRel = toPosix(path.relative(CONTENT, dirAbs));

  const left = [];
  const scan = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) scan(p);
      else if (!(e.name === "_index.md" && path.dirname(p) === dirAbs)) left.push(toPosix(path.relative(dirAbs, p)));
    }
  };
  scan(dirAbs);

  if (left.length) {
    throw httpError(409, `分区里还有 ${left.length} 个文件（如 ${left.slice(0, 3).join("、")}），先把它们挪走或删掉`);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dest = path.join(TRASH, stamp, "content", dirRel);
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  await fsp.rename(dirAbs, dest);

  const pagesFile = path.join(ROOT, ".pages.yml");
  let pagesRemoved = 0;
  if (fs.existsSync(pagesFile)) {
    const { text, removed } = removePagesBlocks(fs.readFileSync(pagesFile, "utf8"), dirRel);
    if (removed) {
      fs.writeFileSync(pagesFile, text, "utf8");
      pagesRemoved = removed;
    }
  }

  return { ok: true, trashedTo: relToRoot(dest), pagesRemoved };
}

/* ---------- hugo server（预览） ---------- */

let hugoProc = null;
let hugoStartedAt = 0;

function startHugo() {
  if (hugoProc) return;
  hugoProc = spawn(
    HUGO,
    [
      "server",
      "--port", String(HUGO_PORT),
      "--bind", "127.0.0.1",
      "--disableLiveReload",
      "--buildDrafts",
      "--buildFuture",
      // 渲染到内存：否则 hugo server 会把开发版页面（noindex、localhost canonical）
      // 写进 public/，把 `hugo --gc --minify` 的产物盖掉，体检就会查错对象
      "--renderToMemory",
      "--quiet",
    ],
    { cwd: ROOT, stdio: "ignore" }
  );
  hugoStartedAt = Date.now();
  hugoProc.on("exit", () => {
    hugoProc = null;
  });
  log(`预览服务已启动：http://127.0.0.1:${HUGO_PORT}`);
}

function stopHugo() {
  if (hugoProc) {
    try {
      hugoProc.kill();
    } catch {}
    hugoProc = null;
  }
}

/* ---------- 静态资源 ---------- */

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
};

async function serveStatic(res, urlPath) {
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const abs = path.join(PUBLIC_DIR, rel);
  if (!abs.startsWith(PUBLIC_DIR)) return send(res, 403, "text/plain", "forbidden");
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return send(res, 404, "text/plain", "not found");

  if (abs.endsWith("index.html")) {
    const html = (await fsp.readFile(abs, "utf8")).replace("%%ADMIN_TOKEN%%", TOKEN);
    return send(res, 200, MIME[".html"], html);
  }
  const buf = await fsp.readFile(abs);
  return send(res, 200, MIME[path.extname(abs)] || "application/octet-stream", buf);
}

function send(res, status, type, body) {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

const json = (res, status, obj) => send(res, status, "application/json; charset=utf-8", JSON.stringify(obj));

/* ---------- API ---------- */

async function handleApi(req, res, url) {
  const route = url.pathname;

  if (req.method === "GET" && route === "/api/posts") {
    return json(res, 200, { posts: listPosts(), git: gitStatus(), hugoPort: HUGO_PORT });
  }

  if (req.method === "GET" && route === "/api/overview") {
    return json(res, 200, overview());
  }

  if (req.method === "GET" && route === "/api/diff") {
    return json(res, 200, gitDiff());
  }

  if (req.method === "GET" && route === "/api/media") {
    const items = listMedia();
    return json(res, 200, { items, totalBytes: items.reduce((s, m) => s + m.bytes, 0) });
  }

  if (req.method === "GET" && route === "/api/tags") {
    return json(res, 200, { tags: tagStats() });
  }

  if (req.method === "GET" && route === "/api/sections") {
    const sections = listSections();
    return json(res, 200, { sections, contentDir: "content" });
  }

  // 注意：POST /api/trash 是「移入回收站」，这里的 GET 是列回收站
  if (req.method === "GET" && route === "/api/trash") {
    const items = listTrash();
    return json(res, 200, { items, totalBytes: items.reduce((s, m) => s + m.bytes, 0) });
  }

  // 图片库的缩略图直接走后端读盘：不依赖 Hugo 是否已经把这张图处理进 public/
  if (req.method === "GET" && route === "/api/media/raw") {
    const abs = safeMediaPath(url.searchParams.get("path"));
    const buf = await fsp.readFile(abs);
    res.writeHead(200, {
      "content-type": MIME[path.extname(abs).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    return res.end(buf);
  }

  if (req.method === "GET" && route === "/api/file") {
    const abs = safeContentPath(url.searchParams.get("path"), { mustExist: true });
    const page = readPage(abs);
    const rel = relToRoot(abs);
    return json(res, 200, {
      path: rel,
      kind: page.kind,
      entries: page.entries,
      body: page.body,
      text: page.text,
      previewUrl: previewUrl(rel, page.data),
    });
  }

  if (req.method === "POST") {
    const body = JSON.parse((await readBody(req)) || "{}");

    if (route === "/api/file") {
      const { entries, body: markdown } = body;
      if (!Array.isArray(entries)) throw httpError(400, "entries 必须是数组");

      let abs;
      let created = false;
      if (body.path) {
        abs = safeContentPath(body.path, { mustExist: true });
      } else {
        const section = String(body.section || "").replace(/^\/+|\/+$/g, "");
        if (!section) throw httpError(400, "新建文章需要 section");
        const dir = sectionDirByName(section);
        if (!dir) throw httpError(400, `分区不存在：${section}`);
        const title = fm.get(entries, "title", "untitled");
        abs = uniquePath(dir, slugify(title));
        created = true;
      }

      const raw = fm.stringify(entries);
      // 新建时正文前补一个空行（front matter 与正文之间留白）；改旧文则原样保留
      const md = String(markdown || "");
      const bodyText = created && !/^[\r\n]/.test(md) ? "\n" + md : md;
      const text = fm.build(raw, bodyText);
      await fsp.mkdir(path.dirname(abs), { recursive: true });
      await fsp.writeFile(abs, text, "utf8");
      const rel = relToRoot(abs);
      return json(res, 200, { ok: true, path: rel, created, previewUrl: previewUrl(rel, fm.toObject(entries)) });
    }

    if (route === "/api/file/raw") {
      const abs = safeContentPath(body.path, { mustExist: true });
      await fsp.writeFile(abs, String(body.text ?? ""), "utf8");
      return json(res, 200, { ok: true });
    }

    if (route === "/api/move") {
      const from = safeContentPath(body.from, { mustExist: true });
      const to = safeContentPath(body.to);
      if (fs.existsSync(to)) throw httpError(409, "目标路径已存在");
      await fsp.mkdir(path.dirname(to), { recursive: true });
      await fsp.rename(from, to);
      return json(res, 200, { ok: true, path: relToRoot(to) });
    }

    if (route === "/api/trash") {
      const abs = safeContentPath(body.path, { mustExist: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      // 存相对项目根的路径（带 content/ 前缀），恢复时才能原样搬回去
      const dest = path.join(TRASH, stamp, path.relative(ROOT, abs));
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.rename(abs, dest);
      return json(res, 200, { ok: true, trashedTo: relToRoot(dest) });
    }

    if (route === "/api/sections/rename") {
      return json(res, 200, await renameSection(body));
    }

    if (route === "/api/sections/update") {
      return json(res, 200, await updateSection(body));
    }

    if (route === "/api/sections/delete") {
      return json(res, 200, await deleteSection(body));
    }

    if (route === "/api/trash/restore") {
      return json(res, 200, await restoreTrash(body.path));
    }

    if (route === "/api/tags/rename") {
      return json(res, 200, await renameTag(body));
    }

    if (route === "/api/batch") {
      return json(res, 200, await batchEdit(body));
    }

    if (route === "/api/media/delete") {
      const abs = safeMediaPath(body.path);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const dest = path.join(TRASH, stamp, path.relative(ROOT, abs));
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.rename(abs, dest);
      return json(res, 200, { ok: true, trashedTo: relToRoot(dest) });
    }

    if (route === "/api/upload") {
      const { filename, dataUrl } = body;
      const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(String(dataUrl || ""));
      if (!m) throw httpError(400, "只接受图片 data URL");
      const extMap = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/svg+xml": ".svg" };
      const ext = extMap[m[1].toLowerCase()] || path.extname(filename || "").toLowerCase() || ".png";
      const baseName = slugify(path.basename(String(filename || "image"), path.extname(String(filename || "")))) || "image";
      const month = new Date().toISOString().slice(0, 7);
      // 存 assets/ 而不是 static/：这样 Hugo 会把图片处理成 WebP + 生成响应式尺寸
      const dir = path.join(ASSET_DIR, "images", "uploads", month);
      await fsp.mkdir(dir, { recursive: true });
      let target = path.join(dir, `${baseName}${ext}`);
      let i = 2;
      while (fs.existsSync(target)) {
        target = path.join(dir, `${baseName}-${i}${ext}`);
        i++;
      }
      await fsp.writeFile(target, Buffer.from(m[2], "base64"));
      const urlPath = "/" + toPosix(path.relative(ASSET_DIR, target));
      return json(res, 200, { ok: true, url: urlPath, bytes: fs.statSync(target).size });
    }

    if (route === "/api/section") {
      const name = String(body.name || "").trim();
      const parent = String(body.parent || "").trim();
      const title = String(body.title || "").trim() || name;
      const summary = String(body.summary || "").trim();

      if (!name) throw httpError(400, "分区名不能为空");
      if (name.length > 40) throw httpError(400, "分区名太长（40 字以内）");
      if (/[\\/:*?"<>|\r\n\t]/.test(name) || name.startsWith(".")) {
        throw httpError(400, '分区名不能包含 \\ / : * ? " < > | 或以 . 开头');
      }

      const parentDir = parent ? sectionDirByName(parent) : CONTENT;
      if (!parentDir) throw httpError(400, `上级分区不存在：${parent}`);
      const dir = path.join(parentDir, name);
      if (fs.existsSync(dir)) throw httpError(409, `已经存在同名目录：${relToRoot(dir)}`);

      const isTop = parentDir === CONTENT;
      let weight = 0;
      if (isTop) {
        for (const d of fs.readdirSync(CONTENT, { withFileTypes: true })) {
          if (!d.isDirectory()) continue;
          const idx = path.join(CONTENT, d.name, "_index.md");
          if (!fs.existsSync(idx)) continue;
          try {
            weight = Math.max(weight, Number(readPage(idx).data.weight || 0));
          } catch {}
        }
        weight += 10;
      }

      await fsp.mkdir(dir, { recursive: true });
      const lines = [];
      if (isTop) lines.push(`weight: ${weight}`);
      lines.push(`title: ${JSON.stringify(title)}`);
      if (summary) lines.push(`summary: ${JSON.stringify(summary)}`);
      const indexFile = path.join(dir, "_index.md");
      await fsp.writeFile(indexFile, `---\n${lines.join("\n")}\n---\n`, "utf8");

      const dirRel = toPosix(path.relative(CONTENT, dir));
      const label = dirRel.split("/").join(" · ");
      let pages = { ok: false, reason: "没有更新 .pages.yml" };
      if (body.pages !== false) {
        try {
          pages = appendToPagesYml(dirRel, label);
        } catch (e) {
          pages = { ok: false, reason: String(e.message || e) };
        }
      }

      return json(res, 200, {
        ok: true,
        path: dirRel,
        label,
        weight: isTop ? weight : null,
        indexPath: relToRoot(indexFile),
        pages,
        previewUrl: previewUrl(relToRoot(indexFile), { title }),
      });
    }

    if (route === "/api/build") {
      const build = await run(HUGO, ["--gc", "--minify"]);
      const check = await run(process.execPath, ["scripts/check-content.mjs", "--public", "public"]);
      return json(res, 200, {
        ok: build.ok && check.ok,
        steps: [
          { name: "hugo --gc --minify", ...build },
          { name: "check-content", ...check },
        ],
      });
    }

    if (route === "/api/publish") {
      const message = String(body.message || "").trim() || "更新文章";
      const add = await run("git", ["add", "-A"]);
      const status = gitStatus();
      if (!status.changes.length) {
        return json(res, 200, { ok: true, skipped: true, output: "没有需要提交的改动", git: status });
      }
      const commit = await run("git", ["commit", "-m", message]);
      const push = commit.ok ? await run("git", ["push", "origin", "HEAD"]) : { ok: false, output: "提交失败，未推送" };
      return json(res, 200, {
        ok: add.ok && commit.ok && push.ok,
        steps: [
          { name: "git add -A", ...add },
          { name: "git commit", ...commit },
          { name: "git push", ...push },
        ],
        git: gitStatus(),
      });
    }

    throw httpError(404, "未知接口");
  }

  throw httpError(405, "不支持的方法");
}

/* ---------- 启动 ---------- */

const server = http.createServer(async (req, res) => {
  const host = (req.headers.host || "").split(":")[0];
  if (!["127.0.0.1", "localhost", "[::1]"].includes(host)) {
    return send(res, 403, "text/plain", "只允许本机访问");
  }

  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);

  // 顶栏「管理」用它判断本地后台有没有在跑：无鉴权、无副作用，只回一个心跳
  if (url.pathname === "/api/ping") {
    return json(res, 200, {
      ok: true,
      service: "myblog-admin",
      pid: process.pid,
      uptime: Math.round(process.uptime()),
      hugoPort: HUGO_PORT,
    });
  }

  try {
    if (url.pathname.startsWith("/api/")) {
      if (req.method !== "GET" && req.headers["x-admin-token"] !== TOKEN) {
        return json(res, 403, { error: "token 不对，刷新页面重试" });
      }
      return await handleApi(req, res, url);
    }
    return await serveStatic(res, url.pathname);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) log("接口出错：", err);
    return json(res, status, { error: err.message || String(err) });
  }
});

startHugo();

server.listen(PORT, "127.0.0.1", () => {
  log(`后台已启动：http://127.0.0.1:${PORT}`);
  log(`内容目录：${CONTENT}`);
  log(`hugo：${HUGO}`);
  if (argv.includes("--open")) {
    const url = `http://127.0.0.1:${PORT}/`;
    spawn(process.platform === "win32" ? "cmd" : "open", process.platform === "win32" ? ["/c", "start", "", url] : [url], {
      stdio: "ignore",
      detached: true,
    }).unref();
  }
});

const shutdown = () => {
  stopHugo();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

export { nowISO };
