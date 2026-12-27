"""Starting over: hide all records of a shop but keep its setup."""
from sqlalchemy import select

from app.core.logs import audit
from app.models import Branch, CashCategory, CustomerGroup, ShopSettings, SyncReject, User
from app.services.auth import confirm_pin, new_epoch
from app.services.backup import save_backup, shop_models
from app.services.context import Context

KEPT = {User, Branch, ShopSettings, CustomerGroup, CashCategory, SyncReject}


def wipe_shop(ctx: Context, pin: str, ip: str) -> None:
    """Mark customers, sales and other records as deleted. A backup is made first."""
    ctx.require_owner()
    confirm_pin(ctx, pin, ip)
    with ctx.write() as account:
        save_backup(ctx.db, account, "before-wipe")
        for model in shop_models():
            if model in KEPT:
                continue
            rows = ctx.db.scalars(select(model).where(model.account_id == ctx.account_id,
                                                      model.is_deleted.is_(False)))
            for row in rows:
                row.mark_deleted(ctx.user.id)
        account.epoch = new_epoch()
    audit("shop.wipe", ctx.user, ctx.account_id)
