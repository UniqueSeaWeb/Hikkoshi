import { json, readJson } from "../../../src/http.js";
import { insertRow } from "../../../src/db.js";
import { validateExpense } from "../../../src/validate.js";

export async function onRequestGet({ env }) {
  const [items, totals, byPayer] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM expenses ORDER BY paid, date IS NULL, date, id"),
    env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN paid = 0 THEN amount END), 0) AS unpaid,
              COALESCE(SUM(CASE WHEN paid = 1 THEN amount END), 0) AS paid,
              COALESCE(SUM(amount), 0) AS total
         FROM expenses`,
    ),
    env.DB.prepare(
      `SELECT m.id AS payer_id, m.name,
              COALESCE(SUM(CASE WHEN e.paid = 0 THEN e.amount END), 0) AS unpaid,
              COALESCE(SUM(CASE WHEN e.paid = 1 THEN e.amount END), 0) AS paid
         FROM members m JOIN expenses e ON e.payer_id = m.id
        GROUP BY m.id ORDER BY m.sort_order, m.id`,
    ),
  ]);
  return json({
    items: items.results,
    summary: { ...totals.results[0], byPayer: byPayer.results },
  });
}

export async function onRequestPost({ request, env }) {
  const values = validateExpense(await readJson(request));
  return json(await insertRow(env.DB, "expenses", values), 201);
}
