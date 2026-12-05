"""Promote one existing local SQLite farmer account to administrator.

This is an offline backend CLI operation. There is no public API route for it.
It changes only users.role after an interactive, email-specific confirmation.
"""

import argparse
from contextlib import closing
from pathlib import Path
import sqlite3
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings


def _local_database_path() -> Path:
    settings = get_settings()
    if settings.data_backend_mode != "local":
        raise RuntimeError(
            "Farmer promotion supports local SQLite only; DATA_BACKEND_MODE must be 'local'."
        )

    db_path = Path(settings.local_sqlite_path).expanduser()
    if not db_path.is_absolute():
        db_path = Path(__file__).resolve().parents[1] / db_path
    db_path = db_path.resolve()
    if not db_path.is_file():
        raise FileNotFoundError(
            f"SQLite database not found at {db_path}; refusing to create a new database."
        )
    return db_path


def promote_farmer_to_admin(email: str) -> None:
    target_email = email.strip()
    if not target_email:
        raise ValueError("An account email is required.")

    db_path = _local_database_path()
    confirmation = input(
        f"This changes only the role for {target_email}.\n"
        f"Type exactly 'PROMOTE {target_email}' to continue: "
    )
    if confirmation != f"PROMOTE {target_email}":
        raise ValueError("Confirmation did not match; no database change was made.")

    with closing(sqlite3.connect(str(db_path), timeout=10, isolation_level=None)) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("BEGIN IMMEDIATE")
        try:
            user = conn.execute(
                "SELECT id, email, role FROM users WHERE LOWER(email) = LOWER(?)",
                (target_email,),
            ).fetchone()
            if user is None:
                raise ValueError("No account with that email exists in this local database.")
            # Check role and update atomically so another role cannot be promoted.
            user_id, stored_email, role = user
            if role != "farmer":
                raise ValueError(
                    f"Account {stored_email} has role '{role}', not 'farmer'; no change was made."
                )

            cursor = conn.execute(
                "UPDATE users SET role = 'admin' WHERE id = ? AND role = 'farmer'",
                (user_id,),
            )
            if cursor.rowcount != 1:
                raise RuntimeError("Account role changed during promotion; no update was committed.")
            conn.commit()
        except Exception:
            conn.rollback()
            raise

    print(f"Promoted existing account {stored_email} to admin (id={user_id}).")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Promote an existing local SQLite farmer account to admin."
    )
    parser.add_argument("--email", required=True, help="Email of the existing farmer account")
    args = parser.parse_args()
    promote_farmer_to_admin(args.email)


if __name__ == "__main__":
    main()
