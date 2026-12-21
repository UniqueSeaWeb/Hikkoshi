import { json, parseId, readJson } from "../../../src/http.js";
import { deleteRow, updateRow } from "../../../src/db.js";
import { validateExpense } from "../../../src/validate.js";

export async function onRequestPatch({ request, env, params }) {
  const values = validateExpense(await readJson(request), true);
  return json(await updateRow(env.DB, "expenses", parseId(params.id), values));
}

export async function onRequestDelete({ env, params }) {
  await deleteRow(env.DB, "expenses", parseId(params.id));
  return new Response(null, { status: 204 });
}
