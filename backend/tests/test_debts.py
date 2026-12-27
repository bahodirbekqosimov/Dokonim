"""Customers, credit sales, payments, due dates and plans through the API."""
from datetime import timedelta

import pytest

from app.core.clock import now, today
from tests.helpers import add_seller, open_shop


def ago(days: int) -> str:
    return (now() - timedelta(days=days)).isoformat()


@pytest.fixture
def ali(shop):
    return shop.post("/customers", name="Ali Valiyev", phone="90 123 45 67")["id"]


def lend(phone, customer, amount, expect=None, **more):
    """Write a credit sale as one sum."""
    paid = {k: more.pop(k) for k in ("paid_cash", "paid_card") if k in more}
    return phone.post("/sales", expect, branch_id=phone.branch, customer_id=customer,
                      lines=[{"name": "Mol", "price": amount}], **paid, **more)


def pay(phone, customer, amount, expect=None, **more):
    return phone.post("/payments", expect, branch_id=phone.branch, customer_id=customer,
                      amount=amount, **more)


def debt(phone, customer):
    return phone.get(f"/customers/{customer}")["debt"]


def test_credit_and_payment(shop, ali):
    sale = lend(shop, ali, 50000, paid_cash=10000, paid_card=5000)
    assert (sale["credit"], sale["number"]) == (35000, 1)
    pay(shop, ali, 20000, method="card")
    assert debt(shop, ali) == 15000
    assert pay(shop, ali, 15001, expect=409)["debt"] == 15000
    pay(shop, ali, 15000)
    assert debt(shop, ali) == 0


def test_bad_sales(shop, ali):
    line = [{"name": "Mol", "price": 1000}]
    body = {"branch_id": shop.branch, "lines": line}
    assert shop.post("/sales", 400, **body)["error"] == "customer_needed"
    assert shop.post("/sales", 400, **body, paid_cash=2000)["error"] == "paid_more_than_total"
    shop.post("/sales", 422, **body, paid_cash=-5)
    shop.post("/sales", 422, **body, wrong_field=1)


def test_list_search_and_sort(shop, ali):
    zokir = shop.post("/customers", name="Zokir")["id"]
    lend(shop, ali, 1000)
    lend(shop, zokir, 5000, happened_at=ago(1))
    names = lambda **p: [c["name"] for c in shop.get("/customers", **p)]
    assert names() == ["Zokir", "Ali Valiyev"]
    assert names(sort="name") == ["Ali Valiyev", "Zokir"]
    assert names(sort="oldest") == ["Zokir", "Ali Valiyev"]
    assert names(search="123 45") == ["Ali Valiyev"]
    assert names(search="zok") == ["Zokir"]


def test_limit_warns_or_blocks(shop, ali):
    shop.put(f"/customers/{ali}", name="Ali", debt_limit=10000)
    assert lend(shop, ali, 15000, expect=409)["error"] == "limit_warning"
    lend(shop, ali, 15000, allow_over_limit=True)
    shop.patch("/settings", limit_blocks=True)
    assert lend(shop, ali, 1, expect=409, allow_over_limit=True)["error"] == "limit_blocked"


def test_reminders_and_summary(shop, ali):
    vali = shop.post("/customers", name="Vali")["id"]
    lend(shop, ali, 1000, happened_at=ago(10), due_date=str(today() - timedelta(days=3)))
    lend(shop, vali, 2000, due_date=str(today()))
    old = shop.post("/customers", name="Old")["id"]
    lend(shop, old, 3000, happened_at=ago(20))
    result = [(r["name"], r["status"], r["days"]) for r in shop.get("/debts/reminders")]
    assert result == [("Ali Valiyev", "late", 3), ("Vali", "today", 0), ("Old", "no_date", 20)]
    assert shop.get("/debts/summary") == {
        "total": 6000, "debtors": 3, "late": 1, "today": 1, "overpaid": 0}


def test_statement(shop, ali):
    lend(shop, ali, 10000, happened_at=ago(2))
    pay(shop, ali, 4000, happened_at=ago(1), note="Always late")
    answer = shop.get(f"/customers/{ali}/statement")
    assert [(r["kind"], r["amount"], r["balance"]) for r in answer["rows"]] == [
        ("sale", 10000, 10000), ("payment", -4000, 6000)]
    # The customer never sees the rating or what the shop wrote for itself.
    assert "rating" not in answer and "Always late" not in str(answer)


def test_plan(shop, ali):
    lend(shop, ali, 7000)
    sale = {"branch_id": shop.branch, "customer_id": ali, "paid_cash": 200000,
            "lines": [{"name": "Muzlatgich", "price": 1200000}]}
    plan = shop.post("/plans", sale=sale, months=4, first_due=str(today()))
    assert (plan["number"], plan["title"], len(plan["schedule"])) == ("K-0001", "Muzlatgich", 4)
    assert debt(shop, ali) == 1007000
    # A plan payment and an ordinary payment do not mix.
    pay(shop, ali, 7001, expect=409)
    pay(shop, ali, 250000, plan_id=plan["id"])
    card = shop.get(f"/customers/{ali}")["branches"][0]
    assert (card["ordinary_debt"], card["plans"][0]["left"]) == (7000, 750000)
    assert shop.delete(f"/sales/{plan['sale_id']}", expect=409)["error"] == "plan_has_payments"


def test_cancel_rights(shop, ali):
    from sqlalchemy import text

    from app.core.db import engine
    seller = add_seller(shop)
    own, owners = lend(seller, ali, 1000), lend(shop, ali, 2000)
    seller.delete(f"/sales/{owners['id']}", expect=403)
    with engine.begin() as conn:
        conn.execute(text("UPDATE sales SET created_at = created_at - interval '1 hour'"))
    seller.delete(f"/sales/{own['id']}", expect=403)
    shop.delete(f"/sales/{own['id']}")
    assert debt(shop, ali) == 2000
    assert shop.get(f"/sales/{own['id']}")["is_deleted"] is True


def test_delete_customer(shop, ali):
    lend(shop, ali, 1000)
    shop.delete(f"/customers/{ali}", expect=409)
    pay(shop, ali, 1000)
    add_seller(shop).delete(f"/customers/{ali}", expect=403)
    shop.delete(f"/customers/{ali}")
    assert shop.get("/customers") == []
    lend(shop, ali, 1000, expect=404)
    # The deleted id cannot be used again.
    assert shop.post("/customers", 409, id=ali, name="Ali")["error"] == "id_taken"


def test_other_shop_sees_nothing(client, shop, ali):
    other = open_shop(client, "934445566")
    lend(shop, ali, 1000)
    assert other.get("/customers") == []
    other.get(f"/customers/{ali}", expect=404)
    lend(other, ali, 1000, expect=404)
    other.post("/payments", 404, branch_id=shop.branch, customer_id=ali, amount=1)


def test_groups(shop, ali):
    group = shop.post("/customer-groups", name="Ustalar")["id"]
    shop.put(f"/customers/{ali}", name="Ali", group_id=group)
    assert len(shop.get("/customers", group_id=group)) == 1
    shop.delete(f"/customer-groups/{group}")
    assert shop.get(f"/customers/{ali}")["group_id"] is None
