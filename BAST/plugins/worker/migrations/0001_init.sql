PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS sites (
  site_id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  owner_email TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','disabled')),
  verification_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  verified_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_uid);
CREATE TABLE IF NOT EXISTS entitlements (
  owner_uid TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','suspended','revoked')),
  activated_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(owner_uid, plugin_id)
);
CREATE TABLE IF NOT EXISTS site_plugins (
  site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
  plugin_id TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(site_id, plugin_id)
);
CREATE TABLE IF NOT EXISTS payment_claims (
  claim_id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  owner_email TEXT NOT NULL DEFAULT '',
  plugin_id TEXT NOT NULL,
  site_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_claims_owner ON payment_claims(owner_uid, status);
CREATE TABLE IF NOT EXISTS usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_site_date ON usage_log(site_id, created_at);
