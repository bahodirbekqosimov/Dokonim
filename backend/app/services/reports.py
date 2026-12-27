"""Profit and cash for a day, a month or any other period (owner only)."""
import uuid
from collections import Counter
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import select

from app.core.clock import period
from app.core.errors import AppError
from app.models import (CashCategory, CashRecord, Payment, Return, Sale, SaleLine, StockIn,
                        SupplierPayment, SyncRow, User)
from app.services.context import Context


@dataclass
class PeriodData:
    """All records of a period. The report and the Excel file use the same data."""

    sales: list[Sale] = field(default_factory=list)
    returns: list[Return] = field(default_factory=list)
    # Sale lines that the returns point to. The sale may be from an earlier period.
    sold_lines: dict[uuid.UUID, SaleLine] = field(default_factory=dict)
    payments: list[Payment] = field(default_factory=list)
    stock_ins: list[StockIn] = field(default_factory=list)
    supplier_payments: list[SupplierPayment] = field(default_factory=list)
    cash: list[CashRecord] = field(default_factory=list)
    categories: dict[uuid.UUID, CashCategory] = field(default_factory=dict)

    def is_personal(self, record: CashRecord) -> bool:
        """True for money the owner took home."""
        return record.category_id is not None and self.categories[record.category_id].is_personal

    def expenses(self) -> list[CashRecord]:
        """Business expenses without money taken home."""
        return [r for r in self.cash if r.kind == "out" and not self.is_personal(r)]

    def category_name(self, record: CashRecord) -> str:
        """Name of the kind, or an empty text."""
        return self.categories[record.category_id].name if record.category_id else ""


def load_period(ctx: Context, first: date, last: date, branch_id: uuid.UUID | None) -> PeriodData:
    """Read all records that happened from `first` to `last`, both days included."""
    ctx.require_owner()
    if last < first:
        raise AppError(400, "wrong_period")
    start, end = period(first, last)

    def rows(model: type[SyncRow]) -> list:
        query = ctx.query(model).where(model.happened_at >= start, model.happened_at < end)
        if branch_id:
            query = query.where(model.branch_id == branch_id)
        return list(ctx.db.scalars(query.order_by(model.happened_at, model.rev)))

    returns = rows(Return)
    line_ids = [line.sale_line_id for row in returns for line in row.lines]
    sold = ctx.db.scalars(select(SaleLine).where(SaleLine.account_id == ctx.account_id,
                                                 SaleLine.id.in_(line_ids)))
    return PeriodData(
        sales=rows(Sale), returns=returns, sold_lines={line.id: line for line in sold},
        payments=rows(Payment), stock_ins=rows(StockIn),
        supplier_payments=rows(SupplierPayment), cash=rows(CashRecord),
        categories={c.id: c for c in ctx.db.scalars(ctx.query(CashCategory, with_deleted=True))})


def _by_name(pairs) -> list[dict]:
    """Add up amounts with the same name, biggest first."""
    sums: Counter = Counter()
    for name, amount in pairs:
        sums[name] += amount
    return [{"name": name, "amount": amount} for name, amount in sums.most_common()]


def _profit(data: PeriodData) -> dict:
    """Cost and gross profit. Lines without a known cost are left out and listed."""
    revenue = cost = 0
    unknown = []
    # Returned lines are counted with a minus.
    lines = [(line.name, line.total, line.cost_total, 1)
             for sale in data.sales for line in sale.lines]
    lines += [(data.sold_lines[line.sale_line_id].name, line.total, line.cost_total, -1)
              for row in data.returns for line in row.lines]
    for name, total, line_cost, sign in lines:
        if line_cost is None:
            unknown.append((name, sign * total))
        else:
            revenue += sign * total
            cost += sign * line_cost
    return {"cost": cost, "gross_profit": revenue - cost,
            "no_cost_total": sum(amount for _, amount in unknown),
            "no_cost_items": _by_name(unknown)}


def _cash_desk(data: PeriodData) -> dict:
    """Cash that should be in the desk after this period (cards are not counted)."""

    def in_cash(rows) -> int:
        return sum(row.amount for row in rows if row.method == "cash")

    desk = {
        "sales": sum(sale.paid_cash for sale in data.sales),
        "debt_payments": in_cash(data.payments),
        "income": in_cash(r for r in data.cash if r.kind == "in"),
        "suppliers": sum(s.sign * s.paid for s in data.stock_ins if s.method == "cash")
        + in_cash(data.supplier_payments),
        "expenses": in_cash(data.expenses()),
        "taken_home": in_cash(r for r in data.cash if data.is_personal(r)),
        "returns": sum(row.cash_back for row in data.returns),
    }
    came = desk["sales"] + desk["debt_payments"] + desk["income"]
    went = desk["suppliers"] + desk["expenses"] + desk["taken_home"] + desk["returns"]
    return {**desk, "expected": came - went}


def make_report(ctx: Context, first: date, last: date, branch_id: uuid.UUID | None) -> dict:
    """All numbers of a period."""
    data = load_period(ctx, first, last, branch_id)
    profit = _profit(data)
    sales, returned = sum(s.total for s in data.sales), sum(r.total for r in data.returns)
    expenses = sum(r.amount for r in data.expenses())
    return {
        "first": first, "last": last, "sale_count": len(data.sales), "sales": sales,
        "by_cash": sum(s.paid_cash for s in data.sales),
        "by_card": sum(s.paid_card for s in data.sales),
        "by_credit": sum(s.credit for s in data.sales),
        "returns": returned, "revenue": sales - returned, **profit,
        # Shown separately: a loan or added money is income of the desk, not profit.
        "other_income": sum(r.amount for r in data.cash if r.kind == "in"),
        "expenses": expenses,
        "expenses_by_category": _by_name((data.category_name(r), r.amount)
                                         for r in data.expenses()),
        "net_profit": profit["gross_profit"] - expenses,
        "taken_home": sum(r.amount for r in data.cash if data.is_personal(r)),
        "debt_payments": sum(p.amount for p in data.payments),
        "deliveries": sum(s.sign * s.total for s in data.stock_ins),
        "cash": _cash_desk(data),
    }


def seller_report(ctx: Context, first: date, last: date, branch_id: uuid.UUID | None
                  ) -> list[dict]:
    """Who sold how much, who took payments and who cancelled records."""
    data = load_period(ctx, first, last, branch_id)
    start, end = period(first, last)
    cancelled: Counter = Counter()
    for model in (Sale, Payment, Return):
        query = select(model.deleted_by).where(
            model.account_id == ctx.account_id, model.deleted_at >= start,
            model.deleted_at < end)
        if branch_id:
            query = query.where(model.branch_id == branch_id)
        cancelled.update(ctx.db.scalars(query))

    def mine(rows, user: User) -> list:
        return [row for row in rows if row.created_by == user.id]

    result = []
    for user in ctx.db.scalars(ctx.query(User, with_deleted=True).order_by(User.created_at)):
        sales = mine(data.sales, user)
        row = {"user_id": user.id, "name": user.name, "sale_count": len(sales),
               "sales": sum(s.total for s in sales), "credit": sum(s.credit for s in sales),
               "payments": sum(p.amount for p in mine(data.payments, user)),
               "returns": sum(r.total for r in mine(data.returns, user)),
               "cancelled": cancelled[user.id]}
        # Someone who left long ago is shown only if they did something in this period.
        if not user.is_deleted or any(row[key] for key in ("sale_count", "payments", "returns",
                                                           "cancelled")):
            result.append(row)
    return result
