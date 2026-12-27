"""Shared parts of all routers: the logged-in user and the caller's address."""
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import read_access_token
from app.services.auth import load_session
from app.services.context import Context

Db = Annotated[Session, Depends(get_db)]
bearer = HTTPBearer(auto_error=False)


def get_context(db: Db, header: Annotated[HTTPAuthorizationCredentials | None,
                                          Depends(bearer)]) -> Context:
    """Check the access token and that its session is still open."""
    session_id = read_access_token(header.credentials) if header else None
    if session_id is None:
        raise AppError(401, "login_again")
    session, user = load_session(db, session_id)
    return Context(db, user, session.id)


def get_ip(request: Request) -> str:
    """Caller's IP. Behind Nginx, uvicorn fills it from the trusted proxy header."""
    return request.client.host if request.client else "unknown"


Ctx = Annotated[Context, Depends(get_context)]
Ip = Annotated[str, Depends(get_ip)]
