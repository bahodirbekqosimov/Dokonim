"""Closing, editing and cancelling a sale."""
import uuid
from datetime import date, timedelta
from decimal import Decimal

from app.core.clock import period, safe_time
from app.core.errors import AppError
from app.core.logs import audit
from app.models import (Branch, Customer, Item, Payment, Plan, Return, Sale, SaleHistory,
                        SaleLine)
from app.rules.money import line_total, whole
from app.schemas.sale import LineIn, SaleCostOut, SaleEditIn, SaleIn
from app.services.context import Context
from app.services.ledger import customer_debt
from app.services.records import check_newer, new_row, require_undo_right
from app.services.stock import check_unit, get_item, move_stock, undo_moves


def _line_values(ctx: Context, line: LineIn, branch_id: uuid.UUID,
                 old_costs: dict[uuid.UUID, Decimal]) -> tuple[dict, Item | None]:
    """Check one line and calculate its sum and cost. Returns the fields and the item."""
    total = line_total(line.qty, line.price, line.total)
    if total is None:
        raise AppError(400, "wrong_line_total", name=line.name)
    fields = {"item_id": line.item_id, "name": line.name, "unit": line.unit, "qty": line.qty,
              "unit_size": line.unit_size, "price": line.price, "total": total,
              "cost_total": None}
    if line.item_id is None:
        return fields, None
    item = get_item(ctx, line.item_id, branch_id)
    check_unit(ctx, item, line.unit_size)
    # An edited sale keeps the cost it had, so old profit does not change.
    cost = old_costs.get(item.id, item.cost)
    if cost is not None:
        fields["cost_total"] = whole(line.qty * line.unit_size * cost)
    return fields, item


def _check_loss(ctx: Context, lines: list[dict], allowed: bool) -> bool:
    """Warn when a line is sold below its cost. Returns True if there is such a line."""
    loss = [line for line in lines
            if line["cost_total"] is not None and line["total"] < line["cost_total"]]
    if loss and not (allowed or ctx.offline):
        shown = ("name", "total", "cost_total") if ctx.user.sees_cost else ("name", "total")
        lines = [{field: line[field] for field in shown} for line in loss]
        raise AppError(409, "loss_warning", lines=lines)
    return bool(loss)


def _credit_part(data: SaleIn, total: int) -> int:
    """What is left on credit after the money paid now."""
    credit = total - data.paid_cash - data.paid_card
    if total <= 0:
        raise AppError(400, "empty_sale")
    if credit < 0:
        raise AppError(400, "paid_more_than_total")
    if credit and data.customer_id is None:
        raise AppError(400, "customer_needed")
    return credit


def check_limit(ctx: Context, customer: Customer, credit: int, allowed: bool) -> bool:
    """Check the credit limit. Returns True if an offline sale went over it."""
    new_debt = customer_debt(ctx, customer.id).debt + credit
    if not customer.debt_limit or new_debt <= customer.debt_limit:
        return False
    if ctx.offline:
        return True
    blocked = ctx.settings().limit_blocks
    if blocked or not allowed:
        raise AppError(409, "limit_blocked" if blocked else "limit_warning",
                       limit=customer.debt_limit, new_debt=new_debt)
    return False


def _fill_sale(ctx: Context, sale: Sale, data: SaleIn, old_costs: dict) -> None:
    """Write customer, money, lines and stock of a new or edited sale."""
    values = [_line_values(ctx, line, data.branch_id, old_costs) for line in data.lines]
    total = sum(fields["total"] for fields, _ in values)
    credit = _credit_part(data, total)
    over_limit = False
    if data.customer_id:
        customer = ctx.get(Customer, data.customer_id, with_deleted=ctx.offline)
        customer.is_archived = False
        if credit:
            over_limit = check_limit(ctx, customer, credit, data.allow_over_limit)
    sale.at_loss = _check_loss(ctx, [fields for fields, _ in values], data.allow_loss)
    sale.over_limit = over_limit
    sale.customer_id, sale.note = data.customer_id, data.note
    sale.total, sale.credit = total, credit
    sale.paid_cash, sale.paid_card = data.paid_cash, data.paid_card
    sale.due_date = data.due_date if credit else None
    ctx.db.flush()
    for position, (line, (fields, item)) in enumerate(zip(data.lines, values)):
        new_row(ctx, SaleLine, line, sale_id=sale.id, position=position, **fields)
        if item:
            move_stock(ctx, item, -line.qty * line.unit_size, "sale", sale.id, sale.happened_at)
    ctx.db.flush()
    ctx.db.refresh(sale, ["lines"])


def add_sale(ctx: Context, data: SaleIn) -> Sale:
    """Close a basket: cash, card, credit or a mix."""
    # Offline records may point to a branch or customer that was deleted meanwhile.
    ctx.get(Branch, data.branch_id, with_deleted=ctx.offline)
    account = ctx.db.info["account"]
    account.last_sale_number += 1
    # _fill_sale writes the real sums. An error there undoes this row too.
    sale = new_row(ctx, Sale, data, number=account.last_sale_number, total=0, credit=0,
                   branch_id=data.branch_id, happened_at=safe_time(data.happened_at))
    _fill_sale(ctx, sale, data, {})
    audit("sale.add", ctx.user, sale.id, offline=ctx.offline)
    return sale


def _refuse_if_linked(ctx: Context, sale: Sale) -> None:
    """A sale with returns cannot be changed: cancel the returns first."""
    if ctx.db.scalar(ctx.query(Return).where(Return.sale_id == sale.id).limit(1)):
        raise AppError(409, "sale_has_returns")


def _plan_of(ctx: Context, sale: Sale) -> Plan | None:
    """The instalment plan of a sale, if there is one."""
    return ctx.db.scalar(ctx.query(Plan).where(Plan.sale_id == sale.id))


def edit_sale(ctx: Context, data: SaleEditIn, sale_id: uuid.UUID) -> Sale:
    """Replace the content of a sale. The old content is kept in its history."""
    sale = ctx.get(Sale, sale_id)
    if not (ctx.user.is_owner or ctx.settings().sellers_can_edit_sales):
        raise AppError(403, "owner_only")
    check_newer(sale, data)
    _refuse_if_linked(ctx, sale)
    if _plan_of(ctx, sale):
        raise AppError(409, "sale_has_plan")
    if sale.branch_id != data.branch_id:
        raise AppError(400, "wrong_branch")
    ctx.db.add(SaleHistory(account_id=ctx.account_id, created_by=ctx.user.id, sale_id=sale.id,
                           before=SaleCostOut.model_validate(sale).model_dump(mode="json")))
    old_costs = {line.item_id: Decimal(line.cost_total) / (line.qty * line.unit_size)
                 for line in sale.lines if line.item_id and line.cost_total is not None}
    undo_moves(ctx, sale.id)
    for line in sale.lines:
        line.mark_deleted(ctx.user.id)
    # The old credit must not count against the limit twice.
    sale.credit = 0
    _fill_sale(ctx, sale, data, old_costs)
    audit("sale.edit", ctx.user, sale.id, offline=ctx.offline)
    return sale


def list_sales(ctx: Context, first: date, last: date, branch_id: uuid.UUID | None) -> list[Sale]:
    """Sales of some days, newest first. Phones use it for days they no longer keep."""
    if not timedelta(0) <= last - first <= timedelta(days=31):
        raise AppError(400, "wrong_period")
    start, end = period(first, last)
    query = ctx.query(Sale).where(Sale.happened_at >= start, Sale.happened_at < end)
    if branch_id:
        query = query.where(Sale.branch_id == branch_id)
    return list(ctx.db.scalars(query.order_by(Sale.happened_at.desc())))


def sale_history(ctx: Context, sale_id: uuid.UUID) -> list[SaleHistory]:
    """Earlier versions of a sale, newest first (owner only: it contains cost)."""
    ctx.require_owner()
    return list(ctx.db.scalars(ctx.query(SaleHistory).where(SaleHistory.sale_id == sale_id)
                               .order_by(SaleHistory.created_at.desc())))


def cancel_sale(ctx: Context, sale_id: uuid.UUID) -> None:
    """Cancel a sale made by mistake. It stays in the database, marked as deleted."""
    sale = ctx.get(Sale, sale_id)
    require_undo_right(ctx, sale, ctx.settings().sellers_can_edit_sales)
    _refuse_if_linked(ctx, sale)
    plan = _plan_of(ctx, sale)
    if plan:
        if ctx.db.scalar(ctx.query(Payment).where(Payment.plan_id == plan.id).limit(1)):
            raise AppError(409, "plan_has_payments")
        plan.mark_deleted(ctx.user.id)
    undo_moves(ctx, sale.id)
    sale.mark_deleted(ctx.user.id)
    audit("sale.cancel", ctx.user, sale.id)
