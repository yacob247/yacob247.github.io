import { env, exports } from "cloudflare:workers";
import { describe, it, expect, beforeAll } from "vitest";
import { parseScope, matchesScope } from "../src/publishers/scope.js";
import { normaliseHostname, originAllowedForSite } from "../src/security/hosts.js";
import { safeReturnPath, consentState, adsAllowed } from "../src/consent/consent.js";
import { validateAdSettings } from "../src/advertising/providers.js";
import { extractVerificationValue, expectedValue } from "../src/verification/verify.js";
import { applyD1Migrations } from "cloudflare:test";

const CONTROL = "https://envizion-ads.example.workers.dev";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

const get = (path, init) => exports.default.fetch(new Request(CONTROL + path, init));


describe("homepage ownership verification", () => {
  it("extracts the exact Envizion meta tag regardless of attribute order or casing", () => {
    const token = "envizion-site-verification-test-token";
    const html = '<!doctype html><html><head><META content="' + expectedValue(token) + '" name="envizion-verification"></head></html>';
    expect(extractVerificationValue(html)).toBe(expectedValue(token));
  });

  it("does not accept a different meta name or a token in page text", () => {
    expect(extractVerificationValue('<meta name="other" content="envizion-site-verification-test">')).toBe("");
    expect(extractVerificationValue('<p>envizion-site-verification-test</p>')).toBe("");
  });
});

describe("scope", () => {
  const u = (p) => new URL("https://x.com" + p);
  it("matches hostname, prefix and exact scopes", () => {
    expect(matchesScope(u("/a"), parseScope({ type: "hostname" }))).toBe(true);
    const prefix = parseScope({ type: "path_prefix", value: "/blog" });
    expect(matchesScope(u("/blog"), prefix)).toBe(true);
    expect(matchesScope(u("/blog/x"), prefix)).toBe(true);
    expect(matchesScope(u("/blogger"), prefix)).toBe(false);
    const exact = parseScope({ type: "exact_url", value: "/pricing" });
    expect(matchesScope(u("/pricing?utm=1"), exact)).toBe(true);
    expect(matchesScope(u("/pricing/x"), exact)).toBe(false);
  });
});

describe("privacy and advertising", () => {
  it("privacy opt-out overrides a previously granted consent cookie", () => {
    const request = new Request("https://site.example/", { headers: { Cookie: "envizion_consent=granted", "Sec-GPC": "1" } });
    expect(consentState(request)).toEqual({ choice: "granted", signal: true });
    expect(adsAllowed(request)).toBe(false);
  });
  it("does not allow an ad script host outside the operator allowlist", () => {
    expect(() => validateAdSettings({ ADS_SCRIPT_ALLOWLIST: "ads.example" }, { provider: "script", scriptUrl: "https://evil.example/ad.js" })).toThrow();
  });
  it("allows only HTTPS scripts on an explicitly approved host", () => {
    expect(validateAdSettings({ ADS_SCRIPT_ALLOWLIST: "ads.example" }, { provider: "script", scriptUrl: "https://ads.example/ad.js" }).provider).toBe("script");
    expect(() => validateAdSettings({ ADS_SCRIPT_ALLOWLIST: "ads.example" }, { provider: "script", scriptUrl: "http://ads.example/ad.js" })).toThrow();
  });
});

describe("hosts", () => {
  it("rejects IPs and local names", () => {
    expect(normaliseHostname("https://Example.com/path")).toBe("example.com");
    expect(normaliseHostname("127.0.0.1")).toBeNull();
    expect(normaliseHostname("localhost")).toBeNull();
  });
  it("only allows origins on the same domain", () => {
    expect(originAllowedForSite("www.example.com", "origin.example.com", {})).toBe(true);
    expect(originAllowedForSite("www.example.com", "evil.com", {})).toBe(false);
    expect(originAllowedForSite("www.example.com", "www.example.com", {})).toBe(false);
  });
  it("blocks open redirects", () => {
    expect(safeReturnPath("//evil.com")).toBe("/");
    expect(safeReturnPath("/ok?a=1")).toBe("/ok?a=1");
  });
});

describe("worker", () => {
  it("reports health", async () => {
    const r = await get("/health");
    const body = await r.json();
    expect(r.status).toBe(200);
    expect(body.bindings.DB).toBe(true);
  });
  it("does not proxy unconnected hostnames", async () => {
    const r = await exports.default.fetch(new Request("https://unknown-site.com/"));
    expect(r.status).toBe(404);
  });
  it("does not allow registration with a password longer than the accepted limit", async () => {
    const r = await get("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "long@b.com", password: "x".repeat(129) }) });
    expect(r.status).toBe(400);
  });
  it("requires sign-in for the API", async () => {
    expect((await get("/api/sites")).status).toBe(401);
  });
  it("registers, adds a site as pending, and cannot enable before verification", async () => {
    const reg = await get("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com", password: "correct horse battery" }),
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get("Set-Cookie").split(";")[0];
    const me = await (await get("/api/me", { headers: { Cookie: cookie } })).json();
    const h = { "Content-Type": "application/json", Cookie: cookie, "X-CSRF-Token": me.csrfToken };

    const created = await get("/api/sites", { method: "POST", headers: h, body: JSON.stringify({ url: "https://www.example.com" }) });
    expect(created.status).toBe(201);
    const { site } = await created.json();
    expect(site.status).toBe("pending");

    const noCsrf = await get("/api/sites", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: "{}" });
    expect(noCsrf.status).toBe(403);

    const enable = await get(`/api/sites/${site.id}`, { method: "PATCH", headers: h, body: JSON.stringify({ enabled: true }) });
    expect(enable.status).toBe(409);
  });
});
