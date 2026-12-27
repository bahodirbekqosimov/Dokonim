"""Addresses for working without internet."""
import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from app.routers.deps import Ctx
from app.schemas.sync import PullOut, PushIn, PushOut, RejectOut
from app.services import sync

router = APIRouter(prefix="/sync", tags=["sync"])


@router.post("/push", response_model=PushOut)
def push(data: PushIn, ctx: Ctx):
    """Send records made without internet, oldest first."""
    return sync.push(ctx, data.actions)


@router.get("/pull", response_model=PullOut)
def pull(ctx: Ctx, since: Annotated[int, Query(ge=0)] = 0,
         key: Annotated[str, Query(max_length=60)] = ""):
    """Get changes after `since`. Repeat while `more` is true."""
    return sync.pull(ctx, since, key)


@router.get("/rejects", response_model=list[RejectOut])
def list_rejects(ctx: Ctx):
    """Offline records that were not accepted and need a look."""
    return sync.list_rejects(ctx)


@router.post("/rejects/{reject_id}/resolve", status_code=204)
def resolve_reject(reject_id: uuid.UUID, ctx: Ctx):
    """Mark a refused record as checked (owner only)."""
    sync.resolve_reject(ctx, reject_id)
