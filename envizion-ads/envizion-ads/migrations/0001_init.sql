CREATE TABLE publishers (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash   TEXT PRIMARY KEY,
  publisher_id TEXT NOT NULL REFERENCES publishers(id) ON DELETE CASCADE,
  csrf_token   TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX idx_sessions_publisher ON sessions(publisher_id);

CREATE TABLE sites (
  id                  TEXT PRIMARY KEY,
  publisher_id        TEXT NOT NULL REFERENCES publishers(id) ON DELETE CASCADE,
  hostname            TEXT NOT NULL,
  origin              TEXT,
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','suspended')),
  enabled             INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  verification_token  TEXT NOT NULL,
  verified_at         TEXT,
  verification_method TEXT,
  scope_type          TEXT NOT NULL DEFAULT 'hostname' CHECK (scope_type IN ('hostname','exact_url','path_prefix')),
  scope_value         TEXT,
  access_policy       TEXT NOT NULL DEFAULT 'open' CHECK (access_policy IN ('open','alternative','restricted')),
  publisher_name      TEXT NOT NULL DEFAULT '',
  policy_url          TEXT NOT NULL DEFAULT '',
  alt_url             TEXT NOT NULL DEFAULT '',
  ad_provider         TEXT NOT NULL DEFAULT 'none',
  ad_script_url       TEXT NOT NULL DEFAULT '',
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  UNIQUE (publisher_id, hostname)
);
CREATE UNIQUE INDEX idx_sites_verified_hostname ON sites(hostname) WHERE status = 'verified';
CREATE INDEX idx_sites_hostname ON sites(hostname);
CREATE INDEX idx_sites_publisher ON sites(publisher_id);

CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id   TEXT,
  site_id    TEXT,
  action     TEXT NOT NULL,
  detail     TEXT
);
CREATE INDEX idx_audit_site ON audit_log(site_id, id);

CREATE TABLE metrics (
  site_id TEXT NOT NULL,
  day     TEXT NOT NULL,
  metric  TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (site_id, day, metric)
);

CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);
