#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

function readArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

const slug = readArg("--slug").trim().toLowerCase();
const name = readArg("--name").trim();
const category = readArg("--category").trim() || "Uncategorised";

if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error("Use --slug with lowercase letters, numbers and hyphens.");
  process.exit(1);
}
if (name.length < 2 || name.length > 100) {
  console.error("Provide --name with 2 to 100 characters.");
  process.exit(1);
}

const root = path.resolve(process.cwd(), "applications", slug);
if (fs.existsSync(root)) {
  console.error("Refusing to overwrite an existing application: " + root);
  process.exit(1);
}

const manifest = {
  id: slug,
  name: name,
  description: "Describe the application's specific business purpose.",
  category: category,
  version: "0.1.0",
  lifecycle: "planned",
  entrypoint: null,
  dependencies: [],
  permissions: [],
  subscription: { plan: "not_configured", required: false },
  dataOwnership: { tenantScoped: true, authoritativeRecords: [] },
  ai: {
    systemPrompt: "ai/system-prompt.md",
    tools: "ai/tools.json",
    contextSchema: "ai/context-schema.json",
    permissions: "ai/permissions.json"
  }
};

const files = {
  "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
  "README.md": "# " + name + "\n\nStatus: Planned.\n\nDefine the business problem, actors, workflows, data ownership and completion requirements before implementing pages.\n",
  "frontend/index.html": "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + name + "</title><link rel=\"stylesheet\" href=\"styles.css\"></head><body><main id=\"app\"><h1>" + name + "</h1><p>This application scaffold is not a functional product yet.</p></main><script type=\"module\" src=\"app.js\"></script></body></html>\n",
  "frontend/app.js": "const root = document.getElementById('app');\nroot.dataset.application = " + JSON.stringify(slug) + ";\n",
  "frontend/styles.css": "/* Application-specific styles. Keep the shared ENVIZION design tokens. */\n",
  "backend/README.md": "# Backend\n\nDefine the application's API routes, validation, authorization, services and error contracts here. Enforce business scope in every database query.\n",
  "backend/controllers/README.md": "# Controllers\n\nRequest handlers for this application.\n",
  "backend/services/README.md": "# Services\n\nApplication-owned business logic. Keep authoritative records in this application's data domain.\n",
  "backend/validators/README.md": "# Validators\n\nValidate all request input on the server.\n",
  "backend/routes/README.md": "# Routes\n\nVersioned application API routes.\n",
  "database/schema/README.md": "# Schema\n\nDocument application-owned tables and tenant keys.\n",
  "database/migrations/README.md": "# Migrations\n\nAdd ordered, reversible schema migrations.\n",
  "database/seeds/README.md": "# Seeds\n\nOnly non-sensitive reference data. Never seed fake customer transactions.\n",
  "ai/system-prompt.md": "# Application system prompt\n\nStatus: Draft. Define the application's narrow purpose, limits, supported workflows and refusal behaviour. Do not grant tools or permissions through prompt text alone.\n",
  "ai/tools.json": "{\n  \"tools\": []\n}\n",
  "ai/context-schema.json": "{\n  \"type\": \"object\",\n  \"properties\": {},\n  \"additionalProperties\": false\n}\n",
  "ai/permissions.json": "{\n  \"tools\": {},\n  \"confirmationRequired\": []\n}\n",
  "mathematics/calculations/README.md": "# Calculations\n\nUse the shared deterministic mathematics service. Define calculation identifiers, units, precision and test vectors.\n",
  "integrations/README.md": "# Integrations\n\nDocument provider adapters, scopes, webhooks and retry/idempotency behaviour.\n",
  "tests/README.md": "# Tests\n\nAdd unit, functional, tenant-isolation, permission and integration tests. Do not mark the app complete because the page renders.\n",
  "documentation/README.md": "# Documentation\n\nDocument user workflows, administrator configuration, API and limitations.\n",
  "configuration/default.json": "{\n  \"enabled\": false\n}\n"
};

for (const [relative, content] of Object.entries(files)) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, { flag: "wx" });
}

console.log("Created planned application scaffold at " + path.relative(process.cwd(), root));
console.log("The new application remains Planned until its backend, data, permissions and tests are implemented.");
