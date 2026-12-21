import { json, readJson } from "../../../src/http.js";
import { insertRow } from "../../../src/db.js";
import { validateTask } from "../../../src/validate.js";

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM tasks ORDER BY done, due_date IS NULL, due_date, id",
  ).all();
  return json(results);
}

export async function onRequestPost({ request, env }) {
  const values = validateTask(await readJson(request));
  return json(await insertRow(env.DB, "tasks", values), 201);
}
