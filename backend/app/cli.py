"""Commands for the administrator. Run: python -m app.cli --help"""
import argparse
import getpass
import re
from pathlib import Path

from sqlalchemy import select

from app.core.db import SessionLocal
from app.core.logs import audit, setup_logging
from app.core.security import hash_pin
from app.jobs import nightly, scheduler
from app.models import Account, Admin
from app.schemas.admin import MIN_PASSWORD
from app.schemas.common import clean_phone
from app.services import lockout
from app.services.admin.invites import create_invite
from app.services.admin.people import find_by_login, lock_key
from app.services.auth import close_sessions, find_user_by_phone
from app.services.backup import read_backup, restore_shop
from app.services.context import writing


def reset_pin(phone: str, pin: str) -> None:
    """Set a new PIN for someone who forgot it and log them out everywhere."""
    if not re.fullmatch(r"[0-9]{4}", pin):
        raise SystemExit("PIN must be 4 digits")
    with SessionLocal() as db:
        user = find_user_by_phone(db, clean_phone(phone))
        if user is None:
            raise SystemExit("User not found")
        with writing(db, user.account_id, None):
            user.pin_hash = hash_pin(pin)
            close_sessions(db, user.id)
        lockout.clear_phone(user.phone)
        audit("pin.reset_by_admin", user, user.id)


def create_admin(login: str, password: str) -> None:
    """Create a main administrator, or give an existing one a new password and open the access."""
    if len(password) < MIN_PASSWORD:
        raise SystemExit(f"The password must have at least {MIN_PASSWORD} characters")
    with SessionLocal() as db:
        admin = find_by_login(db, login) or Admin(login=login)
        admin.password_hash = hash_pin(password)
        admin.is_main = admin.is_active = True
        db.add(admin)
        db.commit()
        # Somebody who forgot the password has probably locked the login by trying.
        lockout.clear_phone(lock_key(login))
        audit("admin.create", target=admin.id)


def list_shops() -> None:
    """Print the id, name, last backup time and state of every shop."""
    with SessionLocal() as db:
        for shop in db.scalars(select(Account).order_by(Account.created_at)):
            print(shop.id, shop.name, shop.last_backup_at or "no backup", shop.status)


def restore(path: Path) -> None:
    """Restore one shop after the administrator confirms it."""
    saved = read_backup(path)
    print(f"Shop: {saved['name']} ({saved['account_id']})\nSaved at: {saved['made_at']}")
    print("Records made later will be marked as deleted. Other shops are not touched.")
    if input('Type "yes" to continue: ') != "yes":
        raise SystemExit("Cancelled")
    with SessionLocal() as db:
        restore_shop(db, path)
    print("Restored")


def main() -> None:
    """Read the command and run it."""
    parser = argparse.ArgumentParser(description="Dokonim administrator commands")
    commands = parser.add_subparsers(dest="command", required=True)
    invite = commands.add_parser("invite", help="create an invite code for a new shop")
    invite.add_argument("--note", default="", help="for example the shop name")
    pin = commands.add_parser("reset-pin", help="set a new PIN for a user")
    pin.add_argument("phone")
    admin = commands.add_parser("admin", help="create an administrator or change the password")
    admin.add_argument("login")
    commands.add_parser("schedule", help="wait and do the night work every night at 02:00")
    commands.add_parser("shops", help="list shops")
    commands.add_parser("nightly", help="back up all shops and clean technical data")
    back = commands.add_parser("restore", help="return one shop to a backup")
    back.add_argument("file", type=Path)
    args = parser.parse_args()

    setup_logging()
    if args.command == "invite":
        with SessionLocal() as db:
            print(create_invite(db, args.note).code)
    elif args.command == "admin":
        question = f"New password (at least {MIN_PASSWORD} characters): "
        create_admin(args.login, getpass.getpass(question))
        print("Saved")
    elif args.command == "schedule":
        scheduler.run_forever()
    elif args.command == "reset-pin":
        reset_pin(args.phone, getpass.getpass("New 4-digit PIN: "))
        print("PIN changed")
    elif args.command == "shops":
        list_shops()
    elif args.command == "nightly":
        raise SystemExit(1 if nightly.run() else 0)
    elif args.command == "restore":
        restore(args.file)


if __name__ == "__main__":
    main()
