"""Subscription payments: taking, cancelling, and the income of every month."""
import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import day_start, local_day, now, today
from app.core.errors import AppError
from app.models import Account, Admin, ShopPayment
from app.rules.plan import add_months
from app.rules.subscription import PaidMonths, end_after_payments
from app.schemas.admin import PaymentIn
from app.services.admin.log import write_log
from app.services.admin.shops import find_shop

INCOME_MONTHS = 6


def _months_of(payment: ShopPayment) -> PaidMonths:
    """The payment as the subscription rule needs it."""
    return PaidMonths(local_day(payment.taken_at), payment.months)


def take_payment(db: Session, admin: Admin, shop_id: uuid.UUID, data: PaymentIn) -> Account:
    """Write a payment and move the end of the subscription forward."""
    shop = find_shop(db, shop_id, lock=True)
    # A slow internet can send the same payment twice. The second one changes nothing.
    saved = db.get(ShopPayment, data.id)
    if saved:
        same = (saved.shop_id == shop.id and saved.months == data.months
                and saved.amount == data.amount and saved.method == data.method)
        if not same:
            raise AppError(409, "payment_exists")
        return shop
    payment = ShopPayment(id=data.id, shop_id=shop.id, months=data.months, amount=data.amount,
                          method=data.method, until_before=shop.paid_until, taken_by=admin.id,
                          taken_at=now())
    shop.paid_until = end_after_payments(shop.paid_until, [_months_of(payment)])
    db.add(payment)
    write_log(db, admin, "payment.add", shop.id, months=data.months, amount=data.amount,
              method=data.method, until=str(shop.paid_until))
    db.commit()
    return shop


def cancel_payment(db: Session, admin: Admin, payment_id: uuid.UUID) -> Account:
    """Cancel a wrong payment. The end of the subscription is counted again without it."""
    payment = db.get(ShopPayment, payment_id)
    if payment is None:
        raise AppError(404, "payment_not_found")
    shop = find_shop(db, payment.shop_id, lock=True)
    db.refresh(payment)  # another administrator could cancel it a moment ago
    if payment.cancelled_at:
        return shop
    later = list(db.scalars(select(ShopPayment).where(
        ShopPayment.shop_id == shop.id, ShopPayment.cancelled_at.is_(None),
        ShopPayment.taken_at > payment.taken_at).order_by(ShopPayment.taken_at)))
    start = payment.until_before
    counted = end_after_payments(start, [_months_of(one) for one in (payment, *later)])
    # Another date means that somebody changed the end by hand. Then it stays as it is.
    if counted == shop.paid_until:
        for one in later:
            one.until_before = start
            start = end_after_payments(start, [_months_of(one)])
        shop.paid_until = start
    payment.cancelled_at, payment.cancelled_by = now(), admin.id
    write_log(db, admin, "payment.cancel", shop.id, months=payment.months, amount=payment.amount,
              until=str(shop.paid_until) if shop.paid_until else None)
    db.commit()
    return shop


def list_payments(db: Session, *conditions) -> list[dict]:
    """Payments with the names of the shop and of the administrators, the newest first."""
    people = {admin.id: admin.shown_name for admin in db.scalars(select(Admin))}
    rows = db.execute(select(ShopPayment, Account.name)
                      .join(Account, Account.id == ShopPayment.shop_id)
                      .where(*conditions).order_by(ShopPayment.taken_at.desc()))
    return [{"id": one.id, "shop_id": one.shop_id, "shop_name": shop_name, "months": one.months,
             "amount": one.amount, "method": one.method, "taken_at": one.taken_at,
             "taken_by": people[one.taken_by], "cancelled_at": one.cancelled_at,
             "cancelled_by": people.get(one.cancelled_by)}
            for one, shop_name in rows]


def payments_of_month(db: Session, month: str | None) -> list[dict]:
    """All payments of one month such as "2026-12". Without it, of this month."""
    first = date.fromisoformat(f"{month}-01") if month else today().replace(day=1)
    return list_payments(db, ShopPayment.taken_at >= day_start(first),
                         ShopPayment.taken_at < day_start(add_months(first, 1)))


def income(db: Session) -> list[dict]:
    """Money taken in each of the last months, the oldest first. Cancelled payments do not count."""
    first = add_months(today().replace(day=1), 1 - INCOME_MONTHS)
    sums = {f"{add_months(first, index):%Y-%m}": 0 for index in range(INCOME_MONTHS)}
    rows = db.execute(select(ShopPayment.taken_at, ShopPayment.amount).where(
        ShopPayment.taken_at >= day_start(first), ShopPayment.cancelled_at.is_(None)))
    for taken_at, amount in rows:
        sums[f"{local_day(taken_at):%Y-%m}"] += amount
    return [{"month": month, "amount": amount} for month, amount in sums.items()]
