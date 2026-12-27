"""Checks the calculation rules against the shared examples in contract/."""
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from app.rules import money, plan
from app.rules.debt import Event, rate_customer, split_debt

CONTRACT = Path(__file__).resolve().parents[2] / "contract"


def load(name: str) -> dict:
    return json.loads((CONTRACT / name).read_text())


def day(text: str | None) -> date | None:
    return date.fromisoformat(text) if text else None


DEBT, PLAN, MONEY = load("debt.json"), load("plan.json"), load("money.json")


@pytest.mark.parametrize("case", DEBT["cases"], ids=lambda c: c["name"])
def test_debt(case):
    state = split_debt([Event(day(e["day"]), e["amount"], day(e.get("due")))
                        for e in case["events"]])
    assert (state.debt, state.overpaid) == (case["debt"], case["overpaid"])
    assert [{"day": str(p.day), "left": p.left} for p in state.open] == case["open"]
    assert rate_customer([state], day(DEBT["today"]), DEBT["reminder_days"]) == case["rating"]


@pytest.mark.parametrize("case", PLAN["schedules"], ids=lambda c: c["name"])
def test_schedule(case):
    rows = plan.make_schedule(case["amount"], case["months"], day(case["first"]))
    assert [[str(due), amount] for due, amount in rows] == case["rows"]


@pytest.mark.parametrize("case", PLAN["states"], ids=lambda c: c["name"])
def test_plan_state(case):
    state = plan.plan_state([(day(d), a) for d, a in case["rows"]], case["paid"],
                            day(PLAN["today"]))
    assert [m.status for m in state.rows] == case["statuses"]
    assert (state.left, state.late, state.today) == (case["left"], case["late"], case["today"])


@pytest.mark.parametrize("case", MONEY["lines"])
def test_line_total(case):
    assert money.line_total(Decimal(case["qty"]), case["price"]) == case["total"]


def test_sold_by_sum():
    assert money.line_total(Decimal("0.227"), 22000, 5000) == 5000
    assert money.line_total(Decimal("0.227"), 22000, 9000) is None


@pytest.mark.parametrize("case", MONEY["average_cost"])
def test_average_cost(case):
    result = money.average_cost(Decimal(case["stock"]), Decimal(case["cost"]),
                                Decimal(case["qty"]), Decimal(case["price"]))
    assert result == case["result"]


@pytest.mark.parametrize("case", MONEY["suggested_price"])
def test_suggested_price(case):
    assert money.suggested_price(case["price"], Decimal(case["old_cost"]),
                                 Decimal(case["new_cost"])) == case["result"]
