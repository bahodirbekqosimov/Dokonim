"""Commands for the administrator. Run: python -m app.cli --help"""
import argparse
import getpass
import re
import secrets

from app.core.db import SessionLocal
from app.core.logs import audit, setup_logging
from app.core.security import hash_pin
from app.models import Invite
from app.schemas.common import clean_phone
from app.services import lockout
from app.services.auth import close_sessions, find_user_by_phone
from app.services.context import writing

# Letters and digits that are hard to confuse on paper.
CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def create_invite(note: str) -> str:
    """Create a one-time code that opens a new shop."""
    code = "DK-" + "".join(secrets.choice(CODE_LETTERS) for _ in range(8))
    with SessionLocal() as db:
        db.add(Invite(code=code, note=note))
        db.commit()
    audit("invite.create")
    return code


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


def main() -> None:
    """Read the command and run it."""
    parser = argparse.ArgumentParser(description="Dokonim administrator commands")
    commands = parser.add_subparsers(dest="command", required=True)
    invite = commands.add_parser("invite", help="create an invite code for a new shop")
    invite.add_argument("--note", default="", help="for example the shop name")
    pin = commands.add_parser("reset-pin", help="set a new PIN for a user")
    pin.add_argument("phone")
    args = parser.parse_args()

    setup_logging()
    if args.command == "invite":
        print(create_invite(args.note))
    elif args.command == "reset-pin":
        reset_pin(args.phone, getpass.getpass("New 4-digit PIN: "))
        print("PIN changed")


if __name__ == "__main__":
    main()
