"""Staff, branches and settings. Only the owner can change them."""
import uuid

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core import security
from app.core.clock import now, today
from app.core.errors import AppError
from app.core.logs import audit
from app.models import Account, Branch, User
from app.models.user import SELLER
from app.rules.subscription import subscription
from app.schemas.auth import BranchIn, ProfileEditIn, SettingsIn, ShopEditIn, StaffEditIn, StaffIn
from app.services import lockout
from app.services.auth import close_sessions, confirm_pin, find_user_by_phone
from app.services.context import Context, free_id

MAX_STAFF = 30


def me(ctx: Context) -> dict:
    """The user, the shop, its branches and settings."""
    account = ctx.db.get(Account, ctx.account_id)
    return {"user": ctx.user, "account": account,
            "subscription": subscription(account.paid_until, today()),
            "branches": list_branches(ctx), "settings": ctx.settings()}


def edit_shop(ctx: Context, data: ShopEditIn) -> Account:
    """Rename the shop (owner only)."""
    ctx.require_owner()
    with ctx.write() as account:
        account.name = data.name
    audit("shop.edit", ctx.user, account.id)
    return account


def edit_profile(ctx: Context, data: ProfileEditIn, ip: str) -> User:
    """Change the owner's name or phone number. A new phone needs the PIN."""
    ctx.require_owner()
    new_phone = data.phone if data.phone is not None and data.phone != ctx.user.phone else None
    if new_phone:
        if not data.pin:
            raise AppError(400, "pin_needed")
        confirm_pin(ctx, data.pin, ip)
    old_phone = ctx.user.phone
    try:
        with ctx.write(even_if_unpaid=True):
            if data.name is not None:
                ctx.user.name = data.name
            if new_phone:
                if find_user_by_phone(ctx.db, new_phone):
                    raise AppError(409, "phone_taken")
                ctx.user.phone = new_phone
                close_sessions(ctx.db, ctx.user.id, keep=ctx.session_id)
            if data.name is not None or new_phone:
                ctx.user.changed_at = now()
    except IntegrityError as error:
        raise AppError(409, "phone_taken") from error
    if new_phone:
        lockout.clear_phone(old_phone)
    audit("profile.edit", ctx.user, ctx.user.id)
    return ctx.user


def list_staff(ctx: Context) -> list[User]:
    """All current users of the shop."""
    ctx.require_owner()
    return list(ctx.db.scalars(ctx.query(User).order_by(User.created_at)))


def add_seller(ctx: Context, data: StaffIn) -> User:
    """Create a login for a seller."""
    ctx.require_owner()
    pin_hash = security.hash_pin(data.pin)
    seller = User(id=uuid.uuid4(), account_id=ctx.account_id, created_by=ctx.user.id,
                  phone=data.phone, name=data.name, role=SELLER, pin_hash=pin_hash,
                  can_see_cost=data.can_see_cost)
    try:
        with ctx.write():
            if len(list_staff(ctx)) >= MAX_STAFF:
                raise AppError(400, "too_many_staff")
            if find_user_by_phone(ctx.db, data.phone):
                raise AppError(409, "phone_taken")
            ctx.db.add(seller)
    except IntegrityError as error:
        raise AppError(409, "phone_taken") from error
    audit("staff.add", ctx.user, seller.id)
    return seller


def _get_seller(ctx: Context, user_id: uuid.UUID) -> User:
    """Find a seller. The owner's own account cannot be changed here."""
    ctx.require_owner()
    user = ctx.get(User, user_id)
    if user.is_owner:
        raise AppError(400, "owner_cannot_be_changed")
    return user


def edit_seller(ctx: Context, user_id: uuid.UUID, data: StaffEditIn) -> User:
    """Change a seller's name, phone, rights or PIN. A new phone, PIN or block logs them out."""
    old_phone = None
    clear_new_phone = None
    try:
        # Safety first: an unpaid shop can still block a seller.
        with ctx.write(even_if_unpaid=True):
            seller = _get_seller(ctx, user_id)
            for field in ("name", "can_see_cost", "is_active"):
                value = getattr(data, field)
                if value is not None:
                    setattr(seller, field, value)
            phone_changed = data.phone is not None and data.phone != seller.phone
            if phone_changed:
                if find_user_by_phone(ctx.db, data.phone):
                    raise AppError(409, "phone_taken")
                old_phone = seller.phone
                seller.phone = data.phone
            if data.pin:
                seller.pin_hash = security.hash_pin(data.pin)
                clear_new_phone = seller.phone
            if phone_changed or data.pin or data.is_active is False:
                close_sessions(ctx.db, seller.id)
            seller.changed_at = now()
    except IntegrityError as error:
        raise AppError(409, "phone_taken") from error
    if old_phone:
        lockout.clear_phone(old_phone)
    if clear_new_phone:
        lockout.clear_phone(clear_new_phone)
    audit("staff.edit", ctx.user, seller.id)
    return seller


def delete_seller(ctx: Context, user_id: uuid.UUID) -> None:
    """Remove a seller and close all their sessions at once."""
    # Safety first: an unpaid shop can still block a seller.
    with ctx.write(even_if_unpaid=True):
        seller = _get_seller(ctx, user_id)
        seller.mark_deleted(ctx.user.id)
        close_sessions(ctx.db, seller.id)
    audit("staff.delete", ctx.user, user_id)


def list_branches(ctx: Context) -> list[Branch]:
    """Current branches, oldest first."""
    return list(ctx.db.scalars(ctx.query(Branch).order_by(Branch.created_at)))


def add_branch(ctx: Context, data: BranchIn) -> Branch:
    """Open one more branch."""
    ctx.require_owner()
    with ctx.write():
        branch = Branch(id=free_id(ctx.db, Branch, data.id), account_id=ctx.account_id,
                        created_by=ctx.user.id, name=data.name, trade_types=data.trade_types,
                        layout=data.layout)
        ctx.db.add(branch)
    audit("branch.add", ctx.user, branch.id)
    return branch


def edit_branch(ctx: Context, branch_id: uuid.UUID, data: BranchIn) -> Branch:
    """Rename a branch or change its trade types and layout."""
    ctx.require_owner()
    with ctx.write():
        branch = ctx.get(Branch, branch_id)
        branch.name, branch.trade_types, branch.layout = data.name, data.trade_types, data.layout
        branch.changed_at = now()
    audit("branch.edit", ctx.user, branch.id)
    return branch


def delete_branch(ctx: Context, branch_id: uuid.UUID) -> None:
    """Hide a branch. Its old records stay. The last branch cannot be deleted."""
    ctx.require_owner()
    with ctx.write():
        branch = ctx.get(Branch, branch_id)
        others = ctx.db.scalar(select(Branch.id).where(
            Branch.account_id == ctx.account_id, Branch.is_deleted.is_(False),
            Branch.id != branch.id).limit(1))
        if others is None:
            raise AppError(400, "last_branch")
        branch.mark_deleted(ctx.user.id)
    audit("branch.delete", ctx.user, branch_id)


def edit_settings(ctx: Context, data: SettingsIn):
    """Change only the settings that were sent."""
    ctx.require_owner()
    with ctx.write():
        row = ctx.settings()
        for field, value in data.model_dump(exclude_none=True).items():
            setattr(row, field, value)
        if data.usd_rate is not None:
            row.usd_rate_at = now()
        row.changed_at = now()
    audit("settings.edit", ctx.user, row.id)
    return row
