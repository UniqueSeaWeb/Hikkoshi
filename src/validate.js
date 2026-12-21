import { HttpError } from "./http.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(value, label, { max, required = false }) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new HttpError(400, `${label}の形式が正しくありません`);
  value = value.trim();
  if (required && value === "") throw new HttpError(400, `${label}を入力してください`);
  if (value.length > max) throw new HttpError(400, `${label}は${max}文字以内で入力してください`);
  return value;
}

function date(value, label) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new HttpError(400, `${label}の形式が正しくありません`);
  }
  return value;
}

function bool(value) {
  return value === true || value === 1 ? 1 : 0;
}

function id(value, label, { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new HttpError(400, `${label}を選んでください`);
    return null;
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${label}の形式が正しくありません`);
  return n;
}

function url(value) {
  const v = text(value, "URL", { max: 500 });
  if (v === "") return v;
  let parsed;
  try {
    parsed = new URL(v);
  } catch {
    throw new HttpError(400, "URLの形式が正しくありません");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new HttpError(400, "URLは http または https で始めてください");
  }
  return v;
}

function amount(value) {
  const n = typeof value === "string" ? Number(value.replace(/[,，\s]/g, "")) : value;
  if (!Number.isInteger(n)) throw new HttpError(400, "金額は整数（円）で入力してください");
  if (Math.abs(n) > 100_000_000) throw new HttpError(400, "金額が大きすぎます");
  return n;
}

// フィールド名 → 検証関数。partial のときは渡されたキーだけ検証します。
const TASK_FIELDS = {
  title: (v) => text(v, "やること", { max: 200, required: true }),
  category: (v) => text(v, "カテゴリ", { max: 50 }),
  assignee_id: (v) => id(v, "担当"),
  due_date: (v) => date(v, "期限"),
  after_marriage: bool,
  done: bool,
  memo: (v) => text(v, "メモ", { max: 2000 }),
  url,
};

const EXPENSE_FIELDS = {
  payer_id: (v) => id(v, "誰が", { required: true }),
  item: (v) => text(v, "何に", { max: 200, required: true }),
  category: (v) => text(v, "カテゴリ", { max: 50 }),
  amount,
  paid: bool,
  date: (v) => date(v, "日付"),
  memo: (v) => text(v, "メモ", { max: 2000 }),
};

const MEMBER_FIELDS = {
  name: (v) => text(v, "名前", { max: 30, required: true }),
  sort_order: (v) => (Number.isInteger(v) ? v : 0),
};

function pick(fields, body, partial) {
  const out = {};
  for (const [key, check] of Object.entries(fields)) {
    if (partial && !(key in body)) continue;
    out[key] = check(body[key]);
  }
  if (partial && Object.keys(out).length === 0) {
    throw new HttpError(400, "変更する項目がありません");
  }
  return out;
}

export const validateTask = (body, partial = false) => pick(TASK_FIELDS, body, partial);
export const validateExpense = (body, partial = false) => pick(EXPENSE_FIELDS, body, partial);
export const validateMember = (body, partial = false) => pick(MEMBER_FIELDS, body, partial);
