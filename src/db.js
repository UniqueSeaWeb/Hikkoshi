import { HttpError } from "./http.js";

// 列名は validate.js のホワイトリスト由来のキーだけが渡ってきます。
export async function insertRow(db, table, values) {
  const cols = Object.keys(values);
  const sql = `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")}) RETURNING *`;
  return run(() => db.prepare(sql).bind(...Object.values(values)).first());
}

export async function updateRow(db, table, id, values) {
  const sets = Object.keys(values).map((c) => `${c} = ?`);
  if (table !== "members") sets.push("updated_at = datetime('now')");
  const sql = `UPDATE ${table} SET ${sets.join(", ")} WHERE id = ? RETURNING *`;
  const row = await run(() => db.prepare(sql).bind(...Object.values(values), id).first());
  if (!row) throw new HttpError(404, "見つかりません");
  return row;
}

export async function deleteRow(db, table, id) {
  const result = await run(() => db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run());
  if (result.meta.changes === 0) throw new HttpError(404, "見つかりません");
}

// D1 の制約エラーを利用者向けのメッセージに変換します。
async function run(fn) {
  try {
    return await fn();
  } catch (e) {
    const msg = String(e?.message ?? e);
    if (msg.includes("FOREIGN KEY")) {
      throw new HttpError(409, "このメンバーは手続きや費用で使われているため、削除・指定できません");
    }
    if (msg.includes("UNIQUE")) throw new HttpError(409, "同じ名前がすでにあります");
    throw e;
  }
}
