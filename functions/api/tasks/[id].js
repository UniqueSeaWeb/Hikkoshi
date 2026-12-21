import { json, parseId, readJson } from "../../../src/http.js";
import { deleteRow, updateRow } from "../../../src/db.js";
import { validateTask } from "../../../src/validate.js";

export async function onRequestPatch({ request, env, params }) {
  const values = validateTask(await readJson(request), true);
  return json(await updateRow(env.DB, "tasks", parseId(params.id), values));
}

export async function onRequestDelete({ env, params }) {
  await deleteRow(env.DB, "tasks", parseId(params.id));
  return new Response(null, { status: 204 });
}
