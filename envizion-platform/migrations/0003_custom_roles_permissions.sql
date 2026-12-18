PRAGMA foreign_keys = OFF;

ALTER TABLE business_memberships RENAME TO business_memberships_old;

CREATE TABLE business_memberships (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','suspended')),
  created_at TEXT NOT NULL,
  UNIQUE (business_id, user_id)
);

INSERT INTO business_memberships (id,business_id,user_id,role_key,status,created_at)
SELECT id,business_id,user_id,role_key,status,created_at FROM business_memberships_old;

DROP TABLE business_memberships_old;

CREATE INDEX IF NOT EXISTS idx_memberships_user ON business_memberships(user_id, status);

CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'business'
);

CREATE TABLE IF NOT EXISTS business_roles (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (business_id, role_key)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (business_id, role_key, permission_code)
);

CREATE TABLE IF NOT EXISTS membership_permission_overrides (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  effect TEXT NOT NULL CHECK (effect IN ('allow','deny')),
  updated_by TEXT NOT NULL REFERENCES users(id),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (business_id, user_id, permission_code)
);

INSERT OR IGNORE INTO permissions (code,description,scope) VALUES
('business:read','View the active business profile.','business'),
('business:update','Update business identity and regional settings.','business'),
('members:read','View business membership records.','business'),
('members:manage','Manage business roles and member access.','business'),
('apps:read','View the application catalogue and installations.','business'),
('apps:install','Install applications that are published and entitled.','business'),
('apps:use','Open and use permitted installed applications.','business'),
('apps:use:finance','Use finance applications when separately enabled.','business'),
('reports:read','View authorised business reports.','business'),
('billing:read','View business subscription information.','business'),
('audit:read','View business audit history.','business'),
('settings:manage','Manage business settings.','business');

CREATE INDEX IF NOT EXISTS idx_business_roles ON business_roles(business_id, role_key);
CREATE INDEX IF NOT EXISTS idx_role_permissions ON role_permissions(business_id, role_key);
CREATE INDEX IF NOT EXISTS idx_permission_overrides ON membership_permission_overrides(business_id, user_id);

PRAGMA foreign_keys = ON;
