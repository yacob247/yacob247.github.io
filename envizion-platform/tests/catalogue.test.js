import test from "node:test";
import assert from "node:assert/strict";
import { APPLICATION_CATALOGUE } from "../src/catalogue.js";

test("catalogue contains a broad set of independent applications", function () {
  assert.ok(APPLICATION_CATALOGUE.length >= 200, "Catalogue should include the major applications from the specification.");
});

test("application slugs are unique and safe", function () {
  const slugs = APPLICATION_CATALOGUE.map(function (app) { return app.slug; });
  assert.equal(new Set(slugs).size, slugs.length);
  slugs.forEach(function (slug) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });
});

test("catalogue entries have separate manifests and planned lifecycle", function () {
  APPLICATION_CATALOGUE.forEach(function (app) {
    assert.ok(app.manifest);
    assert.equal(app.manifest.id, app.slug);
    assert.equal(app.manifest.independent, true);
    assert.equal(app.status, "planned");
  });
});

test("there is no universal point-of-sale product", function () {
  const slugs = APPLICATION_CATALOGUE.map(function (app) { return app.slug; });
  assert.equal(slugs.includes("point-of-sale"), false);
  assert.ok(slugs.includes("restaurant-pos"));
  assert.ok(slugs.includes("retail-pos"));
  assert.ok(slugs.includes("salon-pos"));
  assert.ok(slugs.includes("gym-pos"));
});
