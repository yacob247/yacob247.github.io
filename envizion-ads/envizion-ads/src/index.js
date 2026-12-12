/**
 * Envizion Ads control plane.
 * Publisher websites load /widget.js directly; visitor traffic is never proxied.
 * Only configured control hostnames and this Worker’s workers.dev hostname are served.
 */
import { handleControl } from "./control/router.js";
import { isControlHost } from "./security/hosts.js";
import { HttpError, errorResponse, json, plain } from "./util/http.js";

export default {
  async fetch(request, env, ctx) {
    const requestId = crypto.randomUUID();
    try {
      const hostname = new URL(request.url).hostname;
      if (!isControlHost(hostname, env)) {
        return plain(404, "This hostname is not an Envizion control-plane host.");
      }
      return await handleControl(request, env, ctx, requestId);
    } catch (err) {
      if (err instanceof HttpError) return errorResponse(err, requestId);
      console.error(JSON.stringify({ requestId, message: err && err.message, stack: err && err.stack }));
      return json({ error: "internal_error", message: "Something went wrong.", requestId }, 500);
    }
  },
};
