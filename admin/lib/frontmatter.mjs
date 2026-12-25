/**
 * front matter 读写（只处理本站用到的扁平结构）
 * 供 admin 后台和脚本共用，避免两边各写一套。
 */

export function split(text) {
  const normalized = text.replace(/^\uFEFF/, "");
  const m = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(normalized);
  if (!m) return { raw: null, body: normalized, hasFrontMatter: false };
  return { raw: m[1], body: normalized.slice(m[0].length), hasFrontMatter: true };
}

function unquote(s) {
  const t = s.trim();
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
    try {
      return JSON.parse(t);
    } catch {
      return t.slice(1, -1);
    }
  }
  if (t.startsWith("'") && t.endsWith("'") && t.length >= 2) return t.slice(1, -1);
  return t;
}

/** 解析为有序条目：[{ key, value, type }]，type 决定回写时的格式 */
export function parse(raw) {
  const entries = [];
  const lines = raw.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (/^\s/.test(line)) continue; // 嵌套结构本站不用，直接忽略

    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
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
        entries.push({ key, value: arr, type: "array" });
        i = j - 1;
      } else {
        entries.push({ key, value: "", type: "empty" });
      }
      continue;
    }

    if (val.startsWith("[") && val.endsWith("]")) {
      const items = val
        .slice(1, -1)
        .split(",")
        .map((s) => unquote(s.trim()))
        .filter((s) => s !== "");
      entries.push({ key, value: items, type: "array" });
    } else if (val === "true" || val === "false") {
      entries.push({ key, value: val === "true", type: "bool" });
    } else if (/^-?\d+(\.\d+)?$/.test(val)) {
      entries.push({ key, value: Number(val), type: "number" });
    } else {
      entries.push({ key, value: unquote(val), type: "string" });
    }
  }
  return entries;
}

/**
 * 日期时间不加引号：手写的 front matter 一直是 `date: 2026-12-25T09:30:00+08:00`，
 * 统一加引号会让「只改了个标签」的提交里混进一行 date 变化。
 */
const PLAIN_DATETIME = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** 条目回写为 YAML（字符串一律用 JSON 双引号转义，最稳；日期时间除外） */
export function stringify(entries) {
  return entries
    .map(({ key, value, type }) => {
      if (type === "array") {
        const items = (Array.isArray(value) ? value : [value]).map((v) => JSON.stringify(String(v)));
        return `${key}: [${items.join(", ")}]`;
      }
      if (type === "bool") return `${key}: ${value ? "true" : "false"}`;
      if (type === "number") return `${key}: ${value}`;
      if (type === "empty") return `${key}:`;
      const s = String(value ?? "");
      if (PLAIN_DATETIME.test(s)) return `${key}: ${s}`;
      return `${key}: ${JSON.stringify(s)}`;
    })
    .join("\n");
}

export function toObject(entries) {
  const o = {};
  for (const e of entries) o[e.key] = e.value;
  return o;
}

export function get(entries, key, fallback = undefined) {
  const hit = entries.find((e) => e.key === key);
  return hit ? hit.value : fallback;
}

/** 改值；不存在则按 type 追加 */
export function set(entries, key, value, type) {
  const hit = entries.find((e) => e.key === key);
  if (hit) {
    hit.value = value;
    if (type) hit.type = type;
    return entries;
  }
  entries.push({ key, value, type: type || inferType(value) });
  return entries;
}

export function inferType(value) {
  if (Array.isArray(value)) return "array";
  if (typeof value === "boolean") return "bool";
  if (typeof value === "number") return "number";
  if (value === "") return "empty";
  return "string";
}

export function build(raw, body) {
  // 只吃 \n 的话，CRLF 文件保存一次就会多出一个空行
  return `---\n${raw}\n---\n\n${String(body ?? "").replace(/^[\r\n]+/, "")}`;
}
