import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

function databaseStub() {
  return {
    prepare: function () {
      return {
        first: async function () { return { ok: 1 }; },
        run: async function () { return { success: true }; },
        all: async function () { return { results: [] }; }
      };
    },
    batch: async function () { return []; }
  };
}

test("health endpoint confirms a reachable D1 binding", async function () {
  const request = new Request("https://platform.test/api/v1/health");
  const response = await worker.fetch(request, { DB: databaseStub() });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.database, "connected");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
});

test("requests from an unapproved browser origin are rejected", async function () {
  const request = new Request("https://platform.test/api/v1/health", {
    headers: { Origin: "https://unexpected.example" }
  });
  const response = await worker.fetch(request, { DB: databaseStub(), APP_ORIGINS: "https://trusted.example" });
  const body = await response.json();
  assert.equal(response.status, 403);
  assert.equal(body.error.code, "ORIGIN_REJECTED");
});

test("unauthenticated private endpoints do not return workspace data", async function () {
  const request = new Request("https://platform.test/api/v1/me");
  const response = await worker.fetch(request, { DB: databaseStub() });
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error.code, "AUTH_REQUIRED");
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

test("Firebase session exchange rejects requests without an ID token", async function () {
  const response = await worker.fetch(new Request("https://platform.test/api/v1/auth/firebase-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  }), { DB: databaseStub(), FIREBASE_PROJECT_ID: "envizionwork" });
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error.code, "FIREBASE_TOKEN_REQUIRED");
});

test("legacy password-based account endpoints are disabled", async function () {
  for (const path of ["/api/v1/auth/register", "/api/v1/auth/login"]) {
    const response = await worker.fetch(new Request("https://platform.test" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    }), { DB: databaseStub() });
    assert.equal(response.status, 410);
  }
});

test("Firebase session exchange rejects requests without an ID token", async function () {
  const response = await worker.fetch(new Request("https://platform.test/api/v1/auth/firebase-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  }), { DB: databaseStub(), FIREBASE_PROJECT_ID: "envizionwork" });
  const body = await response.json();
  assert.equal(response.status, 401);
  assert.equal(body.error.code, "FIREBASE_TOKEN_REQUIRED");
});

test("legacy password-based account endpoints are disabled", async function () {
  for (const path of ["/api/v1/auth/register", "/api/v1/auth/login"]) {
    const response = await worker.fetch(new Request("https://platform.test" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    }), { DB: databaseStub() });
    assert.equal(response.status, 410);
  }
});
