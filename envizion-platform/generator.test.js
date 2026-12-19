import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const generatorPath = fileURLToPath(new URL("./create-app.mjs", import.meta.url));

test("new application scaffolds use a single HTML frontend and a separate Worker", function () {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "envizion-generator-"));
  try {
    execFileSync(process.execPath, [
      generatorPath,
      "--slug", "sample-application",
      "--name", "Sample Application",
      "--category", "Testing"
    ], { cwd: temporaryRoot, stdio: "pipe" });

    const appRoot = path.join(temporaryRoot, "applications", "sample-application");
    const htmlPath = path.join(appRoot, "index.html");
    const html = fs.readFileSync(htmlPath, "utf8");

    assert.equal(fs.existsSync(path.join(appRoot, "worker.js")), true);
    assert.equal((html.match(/<style>/gi) || []).length, 1);
    assert.equal((html.match(/<script>/gi) || []).length, 1);
    assert.doesNotMatch(html, /<link[^>]+stylesheet/i);
    assert.doesNotMatch(html, /<script[^>]+src=/i);
    assert.equal(fs.existsSync(path.join(appRoot, "frontend")), false);
    assert.equal(fs.existsSync(path.join(appRoot, "app.js")), false);
    assert.equal(fs.existsSync(path.join(appRoot, "styles.css")), false);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
