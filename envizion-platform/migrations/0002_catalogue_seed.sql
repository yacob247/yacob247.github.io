-- The Worker also performs idempotent catalogue seeding from src/catalogue.js.
-- This migration intentionally contains only the platform's internal workspace entry.
INSERT OR IGNORE INTO applications (
  id, slug, name, description, category, version, status,
  frontend_status, backend_status, database_status, ai_status,
  tests_status, documentation_status, subscription_status,
  entrypoint, manifest_json, created_at, updated_at
) VALUES (
  'app_envizion_workspace',
  'envizion-workspace',
  'ENVIZION Workspace',
  'The central account, business and application-launching environment.',
  'Platform',
  '0.1.0',
  'functional_prototype',
  'functional_prototype',
  'in_development',
  'in_development',
  'not_started',
  'in_development',
  'in_development',
  'not_configured',
  '/',
  '{"id":"envizion-workspace","name":"ENVIZION Workspace","category":"Platform","version":"0.1.0","lifecycle":"functional_prototype","independent":false}',
  datetime('now'),
  datetime('now')
);
