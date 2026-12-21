import { json, readJson } from "../../../src/http.js";
import { insertRow } from "../../../src/db.js";
import { validateMember } from "../../../src/validate.js";

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare("SELECT * FROM members ORDER BY sort_order, id").all();
  return json(results);
}

export async function onRequestPost({ request, env }) {
  const values = validateMember(await readJson(request));
  if (!values.sort_order) {
    const row = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM members").first();
    values.sort_order = row.n;
  }
  return json(await insertRow(env.DB, "members", values), 201);
}
