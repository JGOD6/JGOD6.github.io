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
  btnWorkbench: $("btnWorkbench"),
  workbench: $("workbench"),
  sheetTabs: $("sheetTabs"),
  sheetHint: $("sheetHint"),
  btnCloseSheet: $("btnCloseSheet"),
  sheetOverview: $("sheetOverview"),
  sheetMedia: $("sheetMedia"),
  sheetDiff: $("sheetDiff"),
  sheetTags: $("sheetTags"),
  sheetTrash: $("sheetTrash"),
  sheetSections: $("sheetSections"),
  sectionList: $("sectionList"),
  sectionMeta: $("sectionMeta"),
  btnSectionNew: $("btnSectionNew"),
  btnSectionRefresh: $("btnSectionRefresh"),
  tagSearch: $("tagSearch"),
  tagList: $("tagList"),
  tagMeta: $("tagMeta"),
  trashList: $("trashList"),
  trashMeta: $("trashMeta"),
  btnTrashRefresh: $("btnTrashRefresh"),
  mediaSearch: $("mediaSearch"),
  mediaGrid: $("mediaGrid"),
  mediaMeta: $("mediaMeta"),
  btnMediaUpload: $("btnMediaUpload"),
  mediaPicker: $("mediaPicker"),
  filterSection: $("filterSection"),
  batchBar: $("batchBar"),
  batchCount: $("batchCount"),
  listFilters: document.querySelector(".list-filters"),
};

const state = {
  posts: [],
  current: null, // { path, kind, entries, body, text, previewUrl }
  sections: [],
  hugoPort: 1414,
  git: null,
  dirty: false,
  mode: "article", // article | source
  filter: "all", // all | published | draft
  filterSection: "",
  selected: new Set(), // 批量操作勾选的 path
  sheet: "overview",
  media: [],
  mediaQuery: "",
  tags: [],
  tagQuery: "",
  trash: [],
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

  // 选中的文件可能已经被删掉，剔掉不存在的，否则批量操作会到处报错
  const alive = new Set(state.posts.map((p) => p.path));
  for (const p of [...state.selected]) if (!alive.has(p)) state.selected.delete(p);

  renderGitMeta();
  renderSectionFilter();
  renderList();
  renderBatchBar();
  if (!keepSelection && state.current) {
    const still = state.posts.find((p) => p.path === state.current.path);
    if (!still) clearEditor();
  }
}

function renderList() {
  const q = el.search.value.trim().toLowerCase();

  const hit = (p) => {
    if (q) {
      const hay = `${p.title} ${p.path} ${p.tags.join(",")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (p.kind === "article") {
      if (state.filter === "draft" && !p.draft) return false;
      if (state.filter === "published" && p.draft) return false;
      if (state.filterSection && p.section !== state.filterSection) return false;
    }
    return true;
  };

  const groups = [
    { key: "article", label: `文章 ${state.posts.filter((p) => p.kind === "article").length}` },
    { key: "section", label: "分区页" },
    { key: "utility", label: "功能页" },
  ];

  el.postList.innerHTML = "";
  for (const g of groups) {
    const items = state.posts.filter((p) => p.kind === g.key && hit(p));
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

      if (p.kind === "article") {
        const pick = document.createElement("label");
        pick.className = "pick";
        pick.title = "选中以便批量操作";
        pick.innerHTML = `<input type="checkbox"${state.selected.has(p.path) ? " checked" : ""}>`;
        pick.querySelector("input").addEventListener("change", (e) => {
          if (e.target.checked) state.selected.add(p.path);
          else state.selected.delete(p.path);
          renderBatchBar();
        });
        row.appendChild(pick);
      }

      row.addEventListener("click", (e) => {
        if (e.target.closest(".pick")) return;
        openPost(p.path);
      });
      el.postList.appendChild(row);
    }
  }
}

function renderBatchBar() {
  const n = state.selected.size;
  el.batchBar.classList.toggle("hidden", n === 0);
  el.batchCount.textContent = `已选 ${n} 篇`;
}

function renderSectionFilter() {
  const cur = state.filterSection;
  el.filterSection.innerHTML =
    `<option value="">全部分区</option>` +
    state.sections
      .map((s) => {
        const indent = s.depth > 1 ? "　".repeat(s.depth - 1) + "› " : "";
        return `<option value="${escapeHtml(s.path)}">${escapeHtml(indent + s.title)}</option>`;
      })
      .join("");
  el.filterSection.value = cur;
}

async function runBatch(action) {
  const paths = [...state.selected];
  if (!paths.length) return;

  let value = "";
  if (action === "addTag") {
    value = (prompt("给选中的文章加上标签（已有的不重复）", "") || "").trim();
    if (!value) return;
  }
  if (action === "trash" && !confirm(`把选中的 ${paths.length} 篇移入 .trash/ ？\n（不是彻底删除，还能手动捞回来）`)) return;
  if (action === "publish" && !confirm(`把选中的 ${paths.length} 篇标记为已发布？\n日期为空或写在未来的会改成现在。`)) return;

  try {
    const data = await api("/api/batch", { method: "POST", body: { paths, action, value } });
    const bad = data.results.filter((r) => !r.ok);
    const good = data.results.length - bad.length;
    toast(bad.length ? `完成 ${good} 篇，${bad.length} 篇失败：${bad[0].reason}` : `已处理 ${good} 篇`, bad.length ? "error" : "ok");

    state.selected.clear();
    renderBatchBar();
    await loadPosts({ keepSelection: false });

    // 当前打开的文章被批量改过，表单里是旧值，直接重载
    if (state.current && paths.includes(state.current.path)) {
      const still = state.posts.find((p) => p.path === state.current.path);
      if (!still) clearEditor();
      else await openPostAfterBatch(state.current.path);
    }
  } catch (e) {
    toast(`批量操作失败：${e.message}`, "error");
  }
}

/** 批量改完重载当前文章：绕开「有未保存改动」的确认框，因为这次改动是用户自己发起的 */
async function openPostAfterBatch(path) {
  const data = await api(`/api/file?path=${encodeURIComponent(path)}`);
  state.current = data;
  state.dirty = false;
  updateDirty();
  fillEditor(data);
  renderList();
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

/* ---------------- 工作台：概览 / 图片库 / 待发布改动 ---------------- */

const fmtSize = (b) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

const fmtWhen = (ms) => {
  const diff = Date.now() - ms;
  if (diff < 3600e3) return `${Math.max(1, Math.round(diff / 60e3))} 分钟前`;
  if (diff < 86400e3) return `${Math.round(diff / 3600e3)} 小时前`;
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

function openWorkbench(tab = "overview") {
  if (!el.workbench.open) el.workbench.showModal();
  switchSheet(tab);
}

function switchSheet(tab) {
  state.sheet = tab;
  for (const b of el.sheetTabs.querySelectorAll(".tab")) b.classList.toggle("active", b.dataset.sheet === tab);
  el.sheetOverview.classList.toggle("hidden", tab !== "overview");
  el.sheetMedia.classList.toggle("hidden", tab !== "media");
  el.sheetDiff.classList.toggle("hidden", tab !== "diff");
  el.sheetTags.classList.toggle("hidden", tab !== "tags");
  el.sheetTrash.classList.toggle("hidden", tab !== "trash");
  el.sheetSections.classList.toggle("hidden", tab !== "sections");
  el.sheetHint.textContent = "";
  if (tab === "overview") loadOverview();
  if (tab === "media") loadMedia();
  if (tab === "diff") loadDiff();
  if (tab === "tags") loadTags();
  if (tab === "trash") loadTrash();
  if (tab === "sections") loadSectionManager();
}

/* ---------------- 分区管理 ---------------- */

async function loadSectionManager() {
  el.sectionList.innerHTML = `<p class="hint">读取中…</p>`;
  try {
    const d = await api("/api/sections");
    state.sections = d.sections;
    renderSectionManager();
  } catch (e) {
    el.sectionList.innerHTML = `<p class="hint">读取失败：${escapeHtml(e.message)}</p>`;
  }
}

function renderSectionManager() {
  const items = state.sections;
  el.sectionMeta.textContent = `${items.length} 个分区`;
  if (!items.length) {
    el.sectionList.innerHTML = `<p class="hint">还没有分区，点「＋ 新建分区」。</p>`;
    return;
  }

  el.sectionList.innerHTML = items
    .map((s) => {
      const indent = s.depth > 1 ? "　".repeat(s.depth - 1) + "› " : "";
      return `<div class="section-row" data-path="${escapeHtml(s.path)}" data-name="${escapeHtml(s.name)}" data-title="${escapeHtml(
        s.title
      )}" data-weight="${s.weight}" data-parent="${escapeHtml(s.parent)}">
        <span class="sec-path" title="${escapeHtml(s.parent || "content")}/">
          ${escapeHtml(indent + s.name)}
        </span>
        <input class="sec-title" value="${escapeHtml(s.title)}" spellcheck="false" title="列表页上的分区名" />
        <input class="sec-weight" type="number" step="1" value="${s.weight}" title="排序权重，越小越靠前" />
        <span class="m">${s.total !== s.articles ? `本层 ${s.articles} · 共 ${s.total} 篇` : `${s.articles} 篇`}</span>
        <button class="btn tiny" data-act="save">保存</button>
        <button class="btn tiny" data-act="rename" title="改目录名，会改变文章网址">改目录</button>
        <button class="btn tiny" data-act="delete" title="只允许空分区">删除</button>
      </div>`;
    })
    .join("");
}

async function saveSectionRow(row) {
  const path = row.dataset.path;
  const title = row.querySelector(".sec-title").value.trim();
  const weight = Number(row.querySelector(".sec-weight").value || 0);
  try {
    const r = await api("/api/sections/update", { method: "POST", body: { path, title, weight } });
    state.sections = r.sections;
    renderSectionManager();
    await loadPosts();
    toast(`已更新 ${title || path}`);
  } catch (e) {
    toast(`保存失败：${e.message}`, "error");
  }
}

async function renameSectionRow(row) {
  const path = row.dataset.path;
  const oldName = row.dataset.name;
  const name = prompt(`改目录名（现在是「${oldName}」）\n注意：文章的网址会跟着变；顶栏分区还会同步 categories。`, oldName);
  if (name === null) return;
  const next = name.trim();
  if (!next || next === oldName) return;
  const title = row.querySelector(".sec-title").value.trim() || next;

  try {
    const r = await api("/api/sections/rename", { method: "POST", body: { path, name: next, title } });
    toast(
      `目录改为 ${r.path}${r.categoriesChanged ? ` · 顺手更新 ${r.categoriesChanged} 篇文章的 categories` : ""}`
    );
    await loadPosts();
    await loadSectionManager();
  } catch (e) {
    toast(`改名失败：${e.message}`, "error");
  }
}

async function deleteSectionRow(row) {
  const path = row.dataset.path;
  const name = row.dataset.name;
  if (!confirm(`删除分区「${name}」？\n整个目录会移进回收站（可从回收站恢复），.pages.yml 里的对应配置一并移除。`)) return;
  try {
    const r = await api("/api/sections/delete", { method: "POST", body: { path } });
    toast(`已删除 ${path}${r.pagesRemoved ? ` · 清掉 ${r.pagesRemoved} 段 Pages CMS 配置` : ""}`);
    await loadPosts();
    await loadSectionManager();
  } catch (e) {
    toast(`删除失败：${e.message}`, "error");
  }
}

/* ---------------- 标签管理 ---------------- */

async function loadTags() {
  el.tagList.innerHTML = `<p class="hint">读取中…</p>`;
  try {
    const d = await api("/api/tags");
    state.tags = d.tags;
    renderTags();
  } catch (e) {
    el.tagList.innerHTML = `<p class="hint">读取失败：${escapeHtml(e.message)}</p>`;
  }
}

function renderTags() {
  const q = state.tagQuery.toLowerCase();
  const items = state.tags.filter((t) => !q || t.name.toLowerCase().includes(q));
  el.tagMeta.textContent = `${items.length} / ${state.tags.length} 个标签`;

  if (!items.length) {
    el.tagList.innerHTML = `<p class="hint">没有匹配的标签。</p>`;
    return;
  }

  el.tagList.innerHTML = items
    .map(
      (t) => `<div class="tag-row" data-from="${escapeHtml(t.name)}">
        <input class="tag-name-input" value="${escapeHtml(t.name)}" spellcheck="false" />
        <span class="m">${t.count} 篇</span>
        <button class="btn tiny" data-act="rename" title="按输入框里的名字改名，空的就删除">改名</button>
        <button class="btn tiny" data-act="filter" title="在左栏按这个标签过滤">看文章</button>
      </div>`
    )
    .join("");
}

async function applyTagRename(row) {
  const from = row.dataset.from;
  const to = row.querySelector(".tag-name-input").value.trim();
  if (to === from) return;
  if (to && /[\[\],]/.test(to)) {
    toast("新标签不能包含方括号或逗号", "err");
    return;
  }
  const msg = to ? `把「${from}」改成「${to}」？` : `从所有文章里删掉标签「${from}」？`;
  if (!confirm(msg)) return;

  try {
    const r = await api("/api/tags/rename", { method: "POST", body: { from, to } });
    toast(`已更新 ${r.changed} 篇文章`);
    await loadPosts();
    await loadTags();
  } catch (e) {
    toast(`失败：${e.message}`, "err");
  }
}

/* ---------------- 回收站 ---------------- */

async function loadTrash() {
  el.trashList.innerHTML = `<p class="hint">读取中…</p>`;
  try {
    const d = await api("/api/trash");
    state.trash = d.items;
    el.trashMeta.textContent = `${d.items.length} 个文件 · 共 ${fmtSize(d.totalBytes || 0)}`;
    if (!d.items.length) {
      el.trashList.innerHTML = `<p class="hint">回收站是空的。</p>`;
      return;
    }
    el.trashList.innerHTML = d.items
      .map(
        (f) => `<div class="tag-row" data-path="${escapeHtml(f.path)}">
          <span class="t">${escapeHtml(f.original)}</span>
          <span class="m">${fmtSize(f.bytes)} · ${fmtWhen(f.mtime)}</span>
          <button class="btn tiny" data-act="restore">恢复</button>
        </div>`
      )
      .join("");
  } catch (e) {
    el.trashList.innerHTML = `<p class="hint">读取失败：${escapeHtml(e.message)}</p>`;
  }
}

async function restoreTrashItem(row) {
  const p = row.dataset.path;
  try {
    const r = await api("/api/trash/restore", { method: "POST", body: { path: p } });
    toast(`已恢复到 ${r.restoredTo}`);
    await loadTrash();
    await loadPosts();
  } catch (e) {
    toast(`恢复失败：${e.message}`, "err");
  }
}

function closeWorkbenchAndOpen(path) {
  el.workbench.close();
  openPost(path);
}

async function loadOverview() {
  el.sheetOverview.innerHTML = `<p class="hint">读取中…</p>`;
  let d;
  try {
    d = await api("/api/overview");
  } catch (e) {
    el.sheetOverview.innerHTML = `<p class="hint">读取失败：${escapeHtml(e.message)}</p>`;
    return;
  }

  const c = d.counts;
  const stat = (v, label) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`;
  const row = (p) =>
    `<div class="simple-row" data-open="${escapeHtml(p.path)}"><span class="t">${escapeHtml(p.title)}${
      p.draft ? ' <span class="badge draft">草稿</span>' : ""
    }</span></div>`;
  const todoGroup = (label, arr) =>
    arr.length
      ? `<div class="simple-row" style="cursor:default"><span class="t">${label}</span><span class="m">${arr.length} 篇</span></div>` +
        arr.slice(0, 5).map(row).join("")
      : `<div class="simple-row" style="cursor:default"><span class="t">${label}</span><span class="m">齐了</span></div>`;

  el.sheetOverview.innerHTML = `
    <div class="stat-grid">
      ${stat(c.published, "已发布")}
      ${stat(c.drafts, "草稿")}
      ${stat(c.words, "总字数")}
      ${stat(c.tags, "标签")}
      ${stat(c.media, "图片")}
      ${stat(fmtSize(c.mediaBytes), "图片体积")}
      ${stat(fmtSize(c.publicBytes), "public 体积")}
      ${stat(d.git.changes.length, "待提交文件")}
    </div>
    <div class="sheet-cols">
      <section class="sheet-section">
        <h4>最近编辑</h4>
        <div class="simple-list">
          ${d.recent
            .map(
              (p) => `<div class="simple-row" data-open="${escapeHtml(p.path)}">
                <span class="t">${escapeHtml(p.title)}${p.draft ? ' <span class="badge draft">草稿</span>' : ""}</span>
                <span class="m">${fmtWhen(p.mtime)}</span>
              </div>`
            )
            .join("")}
        </div>
      </section>
      <section class="sheet-section">
        <h4>待办</h4>
        <div class="simple-list">
          ${todoGroup("草稿还没发", d.todo.drafts)}
          ${todoGroup("缺摘要", d.todo.noSummary)}
          ${todoGroup("没有标签", d.todo.noTags)}
          ${todoGroup("缺日期", d.todo.noDate)}
        </div>
      </section>
    </div>`;

  el.sheetHint.textContent = `${d.git.branch}${d.git.ahead ? ` · 领先远端 ${d.git.ahead}` : ""} · 预览端口 ${d.hugoPort}`;
}

async function loadMedia() {
  try {
    const d = await api("/api/media");
    state.media = d.items;
    state.mediaTotal = d.totalBytes;
    renderMedia();
  } catch (e) {
    el.mediaGrid.innerHTML = `<p class="hint">读取失败：${escapeHtml(e.message)}</p>`;
  }
}

function renderMedia() {
  const q = state.mediaQuery.toLowerCase();
  const items = state.media.filter(
    (m) => !q || m.name.toLowerCase().includes(q) || m.folder.toLowerCase().includes(q)
  );
  el.mediaMeta.textContent = `${items.length} / ${state.media.length} 张 · 共 ${fmtSize(state.mediaTotal || 0)}`;

  if (!items.length) {
    el.mediaGrid.innerHTML = `<p class="hint">没有匹配的图片。</p>`;
    return;
  }

  el.mediaGrid.innerHTML = items
    .map(
      (m) => `<div class="media-card" data-path="${escapeHtml(m.path)}" data-url="${escapeHtml(m.url)}" data-name="${escapeHtml(
        m.name
      )}">
        <div class="thumb"><img src="/api/media/raw?path=${encodeURIComponent(m.path)}" loading="lazy" alt=""></div>
        <div class="meta" title="${escapeHtml(m.path)}">${escapeHtml(m.name)} · ${fmtSize(m.bytes)}</div>
        <div class="acts">
          <button class="btn tiny" data-act="insert">插入</button>
          <button class="btn tiny" data-act="copy">复制</button>
          <button class="btn tiny danger" data-act="del">删除</button>
        </div>
      </div>`
    )
    .join("");
}

async function loadDiff() {
  el.sheetDiff.innerHTML = `<p class="hint">读取中…</p>`;
  let d;
  try {
    d = await api("/api/diff");
  } catch (e) {
    el.sheetDiff.innerHTML = `<p class="hint">读取失败：${escapeHtml(e.message)}</p>`;
    return;
  }

  if (!d.files.length) {
    el.sheetDiff.innerHTML = `<p class="hint">工作区干净，没有待发布的改动。</p>`;
    el.sheetHint.textContent = d.branch;
    return;
  }

  el.sheetDiff.innerHTML = `
    <div class="diff-total">
      <span><b>${d.totals.files}</b> 个文件</span>
      <span class="add">+${d.totals.added}</span>
      <span class="del">-${d.totals.deleted}</span>
      <span class="hint">${escapeHtml(d.branch)}${d.ahead ? ` · 领先远端 ${d.ahead}` : ""}</span>
    </div>
    <div class="diff-list">
      ${d.files
        .map(
          (f) => `<div class="diff-row">
            <span class="f" title="${escapeHtml(f.file)}">${escapeHtml(f.file)}</span>
            ${
              f.untracked
                ? `<span class="new">新文件</span>`
                : `<span class="add">+${f.added}</span><span class="del">-${f.deleted}</span>`
            }
          </div>`
        )
        .join("")}
    </div>`;

  el.sheetHint.textContent = "推送前扫一眼，别把测试文件带上去";
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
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

/* 工作台 */
el.btnWorkbench.addEventListener("click", () => openWorkbench());

el.sheetTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (btn) switchSheet(btn.dataset.sheet);
});

el.btnCloseSheet.addEventListener("click", () => el.workbench.close());

el.workbench.addEventListener("click", (e) => {
  if (e.target === el.workbench) el.workbench.close();
});

el.sheetOverview.addEventListener("click", (e) => {
  const row = e.target.closest("[data-open]");
  if (row) closeWorkbenchAndOpen(row.dataset.open);
});

el.mediaSearch.addEventListener("input", () => {
  state.mediaQuery = el.mediaSearch.value.trim();
  renderMedia();
});

/* 标签管理 */
el.tagSearch.addEventListener("input", () => {
  state.tagQuery = el.tagSearch.value.trim();
  renderTags();
});

el.tagList.addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const row = e.target.closest(".tag-row");
  if (row) applyTagRename(row);
});

el.tagList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const row = btn.closest(".tag-row");
  if (btn.dataset.act === "rename") return applyTagRename(row);
  if (btn.dataset.act === "filter") {
    el.search.value = row.dataset.from;
    el.workbench.close();
    renderList();
    toast(`显示带「${row.dataset.from}」的文章`);
  }
});

/* 分区管理 */
el.sectionList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const row = btn.closest(".section-row");
  if (btn.dataset.act === "save") return saveSectionRow(row);
  if (btn.dataset.act === "rename") return renameSectionRow(row);
  if (btn.dataset.act === "delete") return deleteSectionRow(row);
});

el.btnSectionRefresh.addEventListener("click", () => loadSectionManager());
el.btnSectionNew.addEventListener("click", () => {
  el.workbench.close();
  openSectionDialog(el.filterSection || "");
});

/* 回收站 */
el.trashList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const row = btn.closest(".tag-row");
  if (btn.dataset.act === "restore") {
    if (confirm(`恢复到原位置？\n${row.querySelector(".t").textContent}`)) restoreTrashItem(row);
  }
});

el.btnTrashRefresh.addEventListener("click", () => loadTrash());

el.mediaGrid.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const card = btn.closest(".media-card");
  const mpath = card.dataset.path;
  const url = card.dataset.url;
  const name = card.dataset.name;

  if (btn.dataset.act === "insert") {
    if (!state.current) return toast("先打开一篇文章再插入", "error");
    const alt = name.replace(/\.[^.]+$/, "");
    if (state.mode === "source") insertAtCursor(el.fRaw, `![${alt}](`, ")\n", url);
    else insertAtCursor(el.fBody, `\n![${alt}](`, ")\n", url);
    toast(`已插入 ${url}`);
    return;
  }

  if (btn.dataset.act === "copy") {
    try {
      await navigator.clipboard.writeText(url);
      toast(`已复制 ${url}`);
    } catch {
      toast(url);
    }
    return;
  }

  if (btn.dataset.act === "del") {
    if (!confirm(`把 ${mpath} 移入 .trash/ ？\n（文章里如果还在引用它，构建后就是死链）`)) return;
    try {
      await api("/api/media/delete", { method: "POST", body: { path: mpath } });
      toast("已移入回收站");
      loadMedia();
    } catch (err) {
      toast(`删除失败：${err.message}`, "error");
    }
  }
});

el.btnMediaUpload.addEventListener("click", () => el.mediaPicker.click());

el.mediaPicker.addEventListener("change", async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  if (!files.length) return;
  let ok = 0;
  for (const f of files) {
    try {
      await api("/api/upload", { method: "POST", body: { filename: f.name, dataUrl: await fileToDataUrl(f) } });
      ok++;
    } catch (err) {
      toast(`上传 ${f.name} 失败：${err.message}`, "error");
    }
  }
  toast(`已上传 ${ok} / ${files.length} 张`);
  await loadMedia();
});

/* 列表筛选与批量操作 */
el.listFilters.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  state.filter = chip.dataset.filter;
  for (const c of el.listFilters.querySelectorAll("[data-filter]")) c.classList.toggle("on", c === chip);
  renderList();
});

el.filterSection.addEventListener("change", () => {
  state.filterSection = el.filterSection.value;
  renderList();
});

el.batchBar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-batch]");
  if (btn) runBatch(btn.dataset.batch);
});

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
  if (meta && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openWorkbench(state.sheet || "overview");
  }
  if (meta && e.key === "Enter") {
    e.preventDefault();
    build();
  }
  if (e.key === "Escape" && el.workbench.open) el.workbench.close();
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
