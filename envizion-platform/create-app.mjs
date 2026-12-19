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

const htmlName = name.replace(/[&<>"']/g, function (character) {
  return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character];
});

const files = {
  "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
  "README.md": "# " + name + "\n\nStatus: Planned.\n\nDefine the business problem, actors, workflows, data ownership and completion requirements before implementing the product.\n",
  "index.html": "<!doctype html>\n" +
    "<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<meta name=\"description\" content=\"Independent ENVIZION application\"><title>" + htmlName + "</title>" +
    "<style>:root{font-family:system-ui,sans-serif;color:#172033;background:#f5f7fb}body{margin:0;padding:32px}" +
    "main{max-width:960px;margin:auto;background:#fff;padding:28px;border:1px solid #e5e9f0;border-radius:12px}h1{margin-top:0}</style>" +
    "</head><body><main id=\"app\"><h1>" + htmlName + "</h1><p>This application scaffold is not a functional product yet.</p></main>" +
    "<script>const root=document.getElementById(\"app\");root.dataset.application=" + JSON.stringify(slug) + ";</script>" +
    "</body></html>\n",
  "worker.js": "/* Separate server-side Worker. Implement and test application routes before deployment. */\n" +
    "export default { async fetch() { return Response.json({ ok: false, code: \"APPLICATION_NOT_IMPLEMENTED\", message: \"This application is still planned.\" }, { status: 501 }); } };\n",
  "database/README.md": "# Application database\n\nDefine application-owned tables, tenant keys and ordered migrations here. Every business record must be tenant-scoped.\n",
  "ai/system-prompt.md": "# Application system prompt\n\nStatus: Draft. Define the application's narrow purpose, limits, supported workflows and refusal behaviour. Do not grant tools or permissions through prompt text alone.\n",
  "ai/tools.json": JSON.stringify({ tools: [] }, null, 2) + "\n",
  "ai/context-schema.json": JSON.stringify({ type: "object", properties: {}, additionalProperties: false }, null, 2) + "\n",
  "ai/permissions.json": JSON.stringify({ tools: {}, confirmationRequired: [] }, null, 2) + "\n",
  "integrations/README.md": "# Integrations\n\nDocument provider adapters, scopes, webhooks and retry/idempotency behaviour. Keep provider credentials server-side.\n",
  "tests/README.md": "# Tests\n\nAdd unit, functional, tenant-isolation, permission and integration tests. Do not mark the app complete because the page renders.\n",
  "configuration/default.json": JSON.stringify({ enabled: false }, null, 2) + "\n"
};

for (const [relative, content] of Object.entries(files)) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, { flag: "wx" });
}

console.log("Created planned application scaffold at " + path.relative(process.cwd(), root));
console.log("The new application remains Planned until its backend, data, permissions and tests are implemented.");
