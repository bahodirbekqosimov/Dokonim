"""Signup, login and PIN addresses."""
from fastapi import APIRouter

from app.routers.deps import Ctx, Db, Ip
from app.schemas.auth import (AccessOut, ChangePinIn, ForgotPinIn, LoginIn, RefreshIn, SignupIn,
                              TokensOut)
from app.services import auth

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", response_model=TokensOut, status_code=201)
def signup(data: SignupIn, db: Db, ip: Ip):
    """Open a new shop with an invite code."""
    return auth.signup(db, data, ip)


@router.post("/login", response_model=TokensOut)
def login(data: LoginIn, db: Db, ip: Ip):
    """Log in with phone and PIN."""
    return auth.login(db, data, ip)


@router.post("/forgot-pin", status_code=204)
def forgot_pin(data: ForgotPinIn, db: Db):
    """Ask the administrator for a new PIN. The answer never tells whether the number is known."""
    auth.ask_new_pin(db, data.phone)


@router.post("/refresh", response_model=AccessOut)
def refresh(data: RefreshIn, db: Db):
    """Get a new 15-minute access token."""
    return {"access_token": auth.refresh(db, data.refresh_token)}


@router.post("/logout", status_code=204)
def logout(ctx: Ctx):
    """Close this phone's session."""
    auth.logout(ctx)


@router.post("/pin", status_code=204)
def change_pin(data: ChangePinIn, ctx: Ctx, ip: Ip):
    """Change your own PIN."""
    auth.change_pin(ctx, data.old_pin, data.new_pin, ip)
