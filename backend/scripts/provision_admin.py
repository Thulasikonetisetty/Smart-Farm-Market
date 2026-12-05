"""
Secure Administrator Provisioning Script for Smart Farm Market Link.
Public registration for administrators is strictly disabled; run this CLI
script with secure environment access to provision an admin user.

Usage:
  python scripts/provision_admin.py --email admin@example.invalid --mobile 9000000000
"""

import argparse
from getpass import getpass
from pathlib import Path
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.security import hash_password
from app.db.database import get_db, utc_now_iso


def provision_admin(email: str, mobile: str, password: str) -> None:
    if len(password) < 10:
        raise ValueError("Admin password must be at least 10 characters long.")

    db = get_db()
    existing = db.get_user_by_email(email.strip().lower())
    if existing:
        raise ValueError(f"User with email '{email}' already exists (role={existing['role']}).")

    now = utc_now_iso()
    admin_id = str(uuid.uuid4())
    db.execute(
        """
        INSERT INTO users (id, email, mobile_number, password_hash, role, preferred_language, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'admin', 'en', 1, ?, ?)
        """,
        (admin_id, email.strip().lower(), mobile.strip(), hash_password(password), now, now),
    )
    print(f"Provisioned admin account: {email} (id={admin_id})")


def main() -> None:
    parser = argparse.ArgumentParser(description="Provision an admin account securely.")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--mobile", required=True, help="Admin mobile number")
    args = parser.parse_args()
    password = getpass("Admin password (min 10 characters): ")
    confirmation = getpass("Confirm admin password: ")
    if password != confirmation:
        parser.error("Passwords do not match.")
    provision_admin(args.email, args.mobile, password)


if __name__ == "__main__":
    main()
