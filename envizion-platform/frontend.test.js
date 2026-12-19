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
});
