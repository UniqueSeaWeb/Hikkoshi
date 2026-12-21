// 主要な日付（残り日数の表示に使います）
const MILESTONES = [
  { label: "世田谷の退去", date: "2027-01-11" },
  { label: "入籍", date: "2027-02-11" },
];

const state = {
  view: "tasks",
  members: [],
  tasks: [],
  expenses: [],
  summary: { unpaid: 0, paid: 0, total: 0, byPayer: [] },
  filters: {
    taskAssignee: "",
    hideDone: true,
    expensePayer: "",
    unpaidOnly: false,
  },
};

const $ = (sel, root = document) => root.querySelector(sel);
const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" });

// ---------- API ----------
async function api(method, path, body) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  if (res.status === 204) return null;
  let data = null;
  try {
    data = await res.json();
  } catch {
    // Access のログイン画面（HTML）が返ってきた場合など
  }
  if (!res.ok || data === null) {
    if (res.status === 401 || data === null) {
      throw new Error("ログインの有効期限が切れた可能性があります。ページを再読み込みしてください。");
    }
    throw new Error(data.error ?? `エラーが発生しました（${res.status}）`);
  }
  return data;
}

async function loadAll() {
  const [members, tasks, expenses] = await Promise.all([
    api("GET", "members"),
    api("GET", "tasks"),
    api("GET", "expenses"),
  ]);
  state.members = members;
  state.tasks = tasks;
  state.expenses = expenses.items;
  state.summary = expenses.summary;
}

async function reloadExpenses() {
  const data = await api("GET", "expenses");
  state.expenses = data.items;
  state.summary = data.summary;
}

// ---------- 日付 ----------
function todayStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

function formatDate(s) {
  const [, m, d] = s.split("-").map(Number);
  const w = "日月火水木金土"[new Date(`${s}T00:00:00`).getDay()];
  return `${m}/${d}（${w}）`;
}

// ---------- 共通 UI ----------
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k in node && typeof v !== "string") node[k] = v;
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function icon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}

let toastTimer;
function toast(message) {
  const t = $("#toast");
  t.textContent = message;
  t.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("is-visible"), 2400);
}

function showError(message) {
  const banner = $("#error-banner");
  banner.textContent = message;
  banner.hidden = !message;
}

function memberName(id) {
  return state.members.find((m) => m.id === id)?.name ?? "未定";
}

function confirmDelete(message) {
  const dialog = $("#confirm-dialog");
  $("#confirm-message").textContent = message;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => {
        resolve(dialog.returnValue === "ok");
        dialog.returnValue = "";
      },
      { once: true },
    );
  });
}

function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

// ---------- ヘッダー ----------
function renderCountdown() {
  const today = todayStr();
  const list = $("#countdown");
  list.replaceChildren(
    ...MILESTONES.map(({ label, date }) => {
      const days = daysBetween(today, date);
      const text = days > 0 ? `あと${days}日` : days === 0 ? "今日" : "済";
      return el("li", {}, `${label}まで`, el("strong", {}, text));
    }),
  );
}

function fillMemberSelect(select, emptyLabel) {
  const current = select.value;
  const options = state.members.map((m) => el("option", { value: String(m.id) }, m.name));
  if (emptyLabel) options.unshift(el("option", { value: "" }, emptyLabel));
  select.replaceChildren(...options);
  if ([...select.options].some((o) => o.value === current)) select.value = current;
}

function renderMemberSelects() {
  fillMemberSelect($("#task-filter-assignee"), "すべて");
  fillMemberSelect($("#expense-filter-payer"), "すべて");
  for (const select of document.querySelectorAll("select[data-members]")) {
    fillMemberSelect(select, select.dataset.allowEmpty);
  }
}

// ---------- 手続き ----------
function taskStatus(task, today) {
  if (task.done || !task.due_date) return null;
  const diff = daysBetween(today, task.due_date);
  if (diff < 0) return "overdue";
  if (diff <= 7) return "soon";
  return null;
}

function renderTasks() {
  const today = todayStr();
  const { taskAssignee, hideDone } = state.filters;
  const doneCount = state.tasks.filter((t) => t.done).length;

  $("#task-progress-text").textContent = `完了 ${doneCount} / ${state.tasks.length} 件`;
  const progress = $("#task-progress");
  progress.max = Math.max(state.tasks.length, 1);
  progress.value = doneCount;

  const visible = state.tasks.filter(
    (t) =>
      (!hideDone || !t.done) &&
      (taskAssignee === "" || String(t.assignee_id) === taskAssignee),
  );

  $("#task-list").replaceChildren(
    ...visible.map((task) => {
      const status = taskStatus(task, today);
      const titleId = `task-title-${task.id}`;
      const meta = [];
      if (task.due_date) {
        const label =
          status === "overdue" ? `期限切れ ${formatDate(task.due_date)}` : `期限 ${formatDate(task.due_date)}`;
        meta.push(el("span", { class: status ? `badge is-${status}` : "" }, label));
      }
      meta.push(el("span", {}, memberName(task.assignee_id)));
      if (task.category) meta.push(el("span", {}, task.category));
      if (task.after_marriage) meta.push(el("span", { class: "badge is-marriage" }, "入籍後"));
      const link = task.url && safeUrl(task.url);
      if (link) {
        meta.push(
          el("a", { href: link, target: "_blank", rel: "noopener noreferrer" }, icon("i-link"), "リンク"),
        );
      }

      return el(
        "li",
        { class: ["item", status && `is-${status}`, task.done && "is-done"].filter(Boolean).join(" ") },
        el(
          "label",
          { class: "item-check" },
          el("input", {
            type: "checkbox",
            checked: Boolean(task.done),
            "aria-labelledby": titleId,
            dataset: { action: "toggle-task", id: String(task.id) },
          }),
        ),
        el(
          "div",
          { class: "item-body" },
          el("p", { class: "item-title", id: titleId }, task.title),
          el("p", { class: "item-meta" }, meta),
          task.memo ? el("p", { class: "item-memo" }, task.memo) : null,
        ),
        el(
          "button",
          {
            type: "button",
            class: "item-edit",
            "aria-label": `「${task.title}」を編集`,
            dataset: { action: "edit-task", id: String(task.id) },
          },
          icon("i-edit"),
        ),
      );
    }),
  );
  $("#task-empty").hidden = visible.length > 0;
}

// ---------- 費用 ----------
function renderExpenses() {
  const { summary } = state;
  const { expensePayer, unpaidOnly } = state.filters;

  $("#unpaid-total").textContent = yen.format(summary.unpaid);
  $("#paid-total").textContent = yen.format(summary.paid);
  $("#grand-total").textContent = yen.format(summary.total);

  const byPayer = $("#by-payer");
  byPayer.hidden = summary.byPayer.length === 0;
  $("tbody", byPayer).replaceChildren(
    ...summary.byPayer.map((p) =>
      el(
        "tr",
        {},
        el("th", { scope: "row" }, p.name),
        el("td", {}, yen.format(p.unpaid)),
        el("td", {}, yen.format(p.paid)),
      ),
    ),
  );

  const visible = state.expenses.filter(
    (e) => (!unpaidOnly || !e.paid) && (expensePayer === "" || String(e.payer_id) === expensePayer),
  );

  const filtered = $("#filtered-total");
  const isFiltered = expensePayer !== "" || unpaidOnly;
  filtered.hidden = !isFiltered;
  if (isFiltered) {
    const unpaid = visible.filter((e) => !e.paid).reduce((sum, e) => sum + e.amount, 0);
    filtered.replaceChildren(`この条件の未払い合計：`, el("strong", {}, yen.format(unpaid)), `（${visible.length}件）`);
  }

  $("#expense-list").replaceChildren(
    ...visible.map((exp) => {
      const titleId = `expense-title-${exp.id}`;
      const meta = [el("span", {}, memberName(exp.payer_id))];
      if (exp.category) meta.push(el("span", {}, exp.category));
      if (exp.date) meta.push(el("span", {}, formatDate(exp.date)));
      meta.push(
        el("span", { class: exp.paid ? "badge" : "badge is-unpaid" }, exp.paid ? "支払い済み" : "未払い"),
      );

      return el(
        "li",
        { class: ["item", exp.paid && "is-done"].filter(Boolean).join(" ") },
        el(
          "label",
          { class: "item-check" },
          el("input", {
            type: "checkbox",
            checked: Boolean(exp.paid),
            "aria-labelledby": titleId,
            "aria-describedby": `${titleId}-amount`,
            dataset: { action: "toggle-expense", id: String(exp.id) },
          }),
        ),
        el(
          "div",
          { class: "item-body" },
          el(
            "div",
            { class: "item-head" },
            el("p", { class: "item-title", id: titleId }, exp.item),
            el("p", { class: "item-amount", id: `${titleId}-amount` }, yen.format(exp.amount)),
          ),
          el("p", { class: "item-meta" }, meta),
          exp.memo ? el("p", { class: "item-memo" }, exp.memo) : null,
        ),
        el(
          "button",
          {
            type: "button",
            class: "item-edit",
            "aria-label": `「${exp.item}」を編集`,
            dataset: { action: "edit-expense", id: String(exp.id) },
          },
          icon("i-edit"),
        ),
      );
    }),
  );
  $("#expense-empty").hidden = visible.length > 0;
}

// ---------- メンバー ----------
function renderMembers() {
  $("#member-list").replaceChildren(
    ...state.members.map((m) =>
      el(
        "li",
        { class: "member-row" },
        el("input", {
          value: m.name,
          maxlength: "30",
          "aria-label": `${m.name}の名前`,
          dataset: { memberId: String(m.id) },
        }),
        el(
          "button",
          { type: "button", class: "ghost-button", dataset: { action: "rename-member", id: String(m.id) } },
          "保存",
        ),
        el(
          "button",
          { type: "button", class: "danger-button", dataset: { action: "delete-member", id: String(m.id) } },
          "削除",
        ),
      ),
    ),
  );
}

function renderAll() {
  renderCountdown();
  renderMemberSelects();
  renderTasks();
  renderExpenses();
  renderMembers();
}

// ---------- 画面切り替え ----------
function setView(view) {
  state.view = view;
  for (const tab of document.querySelectorAll(".tab")) {
    if (tab.dataset.view === view) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  $("#view-tasks").hidden = view !== "tasks";
  $("#view-expenses").hidden = view !== "expenses";
  $("#fab-label").textContent = view === "tasks" ? "手続きを追加" : "費用を追加";
  if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
}

// ---------- フォーム ----------
function setFormError(container, message) {
  $("[data-error]", container).textContent = message ?? "";
}

function openForm(dialog, { title, values, editing }) {
  const form = $("form", dialog);
  form.reset();
  setFormError(dialog, "");
  for (const input of form.querySelectorAll("[aria-invalid]")) input.removeAttribute("aria-invalid");
  $("h1", dialog).textContent = title;
  form.dataset.id = editing ? String(values.id) : "";
  $("[data-delete]", form).hidden = !editing;
  for (const [key, value] of Object.entries(values)) {
    const field = form.elements.namedItem(key);
    if (!field) continue;
    if (field.type === "checkbox") field.checked = Boolean(value);
    else field.value = value ?? "";
  }
  dialog.showModal();
}

function readForm(form) {
  const values = {};
  for (const field of form.elements) {
    if (!field.name) continue;
    values[field.name] = field.type === "checkbox" ? field.checked : field.value;
  }
  return values;
}

function checkRequired(form) {
  let first = null;
  for (const field of form.querySelectorAll("[required]")) {
    const invalid = !field.checkValidity();
    if (invalid) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    if (invalid && !first) first = field;
  }
  if (first) {
    first.focus();
    return false;
  }
  return true;
}

function openTaskForm(task) {
  openForm($("#task-dialog"), {
    title: task ? "手続きを編集" : "手続きを追加",
    editing: Boolean(task),
    values: task ?? {
      assignee_id: state.filters.taskAssignee,
    },
  });
}

function openExpenseForm(exp) {
  openForm($("#expense-dialog"), {
    title: exp ? "費用を編集" : "費用を追加",
    editing: Boolean(exp),
    values: exp
      ? { ...exp, amount: String(exp.amount) }
      : { payer_id: state.filters.expensePayer || state.members[0]?.id, date: todayStr() },
  });
}

async function submitTask(form) {
  if (!checkRequired(form)) {
    setFormError(form, "やることを入力してください");
    return;
  }
  const values = readForm(form);
  const id = form.dataset.id;
  const saved = id ? await api("PATCH", `tasks/${id}`, values) : await api("POST", "tasks", values);
  const i = state.tasks.findIndex((t) => t.id === saved.id);
  if (i >= 0) state.tasks[i] = saved;
  else state.tasks.push(saved);
  sortTasks();
  renderTasks();
  return id ? "手続きを更新しました" : "手続きを追加しました";
}

async function submitExpense(form) {
  if (!checkRequired(form)) {
    setFormError(form, "必須項目を入力してください（金額は半角数字）");
    return;
  }
  const values = readForm(form);
  values.amount = Number(values.amount.replace(/,/g, ""));
  const id = form.dataset.id;
  if (id) await api("PATCH", `expenses/${id}`, values);
  else await api("POST", "expenses", values);
  await reloadExpenses();
  renderExpenses();
  return id ? "費用を更新しました" : "費用を追加しました";
}

function sortTasks() {
  state.tasks.sort(
    (a, b) =>
      a.done - b.done ||
      (a.due_date === null) - (b.due_date === null) ||
      (a.due_date ?? "").localeCompare(b.due_date ?? "") ||
      a.id - b.id,
  );
}

function bindForm(dialog, submit, removeItem) {
  const form = $("form", dialog);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
      const message = await submit(form);
      if (message) {
        dialog.close();
        toast(message);
      }
    } catch (e) {
      setFormError(form, e.message);
    } finally {
      if (button) button.disabled = false;
    }
  });
  $("[data-delete]", form).addEventListener("click", async () => {
    const id = Number(form.dataset.id);
    if (!id) return;
    if (!(await confirmDelete("この操作は元に戻せません。"))) return;
    try {
      await removeItem(id);
      dialog.close();
      toast("削除しました");
    } catch (e) {
      setFormError(form, e.message);
    }
  });
}

// ---------- イベント ----------
function bindEvents() {
  for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => setView(tab.dataset.view));
  }

  for (const dialog of document.querySelectorAll("dialog")) {
    for (const close of dialog.querySelectorAll("[data-close]")) {
      close.addEventListener("click", () => dialog.close());
    }
  }

  $("#fab").addEventListener("click", () => {
    if (state.view === "tasks") openTaskForm();
    else openExpenseForm();
  });

  $("#open-members").addEventListener("click", () => {
    setFormError($("#members-dialog"), "");
    renderMembers();
    $("#members-dialog").showModal();
  });

  $("#task-filter-assignee").addEventListener("change", (e) => {
    state.filters.taskAssignee = e.target.value;
    renderTasks();
  });
  $("#task-filter-hide-done").addEventListener("change", (e) => {
    state.filters.hideDone = e.target.checked;
    renderTasks();
  });
  $("#expense-filter-payer").addEventListener("change", (e) => {
    state.filters.expensePayer = e.target.value;
    renderExpenses();
  });
  $("#expense-filter-unpaid").addEventListener("change", (e) => {
    state.filters.unpaidOnly = e.target.checked;
    renderExpenses();
  });

  // 一覧のチェック・編集ボタン（イベント委譲）
  document.addEventListener("change", async (e) => {
    const { action, id } = e.target.dataset ?? {};
    if (action !== "toggle-task" && action !== "toggle-expense") return;
    const checked = e.target.checked;
    e.target.disabled = true;
    try {
      if (action === "toggle-task") {
        const saved = await api("PATCH", `tasks/${id}`, { done: checked });
        state.tasks[state.tasks.findIndex((t) => t.id === saved.id)] = saved;
        sortTasks();
        renderTasks();
        toast(checked ? `「${saved.title}」を完了にしました` : `「${saved.title}」を未完了に戻しました`);
      } else {
        await api("PATCH", `expenses/${id}`, { paid: checked });
        await reloadExpenses();
        renderExpenses();
        toast(checked ? "支払い済みにしました" : "未払いに戻しました");
      }
      showError("");
    } catch (err) {
      e.target.checked = !checked;
      e.target.disabled = false;
      showError(err.message);
    }
  });

  document.addEventListener("click", async (e) => {
    const target = e.target.closest("[data-action]");
    if (!target || target.tagName !== "BUTTON") return;
    const id = Number(target.dataset.id);
    switch (target.dataset.action) {
      case "edit-task":
        openTaskForm(state.tasks.find((t) => t.id === id));
        break;
      case "edit-expense":
        openExpenseForm(state.expenses.find((x) => x.id === id));
        break;
      case "rename-member":
        await memberAction(async () => {
          const input = $(`input[data-member-id="${id}"]`);
          const saved = await api("PATCH", `members/${id}`, { name: input.value });
          state.members[state.members.findIndex((m) => m.id === id)] = saved;
          return "名前を変更しました";
        });
        break;
      case "delete-member": {
        const name = memberName(id);
        if (!(await confirmDelete(`メンバー「${name}」を削除します。`))) return;
        await memberAction(async () => {
          await api("DELETE", `members/${id}`);
          state.members = state.members.filter((m) => m.id !== id);
          return "削除しました";
        });
        break;
      }
    }
  });

  $("#member-add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const name = form.elements.namedItem("name");
    if (!name.value.trim()) {
      setFormError($("#members-dialog"), "名前を入力してください");
      name.focus();
      return;
    }
    await memberAction(async () => {
      const saved = await api("POST", "members", { name: name.value });
      state.members.push(saved);
      form.reset();
      return "メンバーを追加しました";
    });
  });

  bindForm($("#task-dialog"), submitTask, async (id) => {
    await api("DELETE", `tasks/${id}`);
    state.tasks = state.tasks.filter((t) => t.id !== id);
    renderTasks();
  });

  bindForm($("#expense-dialog"), submitExpense, async (id) => {
    await api("DELETE", `expenses/${id}`);
    await reloadExpenses();
    renderExpenses();
  });

  window.addEventListener("hashchange", () => {
    const view = location.hash.slice(1);
    if (view === "tasks" || view === "expenses") setView(view);
  });

  // 他の端末での更新を反映するため、画面に戻ったときに再読み込みします
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) {
      refresh();
    }
  });
}

async function memberAction(fn) {
  const dialog = $("#members-dialog");
  try {
    const message = await fn();
    setFormError(dialog, "");
    renderMembers();
    renderMemberSelects();
    renderTasks();
    renderExpenses();
    toast(message);
  } catch (e) {
    setFormError(dialog, e.message);
  }
}

async function refresh() {
  try {
    await loadAll();
    renderAll();
    showError("");
  } catch (e) {
    showError(e.message);
  }
}

// ---------- 起動 ----------
bindEvents();
const initial = location.hash.slice(1);
setView(initial === "expenses" ? "expenses" : "tasks");
renderCountdown();
refresh();
