"""Rounding rules for money. Examples: contract/money.json."""
from decimal import ROUND_HALF_UP, Decimal


def whole(value: Decimal) -> int:
    """Round to whole so'm, half up (the same as JavaScript for positive numbers)."""
    return int(value.quantize(Decimal(1), ROUND_HALF_UP))


def line_total(qty: Decimal, price: int, given: int | None = None) -> int | None:
    """Sum of one line. `given` is used when goods are sold by sum ("sugar for 5000").

    Returns None if the given sum does not fit quantity x price. Quantity has 3
    decimals, so the difference may be at most one step of quantity.
    """
    exact = qty * price
    if given is None:
        return whole(exact)
    return given if abs(exact - given) <= Decimal(price) / 1000 + 1 else None


COST_STEP = Decimal("0.0001")


def average_cost(stock: Decimal, cost: Decimal | None, qty: Decimal, unit_cost: Decimal
                 ) -> Decimal:
    """Average cost after a delivery. Unknown old cost or no old stock: the new cost."""
    if cost is None or cost <= 0 or stock <= 0:
        return unit_cost.quantize(COST_STEP, ROUND_HALF_UP)
    value = stock * cost + qty * unit_cost
    return (value / (stock + qty)).quantize(COST_STEP, ROUND_HALF_UP)


def cost_without(stock: Decimal, cost: Decimal, qty: Decimal, unit_cost: Decimal) -> Decimal:
    """Average cost after a delivery is taken back. If nothing is left, it stays the same."""
    left, value = stock - qty, stock * cost - qty * unit_cost
    if left <= 0 or value <= 0:
        return cost
    return (value / left).quantize(COST_STEP, ROUND_HALF_UP)


def cost_after_change(stock: Decimal, cost: Decimal, change: Decimal) -> Decimal | None:
    """Average cost when the goods in stock become worth more or less in total.

    Returns None if there is no stock or its value would not be positive.
    """
    value = stock * cost + change
    if stock <= 0 or value <= 0:
        return None
    return (value / stock).quantize(COST_STEP, ROUND_HALF_UP)


def suggested_price(price: int, old_cost: Decimal, new_cost: Decimal) -> int:
    """Sale price that keeps the old profit share. Prices from 1000 are rounded to 100."""
    new_price = price * new_cost / old_cost
    return whole(new_price / 100) * 100 if new_price >= 1000 else whole(new_price)
