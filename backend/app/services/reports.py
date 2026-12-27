"""Profit and cash for a day, a month or any other period (owner only)."""
import uuid
from collections import Counter
from collections.abc import Iterable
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

    def income(self) -> list[CashRecord]:
        """Money that came into the desk, but not from sales or debts."""
        return [record for record in self.cash if record.kind == "in"]

    def taken_home(self) -> list[CashRecord]:
        """Money the owner took from the desk for the family."""
        return [record for record in self.cash if self.is_personal(record)]

    def expenses(self) -> list[CashRecord]:
        """Business expenses without money taken home."""
        return [record for record in self.cash
                if record.kind == "out" and not self.is_personal(record)]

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
        """Records of one table in this period and branch, oldest first."""
        query = ctx.query(model).where(model.happened_at >= start, model.happened_at < end)
        if branch_id:
            query = query.where(model.branch_id == branch_id)
        return list(ctx.db.scalars(query.order_by(model.happened_at, model.rev)))

    returns = rows(Return)
    line_ids = [line.sale_line_id for row in returns for line in row.lines]
    sold = ctx.db.scalars(select(SaleLine).where(SaleLine.account_id == ctx.account_id,
                                                 SaleLine.id.in_(line_ids)))
    # Old records may have a category that is deleted now.
    categories = ctx.db.scalars(ctx.query(CashCategory, with_deleted=True))
    return PeriodData(
        sales=rows(Sale), returns=returns, sold_lines={line.id: line for line in sold},
        payments=rows(Payment), stock_ins=rows(StockIn),
        supplier_payments=rows(SupplierPayment), cash=rows(CashRecord),
        categories={category.id: category for category in categories})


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


def _total(rows: Iterable, field: str) -> int:
    """Sum of one field of all rows."""
    return sum(getattr(row, field) for row in rows)


def _in_cash(rows: Iterable) -> int:
    """Sum of the records that were paid in cash, not by card."""
    return sum(row.amount for row in rows if row.method == "cash")


def _cash_desk(data: PeriodData) -> dict:
    """Cash that should be in the desk after this period (cards are not counted)."""
    paid_at_delivery = sum(delivery.sign * delivery.paid for delivery in data.stock_ins
                           if delivery.method == "cash")
    desk = {
        "sales": _total(data.sales, "paid_cash"),
        "debt_payments": _in_cash(data.payments),
        "income": _in_cash(data.income()),
        "suppliers": paid_at_delivery + _in_cash(data.supplier_payments),
        "expenses": _in_cash(data.expenses()),
        "taken_home": _in_cash(data.taken_home()),
        "returns": _total(data.returns, "cash_back"),
    }
    came = desk["sales"] + desk["debt_payments"] + desk["income"]
    went = desk["suppliers"] + desk["expenses"] + desk["taken_home"] + desk["returns"]
    return {**desk, "expected": came - went}


def make_report(ctx: Context, first: date, last: date, branch_id: uuid.UUID | None) -> dict:
    """All numbers of a period."""
    data = load_period(ctx, first, last, branch_id)
    profit = _profit(data)
    sales, returned = _total(data.sales, "total"), _total(data.returns, "total")
    expenses = _total(data.expenses(), "amount")
    return {
        "first": first, "last": last, "sale_count": len(data.sales), "sales": sales,
        "by_cash": _total(data.sales, "paid_cash"),
        "by_card": _total(data.sales, "paid_card"),
        "by_credit": _total(data.sales, "credit"),
        "returns": returned, "revenue": sales - returned, **profit,
        # Shown separately: a loan or added money is income of the desk, not profit.
        "other_income": _total(data.income(), "amount"),
        "expenses": expenses,
        "expenses_by_category": _by_name((data.category_name(record), record.amount)
                                         for record in data.expenses()),
        "net_profit": profit["gross_profit"] - expenses,
        "taken_home": _total(data.taken_home(), "amount"),
        "debt_payments": _total(data.payments, "amount"),
        "deliveries": sum(delivery.sign * delivery.total for delivery in data.stock_ins),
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

    def made_by(user: User, rows: list) -> list:
        """Only the records this person made."""
        return [row for row in rows if row.created_by == user.id]

    result = []
    for user in ctx.db.scalars(ctx.query(User, with_deleted=True).order_by(User.created_at)):
        sales = made_by(user, data.sales)
        row = {"user_id": user.id, "name": user.name, "sale_count": len(sales),
               "sales": _total(sales, "total"), "credit": _total(sales, "credit"),
               "payments": _total(made_by(user, data.payments), "amount"),
               "returns": _total(made_by(user, data.returns), "total"),
               "cancelled": cancelled[user.id]}
        did_something = (row["sale_count"] or row["payments"] or row["returns"]
                         or row["cancelled"])
        # Someone who left long ago is shown only if they did something in this period.
        if did_something or not user.is_deleted:
            result.append(row)
    return result
