"""Invite codes: an owner opens a shop with one of them without the administrator."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now
from app.core.errors import AppError
from app.core.logs import audit
from app.core.security import random_letters
from app.models import Account, Admin, Invite
from app.services.admin.log import write_log


def create_invite(db: Session, note: str, trial_days: int | None = None,
                  admin: Admin | None = None) -> Invite:
    """Create a one-time code that opens a new shop. A command on the server has no administrator."""
    invite = Invite(code="DK-" + random_letters(8), note=note, trial_days=trial_days,
                    created_by=admin.id if admin else None)
    db.add(invite)
    if admin:
        write_log(db, admin, "invite.add", code=invite.code, note=note)
    db.commit()
    audit("invite.create")
    return invite


def list_invites(db: Session) -> list[dict]:
    """The newest 100 codes and the shops that were opened with them."""
    rows = db.execute(
        select(Invite, Account.name).outerjoin(Account, Account.id == Invite.account_id)
        .where(Invite.deleted_at.is_(None)).order_by(Invite.created_at.desc()).limit(100))
    return [{"code": invite.code, "note": invite.note, "trial_days": invite.trial_days,
             "created_at": invite.created_at, "used_at": invite.used_at,
             "shop_id": invite.account_id, "shop_name": shop_name}
            for invite, shop_name in rows]


def delete_invite(db: Session, admin: Admin, code: str) -> None:
    """Stop a code that nobody has used yet."""
    invite = db.scalar(select(Invite).where(Invite.code == code, Invite.deleted_at.is_(None))
                       .with_for_update())
    if invite is None:
        raise AppError(404, "invite_not_found")
    if invite.used_at:
        raise AppError(409, "invite_used")
    invite.deleted_at = now()
    write_log(db, admin, "invite.delete", code=code, note=invite.note)
    db.commit()
