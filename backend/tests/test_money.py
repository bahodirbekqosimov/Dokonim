"""Suppliers, cash desk, profit report and Excel."""
import pytest

from app.core.clock import today
from tests.excel_reader import Book
from tests.helpers import add_seller, open_shop


def report(phone, **params):
    """Ask the server for today report and return the data."""
    return phone.get("/reports", first=str(today()), last=str(today()), **params)


def excel(phone) -> Book:
    """Download the current month Excel report and return a workbook."""
    answer = phone.get("/reports/excel", year=today().year, month=today().month)
    return Book(answer.content)


@pytest.fixture
def base(shop):
    """Create a test supplier and return its ID."""
    return shop.post("/suppliers", name="Ulgurji baza", phone="901234567")["id"]


@pytest.fixture
def busy(shop, base):
    """A shop after a day with every kind of record."""
    branch = shop.branch
    ali = shop.post("/customers", name="Ali")["id"]
    sugar = shop.post("/items", branch_id=branch, name="Shakar", unit="kg", price=14000)["id"]
    shop.post("/stock-ins", branch_id=branch, supplier_id=base, paid=300000,
              lines=[{"item_id": sugar, "qty": 50, "price": 10000}])

    def sell(qty, **more):
        """Record a sale of sugar and return the created sale."""
        return shop.post("/sales", branch_id=branch, lines=[
            {"item_id": sugar, "name": "Shakar", "unit": "kg", "qty": qty, "price": 14000}],
            **more)

    mixed = sell(10, customer_id=ali, paid_cash=50000, paid_card=40000)
    sell(2.5, paid_cash=35000)
    shop.post("/sales", branch_id=branch, paid_cash=3000,
              lines=[{"name": "=1+1", "price": 3000}])
    shop.post("/returns", sale_id=mixed["id"], cash_back=4000, lines=[
        {"sale_line_id": mixed["lines"][0]["id"], "qty": 1}])
    shop.post("/payments", branch_id=branch, customer_id=ali, amount=20000)
    shop.post("/supplier-payments", supplier_id=base, branch_id=branch, amount=50000)
    rent = shop.post("/cash-categories", name="Ijara")["id"]
    home = shop.post("/cash-categories", name="Uyga", is_personal=True)["id"]
    for category, amount in ((rent, 7000), (home, 5000)):
        shop.post("/cash", branch_id=branch, category_id=category, kind="out", amount=amount)
    shop.post("/cash", branch_id=branch, kind="in", amount=400000)
    return shop


def test_supplier_debt(shop, base):
    """Deliveries and payments update the supplier debt correctly."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy")["id"]
    body = {"branch_id": shop.branch, "supplier_id": base,
            "lines": [{"item_id": tea, "qty": 10, "price": 1000}]}
    assert shop.post("/stock-ins", 400, **body, paid=10001)["error"] == "paid_more_than_total"
    shop.post("/stock-ins", **body, paid=4000)
    assert shop.get("/suppliers")[0]["debt"] == 6000
    assert shop.delete(f"/suppliers/{base}", expect=409)["debt"] == 6000
    paid = shop.post("/supplier-payments", supplier_id=base, branch_id=shop.branch, amount=6000)
    assert [row["balance"] for row in shop.get(f"/suppliers/{base}")["rows"]] == [6000, 0]
    shop.delete(f"/supplier-payments/{paid['id']}")
    assert shop.get("/suppliers")[0]["debt"] == 6000


def test_seller_does_not_see_supplier_sums(shop, base):
    """A seller cannot see supplier balances, payments, or shop reports."""
    trusted = add_seller(shop, can_see_cost=True)
    tea = shop.post("/items", branch_id=shop.branch, name="Choy")["id"]
    line = {"item_id": tea, "qty": 1, "price": 1000}
    body = {"branch_id": shop.branch, "supplier_id": base, "lines": [line]}
    trusted.post("/stock-ins", 403, **body, paid=500)
    shop.post("/stock-ins", **body, paid=500)
    shop.post("/supplier-payments", supplier_id=base, branch_id=shop.branch, amount=100)
    rows = trusted.get("/sync/pull")["rows"]
    assert "supplier_payments" not in rows and "paid" not in rows["stock_ins"][0]
    assert "supplier_payments" in shop.get("/sync/pull")["rows"]
    for path in ("/suppliers", f"/suppliers/{base}"):
        trusted.get(path, expect=403)
    report_params = {"first": str(today()), "last": str(today())}
    trusted.get("/reports", expect=403, **report_params)
    trusted.get("/reports/excel", expect=403, year=2026, month=12)


def test_owner_adds_supplier_and_price_later(shop, base):
    """The owner can set a supplier and item prices on past deliveries."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy")["id"]
    got = add_seller(shop).post("/stock-ins", branch_id=shop.branch,
                                lines=[{"item_id": tea, "qty": 10}])["stock_in"]
    shop.put(f"/stock-ins/{got['id']}/prices", supplier_id=base, paid=2000,
             prices=[{"line_id": got["lines"][0]["id"], "price": 500}])
    assert shop.get("/suppliers")[0]["debt"] == 3000


def test_seller_sees_only_own_cash(shop):
    """A seller only syncs their own cash entries and cannot make categories."""
    seller = add_seller(shop)
    shop.post("/cash", branch_id=shop.branch, kind="out", amount=1)
    own = seller.post("/cash", branch_id=shop.branch, kind="out", amount=2)
    assert [row["amount"] for row in seller.get("/sync/pull")["rows"]["cash_records"]] == [2]
    assert len(shop.get("/sync/pull")["rows"]["cash_records"]) == 2
    seller.delete(f"/cash/{own['id']}")
    seller.post("/cash-categories", expect=403, name="Yangi")


def test_report(busy):
    """The report correctly calculates revenue, profit, expenses, and cash."""
    result = report(busy)
    assert (result["sales"], result["returns"], result["revenue"]) == (178000, 14000, 164000)
    assert (result["by_cash"], result["by_card"], result["by_credit"]) == (88000, 40000, 50000)
    # Sold 12.5 kg, 1 kg came back: 11.5 x (14000 - 10000).
    assert (result["cost"], result["gross_profit"]) == (115000, 46000)
    assert (result["expenses"], result["taken_home"]) == (7000, 5000)
    assert result["net_profit"] == 39000
    assert result["no_cost_items"] == [{"name": "=1+1", "amount": 3000}]
    assert result["cash"] == {
        "sales": 88000, "debt_payments": 20000, "income": 400000, "suppliers": 350000,
        "expenses": 7000, "taken_home": 5000, "returns": 4000, "expected": 142000}


def test_profit_when_cost_becomes_known_later(shop):
    """Goods sold and partly returned before the owner wrote their price."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy", price=5000)["id"]
    got = add_seller(shop).post("/stock-ins", branch_id=shop.branch,
                                lines=[{"item_id": tea, "qty": 10}])["stock_in"]
    sale = shop.post("/sales", branch_id=shop.branch, paid_cash=20000, lines=[
        {"item_id": tea, "name": "Choy", "qty": 4, "price": 5000}])
    for to_stock in (True, False):
        shop.post("/returns", sale_id=sale["id"], cash_back=5000, lines=[
            {"sale_line_id": sale["lines"][0]["id"], "qty": 1, "to_stock": to_stock}])
    assert report(shop)["gross_profit"] == 0

    before = shop.get("/sync/pull")
    price = {"line_id": got["lines"][0]["id"], "price": 3000}
    shop.put(f"/stock-ins/{got['id']}/prices", prices=[price])
    result = report(shop)
    # Two were really sold for 10000. Three are gone: one of them was returned damaged.
    assert (result["cost"], result["gross_profit"], result["no_cost_total"]) == (9000, 1000, 0)
    changed = shop.get("/sync/pull", since=before["rev"], key=before["key"])["rows"]
    costs = [record["lines"][0]["cost_total"] for record in changed["returns"]]
    assert sorted(costs) == [0, 3000]


def test_loss_is_marked_when_cost_becomes_known_later(shop):
    """A sale turns out to be a loss only after the owner writes the price of the delivery."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy", price=5000)["id"]
    got = add_seller(shop).post("/stock-ins", branch_id=shop.branch,
                                lines=[{"item_id": tea, "qty": 10}])["stock_in"]
    sale = shop.post("/sales", branch_id=shop.branch, paid_cash=5000, lines=[
        {"item_id": tea, "name": "Choy", "qty": 1, "price": 5000}])
    assert sale["at_loss"] is False
    price = {"line_id": got["lines"][0]["id"], "price": 6000}
    shop.put(f"/stock-ins/{got['id']}/prices", prices=[price])
    assert shop.get(f"/sales/{sale['id']}")["at_loss"] is True


def test_excel_shows_the_same_numbers(busy):
    """The monthly Excel export matches report values and keeps text safe."""
    result, book = report(busy), excel(busy)
    assert book.book.sheetnames == ["Kirim", "Sotuv", "Xarajatlar", "Oylik hisobot"]
    values = [book.value("Oylik hisobot", f"B{row}") for row in range(4, 14)]
    assert values == [
        result["revenue"], 84000, 40000, 40000, result["cost"], result["gross_profit"],
        result["expenses"], result["net_profit"], result["deliveries"], result["no_cost_total"]]
    assert values[1] + values[2] + values[3] == values[0]
    sheet = book.book["Sotuv"]
    names = {sheet[f"D{row}"].value: sheet[f"D{row}"].data_type for row in range(4, 8)}
    # A product name is never run as a formula.
    assert names["=1+1"] == "s"
    assert sheet["L4"].value == "Aralaş" and sheet["C5"].value == "Naqd mijoz"


def test_excel_tax_is_optional(busy):
    """Tax fields only appear in the Excel report when tax is enabled."""
    assert excel(busy).value("Oylik hisobot", "B16") is None
    busy.patch("/settings", tax_enabled=True, tax_percent=4, tax_id="123456789")
    book = excel(busy)
    assert book.value("Oylik hisobot", "B16") == 164000 * 0.04
    assert "123456789" in book.value("Oylik hisobot", "A2")


def test_empty_month_and_other_shop(client, busy):
    """A new shop shows zero sales in both the API report and Excel."""
    other = open_shop(client, "934445566")
    assert report(other)["sales"] == 0
    assert excel(other).value("Oylik hisobot", "B4") == 0


def test_rounded_sums_in_excel(shop):
    """Sales with fractional quantities show the expected total in Excel."""
    shop.post("/sales", branch_id=shop.branch, paid_cash=7001,
              lines=[{"name": "Un", "qty": 0.5, "price": 14001}])
    assert excel(shop).value("Oylik hisobot", "B4") == 7001


def test_report_by_branch(shop):
    """Reports can be filtered to show sales for a specific branch."""
    second = shop.post("/branches", name="Second")["id"]
    for branch, amount in ((shop.branch, 100), (second, 250)):
        shop.post("/sales", branch_id=branch, paid_cash=amount,
                  lines=[{"name": "Non", "price": amount}])
    assert report(shop)["sales"] == 350
    assert report(shop, branch_id=second)["sales"] == 250


def test_backup_keeps_everything(busy):
    """Restoring a full shop must not change a single number."""
    import os
    from pathlib import Path

    from app.core.db import SessionLocal
    from app.jobs import nightly
    from app.services.backup import restore_shop
    before = report(busy)
    assert nightly.run() == 0
    busy.post("/shop/wipe", pin="4321")
    assert report(busy)["sales"] == 0
    folder = Path(os.environ["BACKUP_DIR"]) / busy.tokens["account"]["id"]
    with SessionLocal() as db:
        restore_shop(db, folder / f"{today()}.json.gz.enc")
    assert report(busy) == before
    assert busy.get("/suppliers")[0]["debt"] == 150000


def test_delivery_price_and_cancel_protection(shop, base):
    """Paid deliveries cannot be priced below the paid amount or cancelled."""
    seller = add_seller(shop)
    trusted = add_seller(shop, "951112233", can_see_cost=True)
    tea = shop.post("/items", branch_id=shop.branch, name="Choy")["id"]
    got = seller.post("/stock-ins", branch_id=shop.branch,
                      lines=[{"item_id": tea, "qty": 10}])["stock_in"]
    shop.put(f"/stock-ins/{got['id']}/prices", supplier_id=base, paid=10000,
             prices=[{"line_id": got["lines"][0]["id"], "price": 1000}])
    # Lowering the price below what was already paid is refused.
    assert shop.put(f"/stock-ins/{got['id']}/prices", expect=400,
                    prices=[{"line_id": got["lines"][0]["id"], "price": 500}]
                    )["error"] == "paid_more_than_total"
    # Reducing paid at the same time works.
    shop.put(f"/stock-ins/{got['id']}/prices", paid=5000,
             prices=[{"line_id": got["lines"][0]["id"], "price": 500}])
    assert shop.get("/suppliers")[0]["debt"] == 0
    # Once the owner has paid it, a seller cannot cancel or re-price it.
    seller.delete(f"/stock-ins/{got['id']}", expect=403)
    trusted.put(f"/stock-ins/{got['id']}/prices", expect=403,
                prices=[{"line_id": got["lines"][0]["id"], "price": 100}])


def test_seller_cannot_change_the_price_of_the_owner(shop):
    """A trusted seller may fill in a missing price, but the owner's price stays."""
    trusted = add_seller(shop, can_see_cost=True)
    tea = shop.post("/items", branch_id=shop.branch, name="Choy")["id"]
    got = trusted.post("/stock-ins", branch_id=shop.branch,
                       lines=[{"item_id": tea, "qty": 10}])["stock_in"]

    def write_price(phone, price, expect=None):
        """Send the price of the only line."""
        return phone.put(f"/stock-ins/{got['id']}/prices", expect,
                         prices=[{"line_id": got["lines"][0]["id"], "price": price}])

    write_price(trusted, 900)
    write_price(trusted, 950)
    write_price(shop, 1000)
    write_price(trusted, 10, expect=403)
    trusted.delete(f"/stock-ins/{got['id']}", expect=403)
