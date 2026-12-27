"""Addresses for the administrator of the service. Shop users cannot use them."""
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.errors import AppError
from app.core.security import read_admin_token
from app.models import Admin
from app.routers.deps import Bearer, Db, Ip
from app.schemas.admin import (AdminLoginIn, AdminTokenOut, InviteIn, InviteOut, OwnerPinIn,
                               PaidIn, ShopOut)
from app.services import admin as service

router = APIRouter(prefix="/admin", tags=["admin"])


def get_admin(db: Db, header: Bearer) -> Admin:
    """Check the administrator's token. A shop token does not work here."""
    admin_id = read_admin_token(header.credentials) if header else None
    admin = db.get(Admin, admin_id) if admin_id else None
    if admin is None or not admin.is_active:
        raise AppError(401, "login_again")
    return admin


CurrentAdmin = Annotated[Admin, Depends(get_admin)]


@router.post("/login", response_model=AdminTokenOut)
def login(data: AdminLoginIn, db: Db, ip: Ip):
    """Log in as the administrator."""
    return {"access_token": service.admin_login(db, data.login, data.password, ip)}


@router.get("/shops", response_model=list[ShopOut])
def shops(db: Db, _: CurrentAdmin):
    """All shops and their subscriptions."""
    return service.list_shops(db)


@router.post("/shops/{shop_id}/paid", status_code=204)
def paid(shop_id: uuid.UUID, data: PaidIn, db: Db, admin: CurrentAdmin):
    """The shop paid for some months."""
    service.take_payment(db, admin, shop_id, data.months, data.amount)


@router.post("/shops/{shop_id}/owner-pin", status_code=204)
def owner_pin(shop_id: uuid.UUID, data: OwnerPinIn, db: Db, admin: CurrentAdmin):
    """Give the owner a new PIN."""
    service.set_owner_pin(db, admin, shop_id, data.pin)


@router.get("/invites", response_model=list[InviteOut])
def invites(db: Db, _: CurrentAdmin):
    """Invite codes, newest first."""
    return service.list_invites(db)


@router.post("/invites", response_model=InviteOut, status_code=201)
def add_invite(data: InviteIn, db: Db, _: CurrentAdmin):
    """Create a code for a new shop."""
    return service.create_invite(db, data.note)
