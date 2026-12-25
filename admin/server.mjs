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
      const text = fm.build(raw, markdown || "");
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
      const dest = path.join(TRASH, stamp, path.relative(CONTENT, abs));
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
