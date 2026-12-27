"""Who is making the request, and safe access to that shop's data."""
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from typing import TypeVar

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.core.clock import today
from app.core.errors import AppError
from app.models import Account, ShopRow, ShopSettings, User
from app.rules.subscription import subscription

Row = TypeVar("Row", bound=ShopRow)


class Context:
    """The logged-in user and the database session.

    `offline` is True for records that were made without internet. They already
    happened in real life, so rules like the credit limit mark them, not refuse them.
    """

    def __init__(self, db: Session, user: User, session_id: uuid.UUID | None = None):
        """Remember who asks. `offline` is True for records sent later by a phone."""
        self.db = db
        self.user = user
        self.session_id = session_id
        self.offline = False

    @property
    def account_id(self) -> uuid.UUID:
        """The shop id always comes from the login, never from request data."""
        return self.user.account_id

    @contextmanager
    def write(self, even_if_unpaid: bool = False) -> Iterator[Account]:
        """Lock the shop, save everything at the end, or save nothing after an error.

        The lock makes changes of one shop go one by one, so stock, debt and
        revision numbers stay correct when several phones write together.
        A shop that has not paid can still read everything.
        """
        with writing(self.db, self.account_id, self.user.id) as account:
            state = subscription(account.paid_until, today()).state
            if state == "read_only" and not even_if_unpaid:
                raise AppError(402, "subscription_ended")
            yield account

    def query(self, model: type[Row], with_deleted: bool = False) -> Select[tuple[Row]]:
        """Start a query that sees only this shop's rows."""
        query = select(model).where(model.account_id == self.account_id)
        return query if with_deleted else query.where(model.is_deleted.is_(False))

    def get(self, model: type[Row], row_id: uuid.UUID, with_deleted: bool = False) -> Row:
        """Find one row of this shop or answer "not found"."""
        row = self.db.scalar(self.query(model, with_deleted).where(model.id == row_id))
        if row is None:
            raise AppError(404, f"{model.__name__.lower()}_not_found")
        return row

    def settings(self) -> ShopSettings:
        """This shop's settings."""
        return self.db.scalars(self.query(ShopSettings)).one()

    def require_owner(self) -> None:
        """Stop if the user is not the shop owner."""
        if not self.user.is_owner:
            raise AppError(403, "owner_only")

    def require_cost_access(self) -> None:
        """Stop if the user may not see cost and profit."""
        if not self.user.sees_cost:
            raise AppError(403, "cost_hidden")


@contextmanager
def writing(db: Session, account_id: uuid.UUID, user_id: uuid.UUID | None) -> Iterator[Account]:
    """Lock one shop and commit its changes. Also used by jobs that have no user."""
    account = db.get(Account, account_id, with_for_update=True, populate_existing=True)
    db.info.update(account=account, user_id=user_id)
    try:
        yield account
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.info.clear()


def free_id(db: Session, model: type[ShopRow], row_id: uuid.UUID | None) -> uuid.UUID:
    """Return the id chosen by the phone, or a new one. A used id is refused."""
    if row_id is None:
        return uuid.uuid4()
    if db.scalar(select(model.id).where(model.id == row_id)) is not None:
        raise AppError(409, "id_taken")
    return row_id


def is_older_edit(row, changed_at: datetime) -> bool:
    """True if the row already has a newer edit than this one. The last edit wins."""
    return changed_at < row.changed_at
