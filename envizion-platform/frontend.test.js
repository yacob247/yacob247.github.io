import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("./public/index.html", import.meta.url), "utf8");

test("ENVIZION workspace has one inline stylesheet and one inline browser script", function () {
  const styles = Array.from(html.matchAll(/<style>([\s\S]*?)<\/style>/gi));
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi));
  assert.equal(styles.length, 1, "The workspace must keep its CSS in the single HTML page.");
  assert.equal(scripts.length, 1, "The workspace must keep its browser JavaScript in the single HTML page.");
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet/i);
  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /styles\.css|app\.js|config\.js/);
  assert.doesNotThrow(function () { new vm.Script(scripts[0][1]); }, "Inline browser JavaScript must parse.");
  for (const id of ["mobile-nav-toggle","sidebar-scrim","profile-form","account-name","mark-all-notifications","audit-list","admin-app-search","admin-applications"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "Required workspace control is missing: " + id);
  }
  assert.match(styles[0][1], /@media\s*\(max-width:\s*820px\)/, "The workspace must provide a mobile navigation layout.");
  assert.doesNotMatch(html, /\\sstyle=["']/i, "Inline style attributes are blocked by the strict Content Security Policy.");
});

test("profile and notification write APIs reject unauthenticated requests", async function () {
  const cases = [
    { path: "/api/v1/settings/account", method: "PATCH", payload: { displayName: "Updated User" } },
    { path: "/api/v1/notifications/read-all", method: "POST", payload: {} },
    { path: "/api/v1/notifications/not-a-real-id/read", method: "PATCH", payload: {} }
  ];
  for (const item of cases) {
    const response = await worker.fetch(new Request("https://platform.test" + item.path, {
      method: item.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item.payload)
    }), { DB: databaseStub() });
    const body = await response.json();
    assert.equal(response.status, 401, item.path + " must require a signed-in session");
    assert.equal(body.error.code, "AUTH_REQUIRED");
  }
});
