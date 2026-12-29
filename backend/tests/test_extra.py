"""Settings, goods sent back, baskets, customer page, files and the subscription."""
import json
from datetime import datetime, timedelta
from io import BytesIO
from pathlib import Path

from openpyxl import Workbook, load_workbook
from sqlalchemy import text

from app.core.clock import now, today
from tests.helpers import add_seller, open_shop, pay


def run_sql(query: str, **values) -> None:
    """Executes a raw SQL query with the given parameters."""
    from app.core.db import engine
    with engine.begin() as conn:
        conn.execute(text(query), values)


def day_params(**more) -> dict:
    """Returns a dict with today as first and last dates, plus extra keys."""
    return {"first": str(today()), "last": str(today()), **more}


def test_settings(shop):
    """Checks that shop settings can be patched and returned correctly."""
    result = shop.patch("/settings", pin_lock=True, usd_rate=12500)
    assert result["pin_lock"] is True and result["usd_rate_at"] is not None


def test_goods_sent_back_to_supplier(shop):
    """Verifies returning goods updates stock, cost and supplier debt."""
    base = shop.post("/suppliers", name="Baza")["id"]
    tea = shop.post("/items", branch_id=shop.branch, name="Choy", opening_stock=10,
                    opening_cost=1000)["id"]
    body = {"branch_id": shop.branch, "supplier_id": base}
    shop.post("/stock-ins", **body, lines=[{"item_id": tea, "qty": 10, "price": 2000}])
    seller = add_seller(shop)
    back = seller.post("/stock-ins", **body, kind="return",
                       lines=[{"item_id": tea, "qty": 5}])["stock_in"]

    def state():
        """Returns current stock, cost and supplier debt values."""
        item = shop.get("/sync/pull")["rows"]["items"][0]
        return item["stock"], item["cost"], shop.get("/suppliers")[0]["debt"]

    assert state() == (15, 1500, 20000)
    shop.put(f"/stock-ins/{back['id']}/prices", paid=4000,
             prices=[{"line_id": back["lines"][0]["id"], "price": 2000}])
    # 20 x 1500 - 5 x 2000 = 20000 for 15. The supplier gave 4000 back at once.
    assert state() == (15, 1333.3333, 14000)
    report = shop.get("/reports", **day_params())
    assert (report["deliveries"], report["cash"]["suppliers"]) == (10000, -4000)
    kinds = [row["kind"] for row in shop.get(f"/suppliers/{base}")["rows"]]
    assert kinds == ["delivery", "return"]
    shop.delete(f"/stock-ins/{back['id']}")
    assert state() == (20, 1500, 20000)


def test_stock_corrections_leave_a_trace(client, shop):
    """The owner sees every correction with the stock before and after it, also of a size."""
    shoe = shop.post("/items", branch_id=shop.branch, name="Tufli")["id"]
    size = shop.post("/items", branch_id=shop.branch, name="42", parent_id=shoe, price=100,
                     opening_stock=5)["id"]
    sale = shop.post("/sales", branch_id=shop.branch, paid_cash=100,
                     lines=[{"item_id": size, "name": "42", "price": 100}])
    shop.post("/stock-corrections", item_id=size, change=-1)
    # A sale cancelled later must not change what the first correction says.
    shop.delete(f"/sales/{sale['id']}")
    shop.post("/stock-corrections", item_id=size, change=2.5, note="Sanoq")
    rows = shop.get(f"/items/{shoe}/corrections")
    assert [(row["before"], row["after"], row["note"]) for row in rows] == [
        (4, 6.5, "Sanoq"), (4, 3, "")]
    assert {(row["item_id"], row["created_by"]) for row in rows} == {(size, shop.user["id"])}
    assert shop.get(f"/items/{size}/corrections") == rows
    add_seller(shop).get(f"/items/{shoe}/corrections", expect=403)
    open_shop(client, "934445566").get(f"/items/{shoe}/corrections", expect=404)


def test_seller_cancels_only_a_fresh_record(shop):
    """After the time in contract/rights.json only the owner can cancel. Phones use the same time."""
    contract = Path(__file__).resolve().parents[2] / "contract" / "rights.json"
    limit = json.loads(contract.read_text())["undo_minutes"]
    seller = add_seller(shop)
    ali = shop.post("/customers", name="Ali")["id"]
    shop.post("/sales", branch_id=shop.branch, customer_id=ali, lines=[{"name": "Un", "price": 900}])

    def payment_of(minutes: int) -> str:
        """Id of a payment that the seller took some minutes ago."""
        paid = seller.post("/payments", branch_id=shop.branch, customer_id=ali, amount=100)["id"]
        run_sql("UPDATE payments SET created_at = :time WHERE id = :id", id=paid,
                time=now() - timedelta(minutes=minutes))
        return paid

    seller.delete(f"/payments/{payment_of(limit - 1)}")
    old = payment_of(limit + 1)
    assert seller.delete(f"/payments/{old}", expect=403)["error"] == "owner_only"
    shop.delete(f"/payments/{old}")


def test_baskets(shop):
    """Ensures basket creation, update, total calculation and deletion work."""
    line = {"name": "Mix", "qty": 1.5, "price": 1000}
    basket = shop.post("/baskets", branch_id=shop.branch, kind="quote", title="Ali", lines=[line])
    assert (basket["total"], basket["lines"][0]["qty"]) == (1500, 1.5)
    seller = add_seller(shop)
    seller.put(f"/baskets/{basket['id']}", branch_id=shop.branch, kind="cart", lines=[line, line])
    assert seller.get("/sync/pull")["rows"]["baskets"][0]["total"] == 3000
    seller.delete(f"/baskets/{basket['id']}")


def test_customer_page(client, shop, caplog):
    """Validates public debt page shows correct info without exposing secrets."""
    ali = shop.post("/customers", name="Ali", phone="901234567")["id"]
    shop.post("/customers", name="Vali")
    shop.post("/sales", branch_id=shop.branch, customer_id=ali,
              lines=[{"name": "Un", "price": 7000}])
    code = shop.post(f"/customers/{ali}/share")["share_code"]
    assert shop.post(f"/customers/{ali}/share")["share_code"] == code
    with caplog.at_level("INFO", logger="app"):
        page = client.get(f"/api/public/debt/{code}")
    our_logs = [record.getMessage() for record in caplog.records if record.name.startswith("app")]
    assert not [message for message in our_logs if code in message]
    assert (page.json()["debt"], page.json()["customer_name"]) == (7000, "Ali")
    for secret in ("901234567", "Vali", "rating", ali):
        assert secret not in page.text
    shop.delete(f"/customers/{ali}/share")
    assert client.get(f"/api/public/debt/{code}").status_code == 404


def test_guessing_customer_pages_is_limited(client):
    """Confirms 30 bad debt page requests return 404 and the 31st returns 429."""
    codes = [client.get(f"/api/public/debt/wrong{number}").status_code for number in range(31)]
    assert codes[:30] == [404] * 30 and codes[30] == 429


def test_read_customers_from_file(shop):
    """Tests importing customers from a file handles data parsing and errors."""
    book = Workbook()
    for row in (["Ism", "Telefon", "Qarz"], ["Ali", 901234567, 50000],
                ["Vali", "+998 91 000 11 22", "120 000"], ["", "", ""], ["Hasan", "yo'q", None]):
        book.active.append(row)
    file = BytesIO()
    book.save(file)

    def send(content: bytes, expect: int = 200):
        """Posts a file to the read-file endpoint and returns the response."""
        return shop.call("POST", "/customers/read-file", expect, files={"file": ("a", content)})

    people = send(file.getvalue())
    assert [(person["name"], person["phone"], person["debt"]) for person in people] == [
        ("Ali", "998901234567", 50000), ("Vali", "998910001122", 120000), ("Hasan", "", 0)]
    assert send("Ism;Telefon;Qarz\nOlim;901234567;5 000".encode())[0]["debt"] == 5000
    assert send(b"PK broken", 400)["error"] == "file_not_readable"
    assert shop.get("/customers") == []


def test_notebook_file(shop):
    """Checks notebook report Excel contains expected sheets, data and access control."""
    ali = shop.post("/customers", name="=Ali")["id"]
    shop.post("/sales", branch_id=shop.branch, customer_id=ali, lines=[{"name": "Un", "price": 9}])
    book = load_workbook(BytesIO(shop.get("/reports/notebook").content))
    assert book.sheetnames == ["Mijozlar", "Yozuvlar", "Mollar", "Ta'minotçilar"]
    assert (book["Mijozlar"]["A4"].data_type, book["Mijozlar"]["D4"].value) == ("s", 9)
    add_seller(shop).get("/reports/notebook", expect=403)


def test_old_cash_sales_stay_on_the_server(shop):
    """Ensures old cash sales stay on server while credit sales are synced."""
    ali = shop.post("/customers", name="Ali")["id"]
    line = [{"name": "Un", "price": 100}]
    old = (now() - timedelta(days=100)).isoformat()
    cash = shop.post("/sales", branch_id=shop.branch, lines=line, paid_cash=100, happened_at=old)
    credit = shop.post("/sales", branch_id=shop.branch, lines=line, customer_id=ali,
                       happened_at=old)
    run_sql("UPDATE sales SET updated_at = happened_at")
    assert [sale["id"] for sale in shop.get("/sync/pull")["rows"]["sales"]] == [credit["id"]]
    day = str(today() - timedelta(days=100))
    saved = shop.get("/sales", first=day, last=day)
    assert {sale["id"] for sale in saved} == {cash["id"], credit["id"]}
    shop.get("/sales", expect=400, first="2026-01-01", last="2026-12-01")


def test_seller_report(shop):
    """The report shows sales, payments and cancelled records of each person."""
    seller = add_seller(shop)
    line = [{"name": "Un", "price": 100}]
    for _ in range(2):
        sale = seller.post("/sales", branch_id=shop.branch, lines=line, paid_cash=100)
    seller.delete(f"/sales/{sale['id']}")
    rows = {row["name"]: row for row in shop.get("/reports/sellers", **day_params())}
    assert (rows["Seller"]["sale_count"], rows["Seller"]["cancelled"]) == (1, 1)
    assert rows["Owner"]["sales"] == 0
    seller.get("/reports/sellers", expect=403, **day_params())


def test_seller_report_shows_who_left(shop):
    """A deleted seller stays in the report if they did anything in the period."""
    seller = add_seller(shop)
    sale = shop.post("/sales", branch_id=shop.branch, paid_cash=100,
                     lines=[{"name": "Un", "price": 100}])
    shop.delete(f"/staff/{seller.user['id']}")
    assert len(shop.get("/reports/sellers", **day_params())) == 1
    second = add_seller(shop)
    second.post("/returns", sale_id=sale["id"], cash_back=100,
                lines=[{"sale_line_id": sale["lines"][0]["id"], "qty": 1}])
    shop.delete(f"/staff/{second.user['id']}")
    returns = [row["returns"] for row in shop.get("/reports/sellers", **day_params())]
    assert returns == [0, 100]


def test_unpaid_shop_is_read_only(client, shop, admin):
    """Tests subscription states cause read-only mode and proper error responses."""
    seller = add_seller(shop)
    shop_id = shop.tokens["account"]["id"]

    def end_was(days: int) -> str:
        """Set the end of the paid time and return the state of the subscription."""
        run_sql("UPDATE accounts SET paid_until = :day", day=today() - timedelta(days=days))
        return shop.get("/me")["subscription"]["state"]

    assert [end_was(days) for days in (-4, -3, 0, 5)] == ["active", "ending", "ending", "grace"]
    shop.post("/customers", name="Ali")
    assert end_was(6) == "read_only"
    assert shop.post("/customers", 402, name="Vali")["error"] == "subscription_ended"
    assert len(shop.get("/customers")) == 1
    # An unpaid owner can still remove a seller.
    shop.delete(f"/staff/{seller.user['id']}")
    pay(admin, shop_id, months=1)
    shop.post("/customers", name="Vali")
    assert shop.get("/me")["subscription"]["state"] == "active"


def test_night_work_time():
    """Validates scheduler computes seconds until night work start correctly."""
    from app.core.config import settings
    from app.jobs.scheduler import seconds_until_start
    assert seconds_until_start(datetime(2026, 12, 27, 1, 0, tzinfo=settings.timezone)) == 3600
    assert seconds_until_start(datetime(2026, 12, 27, 2, 0, tzinfo=settings.timezone)) == 86400


def test_other_shop_cannot_use_new_records(client, shop):
    """Confirms another shop cannot access customers or baskets created in a different shop."""
    other = open_shop(client, "934445566")
    ali = shop.post("/customers", name="Ali")["id"]
    basket = shop.post("/baskets", branch_id=shop.branch, kind="cart", lines=[])["id"]
    other.post(f"/customers/{ali}/share", expect=404)
    other.delete(f"/baskets/{basket}", expect=404)
