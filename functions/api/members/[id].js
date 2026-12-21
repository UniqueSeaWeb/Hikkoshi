import { json, parseId, readJson } from "../../../src/http.js";
import { deleteRow, updateRow } from "../../../src/db.js";
import { validateMember } from "../../../src/validate.js";

export async function onRequestPatch({ request, env, params }) {
  const values = validateMember(await readJson(request), true);
  return json(await updateRow(env.DB, "members", parseId(params.id), values));
}

export async function onRequestDelete({ env, params }) {
  await deleteRow(env.DB, "members", parseId(params.id));
  return new Response(null, { status: 204 });
}
