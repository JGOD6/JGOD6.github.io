const TOKEN = document.querySelector('meta[name="admin-token"]').content;

const $ = (id) => document.getElementById(id);
const el = {
  gitMeta: $("gitMeta"),
  postList: $("postList"),
  search: $("search"),
  btnNew: $("btnNew"),
  btnSave: $("btnSave"),
  btnDelete: $("btnDelete"),
  btnPreview: $("btnPreview"),
  btnReloadPreview: $("btnReloadPreview"),
  btnBuild: $("btnBuild"),
  btnPublish: $("btnPublish"),
  dirtyDot: $("dirtyDot"),
  tabs: $("tabs"),
  viewArticle: $("viewArticle"),
  viewSource: $("viewSource"),
  sourceHint: $("sourceHint"),
  fTitle: $("fTitle"),
  fDate: $("fDate"),
  fTags: $("fTags"),
  fSummary: $("fSummary"),
  fDraft: $("fDraft"),
  fMermaid: $("fMermaid"),
  fHideExport: $("fHideExport"),
  fCategories: $("fCategories"),
  fBody: $("fBody"),
  fRaw: $("fRaw"),
  mdToolbar: $("mdToolbar"),
  wordCount: $("wordCount"),
  preview: $("preview"),
  previewLabel: $("previewLabel"),
  previewOpen: $("previewOpen"),
  console: $("console"),
  consoleTitle: $("consoleTitle"),
  consoleBody: $("consoleBody"),
  btnCloseConsole: $("btnCloseConsole"),
  filePicker: $("filePicker"),
  newDialog: $("newDialog"),
  newSection: $("newSection"),
  newTitle: $("newTitle"),
  btnCreate: $("btnCreate"),
  btnNewSection: $("btnNewSection"),
  btnGoNewSection: $("btnGoNewSection"),
  sectionDialog: $("sectionDialog"),
  secParent: $("secParent"),
  secName: $("secName"),
  secSummary: $("secSummary"),
  secPages: $("secPages"),
  btnCreateSection: $("btnCreateSection"),
};

const state = {
  posts: [],
  current: null, // { path, kind, entries, body, text, previewUrl }
  sections: [],
  hugoPort: 1414,
  git: null,
  dirty: false,
  mode: "article", // article | source
};

/* ---------------- 请求 ---------------- */

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status} ${res.statusText}`);
  return data;
}

/* ---------------- 提示 ---------------- */

function toast(message, kind = "ok") {
  el.gitMeta.textContent = message;
  el.gitMeta.style.color = kind === "error" ? "var(--danger)" : "";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(renderGitMeta, 4000);
}function showConsole(title, text) {
  el.console.classList.remove("hidden");
  el.consoleTitle.textContent = title;
  el.consoleBody.textContent = text || "(无输出)";
  el.consoleBody.scrollTop = 0;
}

/* ---------------- 列表 ---------------- */

function sectionsFromPosts(posts) {
  return posts
    .filter((p) => p.kind === "section")
    .map((p) => {
      const path = String(p.section || "");
      const trail = path ? path.split("/") : [p.title];
      return { path: trail.join("/"), title: p.title, trail, depth: trail.length };
    })
    .sort((a, b) => a.path.localeCompare(b.path, "zh"));
}

function renderGitMeta() {
  const g = state.git || {};
  const changed = (g.changes || []).length;
  el.gitMeta.textContent = `${g.branch || "?"} · ${changed ? `${changed} 个文件待提交` : "工作区干净"}${
    g.ahead ? ` · 领先远端 ${g.ahead}` : ""
  }`;
  el.gitMeta.style.color = changed ? "var(--warn)" : "";
}

async function loadPosts({ keepSelection = true } = {}) {
  const data = await api("/api/posts");
  state.posts = data.posts;
  state.hugoPort = data.hugoPort || state.hugoPort;
  state.git = data.git;
  state.sections = sectionsFromPosts(data.posts);
  renderGitMeta();
  renderList();
  if (!keepSelection && state.current) {
    const still = state.posts.find((p) => p.path === state.current.path);
    if (!still) clearEditor();
  }
}

function renderList() {
  const q = el.search.value.trim().toLowerCase();
  const groups = [
    { key: "article", label: `文章 ${state.posts.filter((p) => p.kind === "article").length}` },
    { key: "section", label: "分区页" },
    { key: "utility", label: "功能页" },
  ];

  el.postList.innerHTML = "";
  for (const g of groups) {
    const items = state.posts.filter((p) => {
      if (p.kind !== g.key) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q) ||
        p.tags.join(",").toLowerCase().includes(q)
      );
    });
    if (!items.length) continue;

    const title = document.createElement("div");
    title.className = "group-title";
    title.textContent = g.label;
    el.postList.appendChild(title);

    for (const p of items) {
      const row = document.createElement("div");
      row.className = "post-item" + (state.current?.path === p.path ? " active" : "");
      row.innerHTML = `
        <div class="t">${escapeHtml(p.title)}${p.draft ? '<span class="badge draft">草稿</span>' : ""}</div>
        <div class="m">${escapeHtml(p.date ? p.date.slice(0, 10) : "无日期")} · ${p.words} 字${
        trailText(p) ? " · " + escapeHtml(trailText(p)) : ""
      }</div>`;
      row.addEventListener("click", () => openPost(p.path));
      el.postList.appendChild(row);
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/** 文章所属分区层级文字：学习 / 数学 */
function trailText(p) {
  const section = String(p.section || "").trim();
  if (section) return section.split("/").join(" / ");
  return (p.categories || []).join(" / ");
}

/* ---------------- 打开 / 保存 ---------------- */

async function openPost(path) {
  if (state.dirty && !confirm("当前文章有未保存改动，确定切换？")) return;
  const data = await api(`/api/file?path=${encodeURIComponent(path)}`);
  state.current = data;
  fillEditor(data);
  state.dirty = false;
  updateDirty();
  renderList();
}

function fillEditor(data) {
  el.fTitle.value = valueOf(data.entries, "title") ?? "";
  const rawDate = String(valueOf(data.entries, "date") ?? "");
  el.fDate.value = rawDate.slice(0, 19);
  el.fDate.dataset.offset = (/([+-]\d{2}:\d{2})$/.exec(rawDate) || [, "+08:00"])[1];
  el.fTags.value = (valueOf(data.entries, "tags") || []).join(", ");
  el.fSummary.value = valueOf(data.entries, "summary") ?? "";
  el.fDraft.checked = valueOf(data.entries, "draft") === true;
  el.fMermaid.checked = valueOf(data.entries, "mermaid") === true;
  el.fHideExport.checked = valueOf(data.entries, "hideExport") === true;

  const cats = valueOf(data.entries, "categories") || [];
  renderCategories(cats);

  el.fBody.value = data.body.replace(/^\n+/, "");
  el.fRaw.value = data.text;
  updateWordCount();

  const isArticle = data.kind === "article";
  setMode(isArticle ? "article" : "source");
  el.sourceHint.textContent = isArticle
    ? "整篇源码（含 front matter）。这里的改动会直接覆盖文件，保存后表单会重新加载。"
    : "分区页 / 功能页用源码模式编辑，改动整篇生效。";

  el.previewLabel.textContent = data.previewUrl || "预览";
  el.previewOpen.href = previewBase() + (data.previewUrl || "/");
  reloadPreview();
}

function valueOf(entries, key) {
  const hit = (entries || []).find((e) => e.key === key);
  return hit ? hit.value : undefined;
}

function renderCategories(selected) {
  // 只给顶层分区做分类 chip：子分区（学习/数学）靠目录层级表达，不再重复塞进 categories
  const topLevel = state.sections.filter((s) => s.depth === 1).map((s) => s.title);
  const all = [...new Set([...topLevel, ...selected])];
  el.fCategories.innerHTML = "";
  for (const name of all) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip" + (selected.includes(name) ? " on" : "");
    chip.textContent = name;
    chip.addEventListener("click", () => {
      chip.classList.toggle("on");
      markDirty();
    });
    el.fCategories.appendChild(chip);
  }
}

function selectedCategories() {
  return [...el.fCategories.querySelectorAll(".chip.on")].map((c) => c.textContent);
}

function collectEntries() {
  const entries = JSON.parse(JSON.stringify(state.current.entries || []));
  const setOrDrop = (key, value, type, dropWhen) => {
    const idx = entries.findIndex((e) => e.key === key);
    if (dropWhen) {
      if (idx >= 0) entries.splice(idx, 1);
      return;
    }
    if (idx >= 0) entries[idx] = { key, value, type };
    else entries.push({ key, value, type });
  };

  const dateValue = el.fDate.value
    ? `${el.fDate.value}${el.fDate.dataset.offset || "+08:00"}`
    : "";

  setOrDrop("title", el.fTitle.value.trim(), "string", !el.fTitle.value.trim());
  setOrDrop("date", dateValue, "string", !dateValue);
  setOrDrop("draft", el.fDraft.checked, "bool", !el.fDraft.checked);
  setOrDrop("categories", selectedCategories(), "array", !selectedCategories().length);
  const tags = el.fTags.value.split(/[,，]/).map((t) => t.trim()).filter(Boolean);
  setOrDrop("tags", tags, "array", !tags.length);
  setOrDrop("summary", el.fSummary.value.trim(), "string", !el.fSummary.value.trim());
  setOrDrop("mermaid", true, "bool", !el.fMermaid.checked);
  setOrDrop("hideExport", true, "bool", !el.fHideExport.checked);

  return entries;
}

async function save() {
  if (!state.current) return toast("先选一篇文章", "error");

  try {
    if (state.mode === "source") {
      await api("/api/file/raw", { method: "POST", body: { path: state.current.path, text: el.fRaw.value } });
    } else {
      const entries = collectEntries();
      const data = await api("/api/file", {
        method: "POST",
        body: { path: state.current.path, entries, body: el.fBody.value },
      });
      state.current.entries = entries;
      state.current.previewUrl = data.previewUrl;
    }
    state.dirty = false;
    updateDirty();
    toast("已保存");
    await loadPosts();
    const fresh = await api(`/api/file?path=${encodeURIComponent(state.current.path)}`);
    state.current = fresh;
    if (state.mode !== "source") {
      el.fTitle.value = valueOf(fresh.entries, "title") ?? el.fTitle.value;
      el.fBody.value = fresh.body.replace(/^\n+/, "");
    }
    el.previewLabel.textContent = fresh.previewUrl || "预览";
    el.previewOpen.href = previewBase() + (fresh.previewUrl || "/");
    setTimeout(reloadPreview, 500);
  } catch (e) {
    toast(`保存失败：${e.message}`, "error");
  }
}

function markDirty() {
  state.dirty = true;
  updateDirty();
}

function updateDirty() {
  el.dirtyDot.classList.toggle("on", state.dirty);
}

function clearEditor() {
  state.current = null;
  el.fTitle.value = "";
  el.fTags.value = "";
  el.fSummary.value = "";
  el.fBody.value = "";
  el.fRaw.value = "";
  el.preview.src = "about:blank";
  renderList();
}

/* ---------------- 预览 ---------------- */

function previewBase() {
  return `http://127.0.0.1:${state.hugoPort}`;
}

function reloadPreview() {
  if (!state.current?.previewUrl) return;
  el.preview.src = `${previewBase()}${state.current.previewUrl}?t=${Date.now()}`;
}

/* ---------------- 模式切换 ---------------- */

function setMode(mode) {
  state.mode = mode;
  el.viewArticle.classList.toggle("hidden", mode !== "article");
  el.viewSource.classList.toggle("hidden", mode !== "source");
  for (const btn of el.tabs.querySelectorAll(".tab")) {
    btn.classList.toggle("active", btn.dataset.tab === mode);
  }
}

/* ---------------- 新建 / 删除 ---------------- */

function openNewDialog() {
  el.newSection.innerHTML = state.sections
    .map((s) => {
      const indent = s.depth > 1 ? "　".repeat(s.depth - 1) + "› " : "";
      return `<option value="${escapeHtml(s.path)}">${escapeHtml(indent + s.title)}</option>`;
    })
    .join("");
  el.newTitle.value = "";
  el.newDialog.showModal();
  el.newTitle.focus();
}

async function createPost() {
  const section = el.newSection.value;
  const title = el.newTitle.value.trim();
  if (!section || !title) {
    toast("分区和标题都要填", "error");
    return;
  }
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const local = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(
    now.getMinutes()
  )}:${pad(now.getSeconds())}`;
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  const dateValue = `${local}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;

  const entries = [
    { key: "title", value: title, type: "string" },
    { key: "date", value: dateValue, type: "string" },
    { key: "draft", value: true, type: "bool" },
    { key: "categories", value: [section.split("/")[0]], type: "array" },
    { key: "tags", value: [], type: "array" },
  ];

  try {
    const data = await api("/api/file", { method: "POST", body: { section, entries, body: "" } });
    await loadPosts();
    await openPost(data.path);
    toast(`已创建 ${data.path}`);
    el.fTitle.focus();
  } catch (e) {
    toast(`创建失败：${e.message}`, "error");
  }
}

/* ---------------- 新建分区 / 子分区 ---------------- */

function openSectionDialog(presetParent = "") {
  const options = [`<option value="">（顶层：新分区）</option>`].concat(
    state.sections.map((s) => {
      const indent = s.depth > 1 ? "　".repeat(s.depth - 1) + "› " : "";
      return `<option value="${escapeHtml(s.path)}">${escapeHtml(indent + s.title)}</option>`;
    })
  );
  el.secParent.innerHTML = options.join("");
  const hit = state.sections.find((s) => s.path === presetParent);
  el.secParent.value = hit ? presetParent : "";
  el.secName.value = "";
  el.secSummary.value = "";
  el.secPages.checked = true;
  el.sectionDialog.showModal();
  el.secName.focus();
}

async function createSection() {
  const name = el.secName.value.trim();
  const parent = el.secParent.value;
  if (!name) {
    toast("分区名不能为空", "error");
    return;
  }
  el.btnCreateSection.disabled = true;
  try {
    const data = await api("/api/section", {
      method: "POST",
      body: { parent, name, summary: el.secSummary.value.trim(), pages: el.secPages.checked },
    });
    await loadPosts();
    let msg = `已新建分区 ${data.label}（${data.path}）`;
    if (data.pages?.ok && !data.pages.skipped) msg += "，.pages.yml 已同步";
    else if (data.pages?.ok && data.pages.skipped) msg += "，.pages.yml 里已存在";
    else if (data.pages?.reason) msg += `；但 .pages.yml 没改：${data.pages.reason}`;
    toast(msg);
  } catch (e) {
    toast(`创建失败：${e.message}`, "error");
  } finally {
    el.btnCreateSection.disabled = false;
  }
}

async function trashCurrent() {
  if (!state.current) return;
  if (!confirm(`把「${state.current.path}」移入 .trash/ ？\n（不是删除，文件还在 .trash 里，可以手动捞回来）`)) return;
  try {
    const data = await api("/api/trash", { method: "POST", body: { path: state.current.path } });
    toast(`已移入 ${data.trashedTo}`);
    clearEditor();
    state.dirty = false;
    updateDirty();
    await loadPosts({ keepSelection: false });
  } catch (e) {
    toast(`操作失败：${e.message}`, "error");
  }
}

/* ---------------- 构建 / 发布 ---------------- */

async function build() {
  el.btnBuild.disabled = true;
  showConsole("构建中…", "hugo --gc --minify\nnode scripts/check-content.mjs --public public\n");
  try {
    const data = await api("/api/build", { method: "POST", body: {} });
    const text = data.steps
      .map((s) => `$ ${s.name}\n${s.output || "(无输出)"}\n→ ${s.ok ? "通过" : "失败"}`)
      .join("\n\n");
    showConsole(data.ok ? "构建 + 体检通过" : "构建 / 体检失败", text);
    toast(data.ok ? "构建 + 体检通过" : "构建或体检失败，看下方输出", data.ok ? "ok" : "error");
  } catch (e) {
    showConsole("构建失败", e.message);
  } finally {
    el.btnBuild.disabled = false;
  }
}

async function publish() {
  if (state.dirty && !confirm("还有未保存的改动，先保存再发布？点确定先去保存。")) {
    return;
  }
  if (state.dirty) {
    await save();
  }
  const message = prompt("提交信息", "更新文章");
  if (message === null) return;

  el.btnPublish.disabled = true;
  showConsole("发布中…", "git add -A → git commit → git push\n");
  try {
    const data = await api("/api/publish", { method: "POST", body: { message } });
    if (data.skipped) {
      showConsole("没有改动", data.output);
      toast("没有需要提交的改动");
    } else {
      const text = data.steps.map((s) => `$ ${s.name}\n${s.output || "(无输出)"}\n→ ${s.ok ? "成功" : "失败"}`).join("\n\n");
      showConsole(data.ok ? "已推送，等 Actions 构建" : "发布失败", text);
      toast(data.ok ? "已推送" : "发布失败", data.ok ? "ok" : "error");
    }
    await loadPosts();
  } catch (e) {
    showConsole("发布失败", e.message);
    toast(`发布失败：${e.message}`, "error");
  } finally {
    el.btnPublish.disabled = false;
  }
}

/* ---------------- Markdown 工具 ---------------- */

function insertAtCursor(textarea, before, after = "", placeholder = "") {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selected = textarea.value.slice(start, end) || placeholder;
  textarea.value = textarea.value.slice(0, start) + before + selected + after + textarea.value.slice(end);
  textarea.selectionStart = start + before.length;
  textarea.selectionEnd = start + before.length + selected.length;
  textarea.focus();
  markDirty();
  updateWordCount();
}

function handleToolbar(kind) {
  const body = el.fBody;
  switch (kind) {
    case "h2":
      return insertAtCursor(body, "\n## ", "\n", "小标题");
    case "bold":
      return insertAtCursor(body, "**", "**", "加粗文字");
    case "italic":
      return insertAtCursor(body, "*", "*", "斜体文字");
    case "inlineCode":
      return insertAtCursor(body, "`", "`", "代码");
    case "link":
      return insertAtCursor(body, "[", "](/学习/数学/)", "链接文字");
    case "code":
      return insertAtCursor(body, "\n```js\n", "\n```\n", "code();");
    case "math":
      return insertAtCursor(body, "\n$$\n", "\n$$\n", "\\lim_{x\\to0}\\frac{\\sin x}{x}=1");
    case "table":
      return insertAtCursor(
        body,
        "\n| 列 A | 列 B |\n| :--- | :--- |\n| ",
        " |  |\n",
        "内容"
      );
    case "quote":
      return insertAtCursor(body, "\n> ", "\n", "引用");
    case "ul":
      return insertAtCursor(body, "\n- ", "\n", "列表项");
    case "image":
      el.filePicker.click();
      return;
  }
}

function updateWordCount() {
  const text = el.fBody.value.replace(/\s/g, "");
  const chars = text.length;
  el.wordCount.textContent = `${chars} 字 · 约 ${Math.max(1, Math.round(chars / 400))} 分钟`;
}

async function onPickImage(file) {
  if (!file) return;
  const dataUrl = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
  try {
    const data = await api("/api/upload", { method: "POST", body: { filename: file.name, dataUrl } });
    const alt = file.name.replace(/\.[^.]+$/, "");
    insertAtCursor(el.fBody, `\n![${alt}](`, ")\n", data.url);
    toast(`已上传 ${data.url}（${Math.round(data.bytes / 1024)} KB）`);
  } catch (e) {
    toast(`上传失败：${e.message}`, "error");
  }
}

/* ---------------- 事件绑定 ---------------- */

el.search.addEventListener("input", renderList);
el.btnNew.addEventListener("click", openNewDialog);
el.btnNewSection.addEventListener("click", () => openSectionDialog());
el.btnGoNewSection.addEventListener("click", () => {
  const parent = el.newSection.value.includes("/") ? el.newSection.value.split("/")[0] : "";
  el.newDialog.close("cancel");
  openSectionDialog(parent);
});
el.btnCreateSection.addEventListener("click", (e) => {
  e.preventDefault();
  el.sectionDialog.close("ok");
  createSection();
});
el.btnCreate.addEventListener("click", (e) => {
  e.preventDefault();
  el.newDialog.close("ok");
  createPost();
});
el.btnSave.addEventListener("click", save);
el.btnDelete.addEventListener("click", trashCurrent);
el.btnBuild.addEventListener("click", build);
el.btnPublish.addEventListener("click", publish);
el.btnPreview.addEventListener("click", reloadPreview);
el.btnReloadPreview.addEventListener("click", reloadPreview);
el.btnCloseConsole.addEventListener("click", () => el.console.classList.add("hidden"));

el.tabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (btn) setMode(btn.dataset.tab);
});

el.mdToolbar.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (btn) handleToolbar(btn.dataset.md);
});

el.filePicker.addEventListener("change", (e) => {
  onPickImage(e.target.files[0]);
  e.target.value = "";
});

for (const input of [el.fTitle, el.fDate, el.fTags, el.fSummary, el.fBody, el.fRaw]) {
  input.addEventListener("input", () => {
    markDirty();
    if (input === el.fBody) updateWordCount();
  });
}
for (const box of [el.fDraft, el.fMermaid, el.fHideExport]) {
  box.addEventListener("change", markDirty);
}

document.addEventListener("keydown", (e) => {
  const meta = e.ctrlKey || e.metaKey;
  if (meta && e.key.toLowerCase() === "s") {
    e.preventDefault();
    save();
  }
  if (meta && e.key === "Enter") {
    e.preventDefault();
    build();
  }
});

window.addEventListener("beforeunload", (e) => {
  if (state.dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});

/* ---------------- 启动 ---------------- */

(async function init() {
  try {
    await loadPosts({ keepSelection: false });
    const first = state.posts.find((p) => p.kind === "article");
    if (first) await openPost(first.path);
  } catch (e) {
    toast(`启动失败：${e.message}`, "error");
  }
})();
