"""Checks the calculation rules against the shared examples in contract/."""
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from app.rules import money, plan
from app.rules.debt import Event, rate_customer, split_debt
from app.rules.subscription import PaidMonths, end_after_payments

CONTRACT = Path(__file__).resolve().parents[2] / "contract"


def load(name: str) -> dict:
    """Reads a JSON file from the contract folder and returns its data."""
    return json.loads((CONTRACT / name).read_text())


def day(text: str | None) -> date | None:
    """Converts a date string into a date object, or returns None."""
    return date.fromisoformat(text) if text else None


DEBT, PLAN, MONEY = load("debt.json"), load("plan.json"), load("money.json")
SUBSCRIPTION = load("subscription.json")


@pytest.mark.parametrize("case", DEBT["cases"], ids=lambda case: case["name"])
def test_debt(case):
    """Customer debt amounts, open parts, and ratings match contract cases."""
    state = split_debt([Event(day(event["day"]), event["amount"], day(event.get("due")))
                        for event in case["events"]])
    assert (state.debt, state.overpaid) == (case["debt"], case["overpaid"])
    assert [{"day": str(part.day), "left": part.left} for part in state.open] == case["open"]
    assert rate_customer([state], day(DEBT["today"]), DEBT["reminder_days"]) == case["rating"]


@pytest.mark.parametrize("case", PLAN["schedules"], ids=lambda case: case["name"])
def test_schedule(case):
    """Payment plans split into the expected monthly dates and amounts."""
    rows = plan.make_schedule(case["amount"], case["months"], day(case["first"]))
    assert [[str(due), amount] for due, amount in rows] == case["rows"]


@pytest.mark.parametrize("case", PLAN["states"], ids=lambda case: case["name"])
def test_plan_state(case):
    """Payment plan row statuses and remaining balances match contract values."""
    state = plan.plan_state([(day(due), amount) for due, amount in case["rows"]], case["paid"],
                            day(PLAN["today"]))
    assert [month.status for month in state.rows] == case["statuses"]
    assert (state.left, state.late, state.today) == (case["left"], case["late"], case["today"])


@pytest.mark.parametrize("case", MONEY["lines"])
def test_line_total(case):
    """Multiplying item quantity by unit price returns the expected total."""
    assert money.line_total(Decimal(case["qty"]), case["price"]) == case["total"]


def test_sold_by_sum():
    """Custom sale totals are accepted when valid and rejected otherwise."""
    assert money.line_total(Decimal("0.227"), 22000, 5000) == 5000
    assert money.line_total(Decimal("0.227"), 22000, 9000) is None


@pytest.mark.parametrize("case", MONEY["average_cost"])
def test_average_cost(case):
    """New stock updates the average cost according to contract examples."""
    result = money.average_cost(Decimal(case["stock"]), Decimal(case["cost"]),
                                Decimal(case["qty"]), Decimal(case["price"]))
    assert result == case["result"]


@pytest.mark.parametrize("case", MONEY["suggested_price"])
def test_suggested_price(case):
    """Suggested sale prices adjust correctly when supply costs change."""
    assert money.suggested_price(case["price"], Decimal(case["old_cost"]),
                                 Decimal(case["new_cost"])) == case["result"]


@pytest.mark.parametrize("case", SUBSCRIPTION["ends"], ids=lambda case: case["name"])
def test_end_of_subscription(case):
    """The panel shows the same new end of the subscription before the payment is written."""
    payment = PaidMonths(day(case["day"]), case["months"])
    assert end_after_payments(day(case["until"]), [payment]) == day(case["end"])


def test_several_payments():
    """Every payment continues from the end of the one before it, or from its own day."""
    payments = [PaidMonths(date(2026, 9, 5), 1), PaidMonths(date(2026, 9, 20), 1),
                PaidMonths(date(2026, 12, 1), 2)]
    assert end_after_payments(None, payments[:2]) == date(2026, 11, 5)
    assert end_after_payments(None, payments) == date(2027, 2, 1)
    assert end_after_payments(date(2026, 8, 1), []) == date(2026, 8, 1)
