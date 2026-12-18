import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
}

import {
  canManageBusiness,
  constantTimeEqual,
  createPasswordHash,
  hasPermission,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  parseCookies,
  slugify,
  verifyPassword
} from "../src/security.js";

test("email normalisation and validation", function () {
  assert.equal(normalizeEmail("  Person@Example.COM "), "person@example.com");
  assert.equal(isValidEmail("person@example.com"), true);
  assert.equal(isValidEmail("invalid-address"), false);
});

test("password length policy rejects short and overlong values", function () {
  assert.equal(isValidPassword("short"), false);
  assert.equal(isValidPassword("correct horse battery staple"), true);
  assert.equal(isValidPassword("a".repeat(129)), false);
});

test("password derivation verifies the original password", async function () {
  const record = await createPasswordHash("correct horse battery staple");
  assert.equal(await verifyPassword("correct horse battery staple", record.salt, record.hash), true);
  assert.equal(await verifyPassword("incorrect password", record.salt, record.hash), false);
});

test("constant-time comparison returns expected equality results", function () {
  assert.equal(constantTimeEqual("same-value", "same-value"), true);
  assert.equal(constantTimeEqual("same-value", "different"), false);
  assert.equal(constantTimeEqual("", ""), true);
});

test("cookie parser handles multiple values", function () {
  const parsed = parseCookies("one=alpha; envizion_csrf=csrf123; envizion_session=session456");
  assert.equal(parsed.envizion_csrf, "csrf123");
  assert.equal(parsed.envizion_session, "session456");
});

test("business slug generation is stable and safe", function () {
  assert.equal(slugify("  Café & Coffee  "), "cafe-coffee");
  assert.equal(slugify("!!!"), "business");
});

test("business role permissions follow the baseline matrix", function () {
  assert.equal(canManageBusiness("owner"), true);
  assert.equal(canManageBusiness("business_admin"), true);
  assert.equal(canManageBusiness("employee"), false);
  assert.equal(hasPermission("owner", "anything"), true);
  assert.equal(hasPermission("business_admin", "apps:install"), true);
  assert.equal(hasPermission("employee", "apps:install"), false);
});
