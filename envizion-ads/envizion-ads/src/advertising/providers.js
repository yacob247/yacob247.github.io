import { HttpError } from "../util/http.js";

// No ad-network integration ships here. "script" = a publisher-authorised HTTPS script from a host
// the operator allow-listed (ADS_SCRIPT_ALLOWLIST). It loads only after the visitor accepts.
export const PROVIDERS = ["none", "script"];

export function validateAdSettings(env, input) {
  const provider = (input && input.provider) || "none";
  if (!PROVIDERS.includes(provider)) {
    throw new HttpError(400, "invalid_ads", `ads.provider must be one of: ${PROVIDERS.join(", ")}.`);
  }
  if (provider === "none") return { provider: "none", scriptUrl: "" };

  let u;
  try {
    u = new URL(String((input && input.scriptUrl) || ""));
  } catch {
    throw new HttpError(400, "invalid_ads", "ads.scriptUrl must be an absolute https URL.");
  }
  const allowed = String((env && env.ADS_SCRIPT_ALLOWLIST) || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (u.protocol !== "https:" || u.username || u.password || u.href.length > 500) {
    throw new HttpError(400, "invalid_ads", "ads.scriptUrl must be an https URL under 500 characters.");
  }
  if (!allowed.includes(u.hostname.toLowerCase())) {
    throw new HttpError(400, "ads_host_not_allowed", "That script host is not on Envizion's approved ad-script list.");
  }
  return { provider: "script", scriptUrl: u.href };
}
