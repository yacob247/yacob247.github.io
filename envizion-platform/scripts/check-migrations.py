#!/usr/bin/env python3
"""Apply ENVIZION D1 migrations to an in-memory SQLite database and validate the schema."""

from pathlib import Path
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"


def main() -> int:
    migration_files = sorted(MIGRATIONS.glob("[0-9]*.sql"))
    if not migration_files:
        raise RuntimeError("No numbered SQL migrations were found.")

    connection = sqlite3.connect(":memory:")
    connection.execute("PRAGMA foreign_keys = ON")

    try:
        for migration in migration_files:
            sql = migration.read_text(encoding="utf-8")
            if "PRAGMA FOREIGN_KEYS =" in sql.upper():
                raise RuntimeError(
                    f"{migration.name}: leave foreign-key enforcement at D1's default; do not toggle it inside a migration."
                )
            connection.executescript(sql)
            print(f"PASS  applied {migration.name}")

        required_tables = {
            "users",
            "businesses",
            "business_memberships",
            "sessions",
            "applications",
            "business_app_installations",
            "app_entitlements",
            "business_settings",
            "notifications",
            "audit_events",
            "auth_attempts",
            "permissions",
            "business_roles",
            "role_permissions",
            "membership_permission_overrides",
        }
        actual_tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        missing = sorted(required_tables - actual_tables)
        if missing:
            raise RuntimeError("Missing required tables: " + ", ".join(missing))

        if connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='business_memberships_old'"
        ).fetchone():
            raise RuntimeError("Temporary membership rebuild table was not removed.")

        seeded_workspace = connection.execute(
            "SELECT slug,status FROM applications WHERE slug='envizion-workspace'"
        ).fetchone()
        if seeded_workspace != ("envizion-workspace", "functional_prototype"):
            raise RuntimeError("The ENVIZION workspace registry seed is missing or incorrect.")

        # Exercise the custom-role relationship in a throwaway in-memory tenant.
        now = "2026-12-19T00:00:00.000Z"
        user_id = "test-user"
        business_id = "test-business"
        custom_role = "custom-inventory-supervisor"
        connection.execute(
            "INSERT INTO users (id,email,display_name,password_salt,password_hash,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?)",
            (user_id, "test@example.invalid", "Test User", "salt", "hash", now, now),
        )
        connection.execute(
            "INSERT INTO businesses (id,name,slug,created_at,updated_at) VALUES (?,?,?,?,?)",
            (business_id, "Test Business", "test-business", now, now),
        )
        connection.execute(
            "INSERT INTO business_memberships (id,business_id,user_id,role_key,created_at) "
            "VALUES (?,?,?,?,?)",
            ("test-membership", business_id, user_id, custom_role, now),
        )
        connection.execute(
            "INSERT INTO business_roles (id,business_id,role_key,name,is_system,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?)",
            ("test-role", business_id, custom_role, "Inventory Supervisor", 0, now, now),
        )
        permission = "app:inventory-manager:stock.adjust"
        connection.execute(
            "INSERT INTO permissions (code,description,scope) VALUES (?,?,?)",
            (permission, "Adjust inventory stock", "application"),
        )
        connection.execute(
            "INSERT INTO role_permissions (business_id,role_key,permission_code,created_at) "
            "VALUES (?,?,?,?)",
            (business_id, custom_role, permission, now),
        )
        connection.execute(
            "INSERT INTO membership_permission_overrides "
            "(business_id,user_id,permission_code,effect,updated_by,updated_at) VALUES (?,?,?,?,?,?)",
            (business_id, user_id, permission, "deny", user_id, now),
        )
        connection.commit()

        violations = connection.execute("PRAGMA foreign_key_check").fetchall()
        if violations:
            raise RuntimeError("Foreign-key violations found: " + repr(violations))

        print("PASS  required tables and workspace seed")
        print("PASS  custom role, application permission and member override")
        print("PASS  foreign-key integrity")
        print(f"SUCCESS  {len(migration_files)} migrations validated.")
        return 0
    finally:
        connection.close()


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # Report a compact failure for CI and local use.
        print("MIGRATION CHECK FAILED: " + str(exc), file=sys.stderr)
        raise SystemExit(1)
