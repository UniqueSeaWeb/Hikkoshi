import { verifyAccess } from "./access.js";
import { HttpError, json, parseId } from "./http.js";
import { routes } from "./routes.js";

const ROUTE_RE = /^\/api\/([a-z]+)(?:\/([^/]+))?\/?$/;

async function handleApi(request, env) {
  if (env.DEV_MODE !== "1") {
    const email = await verifyAccess(request, env);
    if (!email) return json({ error: "ログインが必要です" }, 401);
  }

  const { pathname } = new URL(request.url);
  const match = pathname.match(ROUTE_RE);
  const resource = match && Object.hasOwn(routes, match[1]) ? routes[match[1]] : null;
  if (!resource) throw new HttpError(404, "見つかりません");

  const hasId = match[2] !== undefined;
  const allowed = hasId ? { PATCH: "update", DELETE: "remove" } : { GET: "list", POST: "create" };
  const action = allowed[request.method];
  if (!action) {
    return new Response(JSON.stringify({ error: "この操作はできません" }), {
      status: 405,
      headers: { "content-type": "application/json; charset=utf-8", allow: Object.keys(allowed).join(", ") },
    });
  }
  return resource[action](env, request, hasId ? parseId(match[2]) : undefined);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status);
        console.error(e);
        return json({ error: "サーバーでエラーが発生しました" }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
