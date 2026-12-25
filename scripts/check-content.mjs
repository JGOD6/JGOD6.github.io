#!/usr/bin/env node
/**
 * 内容体检：front matter、图片、内部链接、代码围栏。
 *
 * 用法：
 *   node scripts/check-content.mjs                     # 只查 front matter / 图片 / 围栏
 *   node scripts/check-content.mjs --public public      # 额外按构建产物查死链（推荐）
 *   node scripts/check-content.mjs --strict             # 警告也算失败
 *   node scripts/check-content.mjs --assets assets      # 指定图片根目录（默认 assets，同时兼容 static）
 *
 * 退出码：有 error（或 --strict 下有 warning）时为 1。
 */

import fs from "node:fs";
import path from "node:path";

const CWD = process.cwd();

// Hugo 能解析的 front matter 日期格式（JS 的 Date 很宽容，连 2026/12/25 都认，Hugo 不认，所以单独校验）
const HUGO_DATE =
  /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** 接近 Hugo 的 urlize：小写、空白转 -、丢掉标点、保留中日韩文字 */
function urlize(s) {
  return String(s)
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}

function parseArgs(argv) {
  const opts = {
    content: "content",
    staticDir: "static",
    assetDir: "assets",
    publicDir: null,
    strict: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--content") opts.content = argv[++i];
    else if (a === "--static") opts.staticDir = argv[++i];
    else if (a === "--assets") opts.assetDir = argv[++i];
    else if (a === "--public") opts.publicDir = argv[++i];
    else if (a === "--strict") opts.strict = true;
    else if (a === "--help" || a === "-h") {
      console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
      process.exit(0);
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const contentDir = path.resolve(CWD, opts.content);
const staticDir = path.resolve(CWD, opts.staticDir);
const assetDir = path.resolve(CWD, opts.assetDir);
const publicDir = opts.publicDir ? path.resolve(CWD, opts.publicDir) : null;

if (!fs.existsSync(contentDir)) {
  console.error(`找不到内容目录：${contentDir}`);
  process.exit(1);
}

const errors = [];
const warnings = [];
const infos = [];

const rel = (p) => path.relative(CWD, p).replace(/\\/g, "/");
const err = (file, msg) => errors.push(`${rel(file)}: ${msg}`);
const warn = (file, msg) => warnings.push(`${rel(file)}: ${msg}`);
const info = (file, msg) => infos.push(`${rel(file)}: ${msg}`);

/** 递归收集 markdown 文件 */
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.isFile() && entry.name.endsWith(".md")) out.push(p);
  }
  return out;
}

function unquote(s) {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\"/g, '"');
  }
  return t;
}

/** 极简 YAML 解析：只处理本站 front matter 用得到的写法 */
function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!m) return { data: null, body: text, raw: "" };
  const raw = m[1];
  const data = {};
  const lines = raw.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) {
      i++;
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) {
      i++;
      continue;
    }
    const key = kv[1];
    const val = kv[2].trim();

    if (val === "") {
      const arr = [];
      let j = i + 1;
      while (j < lines.length && /^\s*-\s+/.test(lines[j])) {
        arr.push(unquote(lines[j].replace(/^\s*-\s+/, "")));
        j++;
      }
      if (arr.length) {
        data[key] = arr;
        i = j;
        continue;
      }
      let j2 = i + 1;
      while (j2 < lines.length && /^\s{2,}\S/.test(lines[j2])) j2++;
      data[key] = i + 1 < j2 ? "__mapping__" : "";
      i = j2;
      continue;
    }

    if (val.startsWith("[") && val.endsWith("]")) {
      data[key] = val
        .slice(1, -1)
        .split(",")
        .map((s) => unquote(s.trim()))
        .filter((s) => s !== "");
    } else if (val === "true" || val === "false") {
      data[key] = val === "true";
    } else if (/^-?\d+(\.\d+)?$/.test(val)) {
      data[key] = Number(val);
    } else {
      data[key] = unquote(val);
    }
    i++;
  }
  return { data, body: text.slice(m[0].length), raw };
}

/** 去掉围栏代码块，避免把示例链接当成真链接 */
function stripFences(body) {
  const lines = body.split(/\r?\n/);
  const out = [];
  let fence = null;
  for (const line of lines) {
    const t = line.trimStart();
    const m = /^(`{3,}|~{3,})/.exec(t);
    if (m) {
      if (!fence) fence = m[1][0];
      else if (m[1][0] === fence) fence = null;
      out.push("");
      continue;
    }
    out.push(fence ? "" : line);
  }
  return out.join("\n");
}

function fencesBalanced(body) {
  let fence = null;
  let openedAt = 0;
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{3,}|~{3,})/.exec(lines[i].trimStart());
    if (!m) continue;
    if (!fence) {
      fence = m[1][0];
      openedAt = i + 1;
    } else if (m[1][0] === fence) {
      fence = null;
    }
  }
  return fence ? { ok: false, openedAt } : { ok: true };
}

const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp|avif|ico|bmp)$/i;
const LINK_EXT = /\.(pdf|zip|xml|txt|json|md)$/i;

function decodeTarget(t) {
  try {
    return decodeURIComponent(t);
  } catch {
    return t;
  }
}

const files = walk(contentDir);
const topDirs = fs
  .readdirSync(contentDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

let linkChecked = 0;
let linkSkipped = 0;
let draftCount = 0;

// 输出路径 → 源文件，用来抓「两个文件最终落在同一个 URL」这种静默覆盖
const outputPaths = new Map();
// 标签归一化后的写法，用来抓 "Hugo" / "hugo" 并存
const tagSpellings = new Map();

for (const file of files) {
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const { data, body } = parseFrontMatter(text);

  if (!data) {
    err(file, "缺少 front matter（文件开头应是 --- ... ---）");
    continue;
  }

  // 分区页（_index.md）和功能页（写了 layout 的搜索页/时间线页）不需要 date、draft、categories
  const isSectionPage = path.basename(file) === "_index.md";
  const isUtilityPage = typeof data.layout === "string" && data.layout !== "";

  // ---- front matter ----
  if (!data.title || String(data.title).trim() === "") err(file, "缺 title");
  if (!isSectionPage && !isUtilityPage) {
    if (!data.date) err(file, "缺 date");
    else if (!HUGO_DATE.test(String(data.date))) {
      // 必须按 Hugo 的格式校验：JS 的 Date 很宽容，本地过得去、Actions 构建就可能失败。
      err(
        file,
        `date 格式 Hugo 不接受：${data.date}（写成 2026-12-25 或 2026-12-25T20:38:00+08:00）`,
      );
    } else if (Number.isNaN(new Date(data.date).getTime())) {
      err(file, `date 无法解析：${data.date}（建议 2026-12-25T10:00:00+08:00）`);
    } else if (data.draft !== true) {
      const diff = new Date(data.date).getTime() - Date.now();
      if (diff > 30 * 24 * 3600 * 1000) {
        warn(file, `date 在未来一个月以上（${data.date}），确认不是写错年份`);
      }
    }

    if (data.draft !== undefined && typeof data.draft !== "boolean") {
      err(file, `draft 只能是 true/false，当前是 ${JSON.stringify(data.draft)}`);
    }
  }
  if (data.draft === true) draftCount++;

  if (data.categories !== undefined && !isSectionPage && !isUtilityPage) {
    if (!Array.isArray(data.categories)) err(file, "categories 应写成数组，如 [\"学习\"]");
    else {
      for (const c of data.categories) {
        if (!topDirs.includes(c)) {
          warn(file, `categories 里的「${c}」不对应 content 下的任何分区（现有：${topDirs.join(" / ")}）`);
        }
      }
      // 徽章和面包屑都按 categories 显示，它必须指向文章实际所在的顶层分区，
      // 否则会出现「URL 在 /学习/数学/，卡片上却写着 工具」
      const topDir = rel(file).split("/")[1];
      if (data.categories.length === 1 && topDir && data.categories[0] !== topDir) {
        warn(
          file,
          `categories 是「${data.categories[0]}」，但文件在 content/${topDir}/ 下，两者不一致（列表页徽章会和 URL 打架）`,
        );
      }
    }
  } else if (!isSectionPage && !isUtilityPage) {
    info(file, "没写 categories，列表页不会显示分区徽章");
  }

  if (data.tags !== undefined && !Array.isArray(data.tags)) {
    err(file, "tags 应写成数组，如 [\"Hugo\", \"建站\"]");
  } else if (Array.isArray(data.tags)) {
    const seen = new Set();
    for (const t of data.tags) {
      const key = urlize(t);
      if (!key) {
        warn(file, `tags 里的「${t}」归一化后是空的，生成不出标签页`);
        continue;
      }
      if (seen.has(key)) warn(file, `tags 里「${t}」重复（归一化后都是 ${key}）`);
      seen.add(key);
      const prev = tagSpellings.get(key);
      if (prev && prev !== t) {
        warn(file, `标签「${t}」与其它文章的「${prev}」会合并成同一个标签页（大小写/空格不同）`);
      } else if (!prev) {
        tagSpellings.set(key, t);
      }
    }
  }

  // 输出路径冲突：同目录两个文件，slug 或文件名归一化后相同 → Hugo 用后构建的覆盖前一个
  if (!isSectionPage && !isUtilityPage) {
    const dir = path.posix.dirname(rel(file)); // content/学习/数学
    const slug = typeof data.slug === "string" && data.slug.trim() ? data.slug : null;
    const base = slug ? urlize(slug) : urlize(path.basename(file, ".md"));
    const out = `${dir}/${base}`;
    if (outputPaths.has(out)) {
      err(file, `输出路径与 ${outputPaths.get(out)} 撞车（都指向 ${out}/），后构建的会覆盖它`);
    } else {
      outputPaths.set(out, rel(file));
    }
    if (slug && urlize(path.basename(file, ".md")) !== base) {
      info(file, `用了 slug: ${slug}，线上地址是 …/${base}/（文件名不影响 URL）`);
    }
  }

  if (data.summary !== undefined && String(data.summary).length > 110) {
    warn(file, `summary 有 ${String(data.summary).length} 字，列表页大约只显示到 60 字，建议精简`);
  }

  // ---- 正文 ----
  const fence = fencesBalanced(body);
  if (!fence.ok) err(file, `代码围栏没有闭合（第 ${fence.openedAt} 行开了没关）`);

  if (/^#\s+/m.test(body)) {
    warn(file, "正文里出现了 H1（# 开头），主题已经渲染了标题，建议从 ## 开始");
  }

  const stripped = stripFences(body);

  // 图片
  for (const m of stripped.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const alt = m[1].trim();
    const target = decodeTarget(m[2]);
    if (!alt) info(file, `图片缺 alt 文字：${m[2]}（读屏软件会念成「图片」）`);
    if (/^(https?:)?\/\//.test(target) || target.startsWith("data:")) continue;
    const clean = target.split("#")[0].split("?")[0];
    if (clean.startsWith("/")) {
      const rel0 = clean.replace(/^\//, "");
      // 图片可以放 assets/（会被 Hugo 处理成 WebP）或 static/（原样发布）
      const candidates = [path.join(assetDir, rel0), path.join(staticDir, rel0)];
      if (!candidates.some((p) => fs.existsSync(p))) {
        err(file, `图片不存在：${clean}（应放在 ${rel(assetDir)}${clean} 或 ${rel(staticDir)}${clean}）`);
      }
    } else {
      warn(file, `图片用了相对路径：${clean}，建议改成 /images/... 绝对路径`);
    }
  }

  // 内部链接
  for (const m of stripped.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = decodeTarget(m[1]);
    if (/^(https?:|mailto:|tel:|\/\/)/.test(target) || target.startsWith("#")) continue;
    const clean = target.split("#")[0].split("?")[0];
    if (!clean) continue;

    if (!clean.startsWith("/")) {
      warn(file, `链接用了相对路径：${clean}，建议改成以 / 开头`);
      continue;
    }
    if (!publicDir) {
      linkSkipped++;
      continue;
    }
    linkChecked++;
    const bare = clean.replace(/^\//, "");
    const candidates = [
      path.join(publicDir, bare),
      path.join(publicDir, bare, "index.html"),
      path.join(publicDir, `${bare}.html`),
      path.join(publicDir, bare, "index.md"), // 导出的 Markdown 副本
    ];
    if (!candidates.some((p) => fs.existsSync(p))) {
      err(file, `死链：${clean}（public/ 里没有对应页面，检查文章是否改过 slug 或还处于 draft）`);
    }
  }
}

// ---- 汇总 ----
const shown = (arr, label) => {
  for (const line of arr) console.log(`${label} ${line}`);
};
shown(errors, "✗");
shown(warnings, "!");
if (infos.length) shown(infos, "·");

const pages = files.length;
console.log(
  `\n共 ${pages} 个文件｜错误 ${errors.length}｜警告 ${warnings.length}｜草稿 ${draftCount}` +
    (publicDir ? `｜链接检查 ${linkChecked} 条` : `｜链接检查未执行（加 --public public 开启，跳过 ${linkSkipped} 条）`)
);

const failed = errors.length > 0 || (opts.strict && warnings.length > 0);
if (failed) {
  console.log(opts.strict && errors.length === 0 ? "\n--strict：警告被当作失败" : "\n体检没通过");
  process.exit(1);
}
console.log("体检通过");
