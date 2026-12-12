/**
 * Envizion Ads - Cloudflare Worker entry point.
 *   Control plane (CONTROL_HOSTNAMES + *.workers.dev): dashboard (static assets) and /api/*.
 *   Tenant plane (every other hostname): connected publisher sites, proxied from their origin.
 */
import { handleControl } from "./control/router.js";
import { handleTenant } from "./proxy/proxy.js";
import { isControlHost } from "./security/hosts.js";
import { HttpError, errorResponse, json } from "./util/http.js";

export default {
  async fetch(request, env, ctx) {
    const requestId = crypto.randomUUID();
    try {
      const url = new URL(request.url);
      if (isControlHost(url.hostname, env)) return await handleControl(request, env, ctx, requestId);
      return await handleTenant(request, env, ctx, requestId);
    } catch (err) {
      if (err instanceof HttpError) return errorResponse(err, requestId);
      console.error(JSON.stringify({ requestId, message: err && err.message, stack: err && err.stack }));
      return json({ error: "internal_error", message: "Something went wrong.", requestId }, 500);
    }
  },
};
