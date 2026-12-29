"""Deleting a shop and bringing it back. It is only hidden: its records stay in the database."""
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import now
from app.core.errors import AppError
from app.models import Admin, User
from app.models.shop import ACTIVE, DELETED
from app.models.user import OWNER
from app.services.admin.log import write_log
from app.services.admin.shops import find_shop
from app.services.auth import close_pin_request, close_shop_sessions, find_user_by_phone
from app.services.backup import save_backup
from app.services.context import writing


def delete_shop(db: Session, admin: Admin, shop_id: uuid.UUID) -> None:
    """Hide a shop, log out all its phones and free the phone numbers of its people.

    A backup is made first. The same phone number can open a new shop at once.
    """
    find_shop(db, shop_id)
    with writing(db, shop_id, None) as shop:
        if shop.status == DELETED:
            return  # another administrator did it a moment ago
        save_backup(db, shop, "before-delete")
        moment = now()
        for user in db.scalars(select(User).where(User.account_id == shop_id,
                                                  User.is_deleted.is_(False))):
            # Exactly the same moment for everybody: by it return_shop() knows who left together
            # with the shop.
            user.is_deleted, user.deleted_at = True, moment
        close_shop_sessions(db, shop_id)
        close_pin_request(db, shop_id)
        shop.status = DELETED
        write_log(db, admin, "shop.delete", shop_id)


def return_shop(db: Session, admin: Admin, shop_id: uuid.UUID) -> None:
    """Bring a deleted shop back with the people it had on that day. Their old PINs work again."""
    find_shop(db, shop_id, with_deleted=True)
    with writing(db, shop_id, None) as shop:
        if shop.status != DELETED:
            return
        moment = db.scalar(select(User.deleted_at).where(User.account_id == shop_id,
                                                         User.role == OWNER))
        # Other deleted people left earlier: the owner removed them, or they were working in
        # another shop when this one came back the last time.
        for user in db.scalars(select(User).where(User.account_id == shop_id,
                                                  User.deleted_at == moment)):
            if find_user_by_phone(db, user.phone):
                if user.is_owner:
                    raise AppError(409, "owner_phone_taken")
                continue  # this seller already works in another shop
            user.is_deleted, user.deleted_at = False, None
        shop.status = ACTIVE
        write_log(db, admin, "shop.return", shop_id)
