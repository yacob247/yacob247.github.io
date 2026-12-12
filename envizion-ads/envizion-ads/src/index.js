/**
 * Envizion Ads control plane.
 * Publisher websites load /widget.js directly; visitor traffic is never proxied.
 * This Worker serves dashboard/API/config only.
 */
import { handleControl } from "./control/router.js";
import { HttpError, errorResponse, json } from "./util/http.js";

export default {
  async fetch(request, env, ctx) {
    const requestId = crypto.randomUUID();
    try {
      return await handleControl(request, env, ctx, requestId);
    } catch (err) {
      if (err instanceof HttpError) return errorResponse(err, requestId);
      console.error(JSON.stringify({ requestId, message: err && err.message, stack: err && err.stack }));
      return json({ error: "internal_error", message: "Something went wrong.", requestId }, 500);
    }
  },
};
