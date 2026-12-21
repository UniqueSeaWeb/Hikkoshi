import { json, readJson } from "./http.js";
import { deleteRow, insertRow, updateRow } from "./db.js";
import { validateExpense, validateMember, validateTask } from "./validate.js";

const noContent = () => new Response(null, { status: 204 });

// /api/<resource> と /api/<resource>/<id> の処理
export const routes = {
  members: {
    async list(env) {
      const { results } = await env.DB.prepare("SELECT * FROM members ORDER BY sort_order, id").all();
      return json(results);
    },
    async create(env, request) {
      const values = validateMember(await readJson(request));
      if (!values.sort_order) {
        const row = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM members").first();
        values.sort_order = row.n;
      }
      return json(await insertRow(env.DB, "members", values), 201);
    },
    async update(env, request, id) {
      return json(await updateRow(env.DB, "members", id, validateMember(await readJson(request), true)));
    },
    async remove(env, _request, id) {
      await deleteRow(env.DB, "members", id);
      return noContent();
    },
  },

  tasks: {
    async list(env) {
      const { results } = await env.DB.prepare(
        "SELECT * FROM tasks ORDER BY done, due_date IS NULL, due_date, id",
      ).all();
      return json(results);
    },
    async create(env, request) {
      return json(await insertRow(env.DB, "tasks", validateTask(await readJson(request))), 201);
    },
    async update(env, request, id) {
      return json(await updateRow(env.DB, "tasks", id, validateTask(await readJson(request), true)));
    },
    async remove(env, _request, id) {
      await deleteRow(env.DB, "tasks", id);
      return noContent();
    },
  },

  expenses: {
    async list(env) {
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
    },
    async create(env, request) {
      return json(await insertRow(env.DB, "expenses", validateExpense(await readJson(request))), 201);
    },
    async update(env, request, id) {
      return json(await updateRow(env.DB, "expenses", id, validateExpense(await readJson(request), true)));
    },
    async remove(env, _request, id) {
      await deleteRow(env.DB, "expenses", id);
      return noContent();
    },
  },
};
