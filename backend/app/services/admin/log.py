"""The list of what administrators did. Only a main administrator reads it."""
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logs import audit
from app.models import Account, Admin, AdminLog

NEWEST = 200


def write_log(db: Session, admin: Admin, action: str, shop_id: uuid.UUID | None = None,
              **details) -> None:
    """Add one line. It is saved together with the change itself, or not at all."""
    db.add(AdminLog(admin_id=admin.id, shop_id=shop_id, action=action, details=details))
    audit(f"admin.{action}", target=shop_id, admin=admin.id)


def list_log(db: Session) -> list[dict]:
    """The newest lines with the names of the administrator and of the shop."""
    rows = db.execute(
        select(AdminLog, Admin, Account.name)
        .join(Admin, Admin.id == AdminLog.admin_id)
        .outerjoin(Account, Account.id == AdminLog.shop_id)
        .order_by(AdminLog.made_at.desc()).limit(NEWEST))
    return [{"id": line.id, "action": line.action, "details": line.details,
             "made_at": line.made_at, "admin_name": admin.shown_name,
             "shop_id": line.shop_id, "shop_name": shop_name}
            for line, admin, shop_name in rows]
