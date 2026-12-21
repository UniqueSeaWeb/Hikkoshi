import { verifyAccess } from "../../src/access.js";
import { HttpError, json } from "../../src/http.js";

export async function onRequest(context) {
  try {
    if (context.env.DEV_MODE !== "1") {
      const email = await verifyAccess(context.request, context.env);
      if (!email) return json({ error: "ログインが必要です" }, 401);
      context.data.email = email;
    }
    return await context.next();
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "サーバーでエラーが発生しました" }, 500);
  }
}
