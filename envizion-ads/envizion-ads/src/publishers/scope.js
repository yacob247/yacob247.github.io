import { HttpError } from "../util/http.js";

export const SCOPE_TYPES = ["hostname", "exact_url", "path_prefix"];

export function trimTrailingSlash(path) {
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

/**
 * { type: "hostname" } | { type: "exact_url", value: "/pricing" | "/s?q=x" } | { type: "path_prefix", value: "/blog" }
 * exact_url without a query matches the path with any query. With a query, every listed pair must be present.
 */
export function parseScope(input) {
  if (input === undefined || input === null) return { type: "hostname", value: null };
  if (typeof input !== "object" || Array.isArray(input)) {
    throw new HttpError(400, "invalid_scope", "`scope` must be an object.");
  }
  if (!SCOPE_TYPES.includes(input.type)) {
    throw new HttpError(400, "invalid_scope", `scope.type must be one of: ${SCOPE_TYPES.join(", ")}.`);
  }
  if (input.type === "hostname") return { type: "hostname", value: null };

  const v = input.value;
  if (typeof v !== "string" || !v.startsWith("/") || v.startsWith("//") || v.length > 1024 || /[\u0000-\u001f\\]/.test(v)) {
    throw new HttpError(400, "invalid_scope", "scope.value must be a path starting with a single '/'.");
  }
  let parsed;
  try {
    parsed = new URL(v, "https://placeholder.invalid");
  } catch {
    throw new HttpError(400, "invalid_scope", "scope.value is not a valid path.");
  }
  const path = trimTrailingSlash(parsed.pathname);
  if (input.type === "path_prefix") return { type: "path_prefix", value: path };
  const params = [...parsed.searchParams.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  return { type: "exact_url", value: path + query };
}

export function matchesScope(url, scope) {
  if (!scope) return false;
  const path = trimTrailingSlash(url.pathname);
  switch (scope.type) {
    case "hostname":
      return true;
    case "path_prefix":
      return scope.value === "/" || path === scope.value || path.startsWith(`${scope.value}/`);
    case "exact_url": {
      const i = scope.value.indexOf("?");
      const scopePath = i === -1 ? scope.value : scope.value.slice(0, i);
      if (path !== scopePath) return false;
      if (i === -1) return true;
      const required = new URLSearchParams(scope.value.slice(i + 1));
      for (const [k, v] of required) {
        if (!url.searchParams.getAll(k).includes(v)) return false;
      }
      return true;
    }
    default:
      return false;
  }
}
