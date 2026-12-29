"""Addresses of the administrator's panel. Shop users cannot use them."""
import secrets
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.errors import AppError
from app.core.security import password_mark, read_admin_token
from app.models import Admin, ShopPayment
from app.routers.deps import Bearer, Db, Ip
from app.schemas.admin import (AccessIn, AdminLoginIn, AdminOut, AdminTokenOut, BlockIn, HelperIn,
                               IncomeOut, InviteIn, InviteOut, LogOut, NewPasswordOut, NewPinOut,
                               OpenedShopOut, OpenShopIn, PaidOut, PasswordIn, PaymentIn,
                               PaymentOut, ShopCardOut, ShopEditIn, ShopOut)
from app.services.admin import invites, log, payments, people, removal, shops

router = APIRouter(prefix="/admin", tags=["admin"])


def get_admin(db: Db, header: Bearer) -> Admin:
    """Check the administrator's token. A shop token or one with an old password does not work."""
    found = read_admin_token(header.credentials) if header else None
    admin = db.get(Admin, found[0]) if found else None
    if admin is None or not admin.is_active \
            or not secrets.compare_digest(password_mark(admin.password_hash), found[1]):
        raise AppError(401, "login_again")
    return admin


CurrentAdmin = Annotated[Admin, Depends(get_admin)]


def get_main_admin(admin: CurrentAdmin) -> Admin:
    """Stop helpers: only a main administrator manages other administrators."""
    if not admin.is_main:
        raise AppError(403, "main_admin_only")
    return admin


MainAdmin = Annotated[Admin, Depends(get_main_admin)]


@router.post("/login", response_model=AdminTokenOut)
def login(data: AdminLoginIn, db: Db, ip: Ip):
    """Log in to the panel."""
    return people.admin_login(db, data.login, data.password, ip)


@router.get("/me", response_model=AdminOut)
def me(admin: CurrentAdmin):
    """Who is logged in."""
    return admin


@router.post("/me/password", response_model=AdminTokenOut)
def change_password(data: PasswordIn, db: Db, admin: CurrentAdmin, ip: Ip):
    """Change one's own password."""
    return people.change_password(db, admin, data.old_password, data.new_password, ip)


@router.get("/shops", response_model=list[ShopOut])
def list_shops(db: Db, _: CurrentAdmin):
    """All shops and their subscriptions."""
    return shops.list_shops(db)


@router.post("/shops", response_model=OpenedShopOut, status_code=201)
def open_shop(data: OpenShopIn, db: Db, admin: CurrentAdmin):
    """Open a shop for an owner. The answer has the PIN, only this once."""
    return shops.open_shop(db, admin, data)


@router.get("/shops/{shop_id}", response_model=ShopCardOut)
def one_shop(shop_id: uuid.UUID, db: Db, _: CurrentAdmin):
    """One shop with its payments. A deleted one too."""
    shops.find_shop(db, shop_id, with_deleted=True)
    row = next(shop for shop in shops.list_shops(db) if shop["id"] == shop_id)
    return {**row, **shops.count_people(db, shop_id),
            "payments": payments.list_payments(db, ShopPayment.shop_id == shop_id)}


@router.patch("/shops/{shop_id}", status_code=204)
def edit_shop(shop_id: uuid.UUID, data: ShopEditIn, db: Db, admin: CurrentAdmin):
    """Correct the name, the owner, the phone number or the end of the subscription."""
    shops.edit_shop(db, admin, shop_id, data)


@router.delete("/shops/{shop_id}", status_code=204)
def delete_shop(shop_id: uuid.UUID, db: Db, main: MainAdmin):
    """Hide a shop and log out everybody. Its records stay, so it can be brought back."""
    removal.delete_shop(db, main, shop_id)


@router.post("/shops/{shop_id}/return", status_code=204)
def return_shop(shop_id: uuid.UUID, db: Db, main: MainAdmin):
    """Bring a deleted shop back."""
    removal.return_shop(db, main, shop_id)


@router.post("/shops/{shop_id}/block", status_code=204)
def block_shop(shop_id: uuid.UUID, data: BlockIn, db: Db, admin: CurrentAdmin):
    """Stop a shop or let it work again."""
    shops.set_blocked(db, admin, shop_id, data.is_blocked)


@router.post("/shops/{shop_id}/owner-pin", response_model=NewPinOut)
def owner_pin(shop_id: uuid.UUID, db: Db, admin: CurrentAdmin):
    """Give the owner a new PIN. The answer has it, only this once."""
    return {"pin": shops.new_owner_pin(db, admin, shop_id)}


@router.delete("/shops/{shop_id}/pin-request", status_code=204)
def refuse_pin_request(shop_id: uuid.UUID, db: Db, admin: CurrentAdmin):
    """Remove a request for a new PIN that the owner did not make."""
    shops.refuse_pin_request(db, admin, shop_id)


@router.post("/shops/{shop_id}/logout", status_code=204)
def log_out_phones(shop_id: uuid.UUID, db: Db, admin: CurrentAdmin):
    """Log out all phones of a shop."""
    shops.log_out_phones(db, admin, shop_id)


@router.post("/shops/{shop_id}/payments", response_model=PaidOut)
def take_payment(shop_id: uuid.UUID, data: PaymentIn, db: Db, admin: CurrentAdmin):
    """The shop paid for some months."""
    return payments.take_payment(db, admin, shop_id, data)


@router.get("/payments", response_model=list[PaymentOut])
def list_payments(db: Db, _: CurrentAdmin,
                  month: Annotated[str | None, Query(pattern=r"^20\d\d-(0[1-9]|1[0-2])$")] = None):
    """Payments of one month, for example "2026-12"."""
    return payments.payments_of_month(db, month)


@router.delete("/payments/{payment_id}", response_model=PaidOut)
def cancel_payment(payment_id: uuid.UUID, db: Db, admin: CurrentAdmin):
    """Cancel a wrong payment."""
    return payments.cancel_payment(db, admin, payment_id)


@router.get("/income", response_model=list[IncomeOut])
def income(db: Db, _: CurrentAdmin):
    """Money taken in the last six months."""
    return payments.income(db)


@router.get("/invites", response_model=list[InviteOut])
def list_invites(db: Db, _: CurrentAdmin):
    """Invite codes, newest first."""
    return invites.list_invites(db)


@router.post("/invites", response_model=InviteOut, status_code=201)
def add_invite(data: InviteIn, db: Db, admin: CurrentAdmin):
    """Create a code for a new shop."""
    return invites.create_invite(db, data.note, data.trial_days, admin)


@router.delete("/invites/{code}", status_code=204)
def delete_invite(code: str, db: Db, admin: CurrentAdmin):
    """Stop a code that nobody has used."""
    invites.delete_invite(db, admin, code)


@router.get("/admins", response_model=list[AdminOut])
def list_admins(db: Db, _: MainAdmin):
    """All administrators."""
    return people.list_admins(db)


@router.post("/admins", response_model=NewPasswordOut, status_code=201)
def add_helper(data: HelperIn, db: Db, main: MainAdmin):
    """Add a helper. The answer has the password, only this once."""
    return people.add_helper(db, main, data.login, data.name)


@router.post("/admins/{admin_id}/access", status_code=204)
def set_access(admin_id: uuid.UUID, data: AccessIn, db: Db, main: MainAdmin):
    """Close or open the access of another administrator."""
    people.set_access(db, main, admin_id, data.is_active)


@router.post("/admins/{admin_id}/password", response_model=NewPasswordOut)
def new_password(admin_id: uuid.UUID, db: Db, main: MainAdmin):
    """Give another administrator a new password. The answer has it, only this once."""
    return {"password": people.new_password(db, main, admin_id)}


@router.get("/log", response_model=list[LogOut])
def list_log(db: Db, _: MainAdmin):
    """Who did what, newest first."""
    return log.list_log(db)
