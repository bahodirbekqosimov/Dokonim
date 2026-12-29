"""A private page for one customer, opened with a QR code. It shows only their own debt."""
import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.logs import audit
from app.models import Account, Customer, User
from app.models.shop import DELETED
from app.models.user import OWNER
from app.services import lockout
from app.services.context import Context
from app.services.customers import statement
from app.services.ledger import customer_debt


def share_customer(ctx: Context, customer_id: uuid.UUID, turn_on: bool) -> Customer:
    """Create the secret code of the page, or turn the page off."""
    customer = ctx.get(Customer, customer_id)
    if not turn_on:
        customer.share_code = None
    elif not customer.share_code:
        customer.share_code = secrets.token_urlsafe(18)
    audit("customer.share", ctx.user, customer_id, on=turn_on)
    return customer


def public_page(db: Session, code: str, ip: str) -> dict:
    """Data for the customer's page. No phone, rating or other customers here."""
    lockout.start_attempt(None, ip)
    customer = db.scalar(select(Customer).join(Account, Account.id == Customer.account_id)
                         .where(Customer.share_code == code, Customer.is_deleted.is_(False),
                                Account.status != DELETED))
    if customer is None:
        # Guessing codes is limited in the same way as guessing PINs.
        lockout.attempt_failed(None, ip, 0)
        raise AppError(404, "customer_not_found")
    # The page has no login, so the shop's data is read on behalf of its owner.
    owner = db.scalar(select(User).where(User.account_id == customer.account_id,
                                         User.role == OWNER, User.is_deleted.is_(False)))
    ctx = Context(db, owner)
    page = statement(ctx, customer.id)
    plans = [{"title": plan_debt.plan.title, "left": plan_debt.state.left,
              "rows": plan_debt.state.rows}
             for branch in customer_debt(ctx, customer.id).branches.values()
             for plan_debt in branch.plans]
    return {"shop_name": db.get(Account, customer.account_id).name, "plans": plans, **page}
