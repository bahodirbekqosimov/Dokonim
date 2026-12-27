"""Addresses for the shop itself: staff, branches and settings."""
import uuid

from fastapi import APIRouter

from app.routers.deps import Ctx, Ip
from app.schemas.auth import (AccountOut, BranchIn, BranchOut, ConfirmIn, MeOut, ProfileEditIn,
                              SettingsIn, SettingsOut, ShopEditIn, StaffEditIn, StaffIn, StaffOut)
from app.services import shop
from app.services.wipe import wipe_shop

router = APIRouter(tags=["shop"])


@router.get("/me", response_model=MeOut)
def me(ctx: Ctx):
    """Who am I and which shop is this."""
    return shop.me(ctx)


@router.patch("/me", response_model=StaffOut)
def edit_profile(data: ProfileEditIn, ctx: Ctx, ip: Ip):
    """Change the owner's name or phone number (owner only)."""
    return shop.edit_profile(ctx, data, ip)


@router.patch("/shop", response_model=AccountOut)
def edit_shop(data: ShopEditIn, ctx: Ctx):
    """Rename the shop (owner only)."""
    return shop.edit_shop(ctx, data)


@router.get("/staff", response_model=list[StaffOut])
def list_staff(ctx: Ctx):
    """All users of the shop (owner only)."""
    return shop.list_staff(ctx)


@router.post("/staff", response_model=StaffOut, status_code=201)
def add_seller(data: StaffIn, ctx: Ctx):
    """Add a seller (owner only)."""
    return shop.add_seller(ctx, data)


@router.patch("/staff/{user_id}", response_model=StaffOut)
def edit_seller(user_id: uuid.UUID, data: StaffEditIn, ctx: Ctx):
    """Change a seller's name, phone, rights, status or PIN (owner only)."""
    return shop.edit_seller(ctx, user_id, data)


@router.delete("/staff/{user_id}", status_code=204)
def delete_seller(user_id: uuid.UUID, ctx: Ctx):
    """Delete a seller and log them out (owner only)."""
    shop.delete_seller(ctx, user_id)


@router.post("/branches", response_model=BranchOut, status_code=201)
def add_branch(data: BranchIn, ctx: Ctx):
    """Add a branch (owner only)."""
    return shop.add_branch(ctx, data)


@router.put("/branches/{branch_id}", response_model=BranchOut)
def edit_branch(branch_id: uuid.UUID, data: BranchIn, ctx: Ctx):
    """Change a branch (owner only)."""
    return shop.edit_branch(ctx, branch_id, data)


@router.delete("/branches/{branch_id}", status_code=204)
def delete_branch(branch_id: uuid.UUID, ctx: Ctx):
    """Hide a branch (owner only)."""
    shop.delete_branch(ctx, branch_id)


@router.patch("/settings", response_model=SettingsOut)
def edit_settings(data: SettingsIn, ctx: Ctx):
    """Change shop settings (owner only)."""
    return shop.edit_settings(ctx, data)


@router.post("/shop/wipe", status_code=204)
def wipe(data: ConfirmIn, ctx: Ctx, ip: Ip):
    """Start over: hide all records, keep the setup (owner only, needs the PIN)."""
    wipe_shop(ctx, data.pin, ip)
