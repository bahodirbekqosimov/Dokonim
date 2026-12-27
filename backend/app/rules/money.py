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
