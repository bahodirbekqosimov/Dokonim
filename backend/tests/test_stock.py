"""Goods, sales from stock, returns, edits, deliveries and cost."""
import uuid

import pytest

from tests.helpers import add_seller, open_shop


@pytest.fixture
def sugar(shop):
    """10 kg of sugar: cost 10000, price 14000."""
    return shop.post("/items", branch_id=shop.branch, name="Shakar", unit="kg", price=14000,
                     opening_stock=10, opening_cost=10000)["id"]


@pytest.fixture
def ali(shop):
    """Creates a new customer and returns its identifier."""
    return shop.post("/customers", name="Ali")["id"]


def line(item, qty, price=14000, **more):
    """Builds a sale line dictionary with given item, quantity and price."""
    return {"item_id": item, "name": "Shakar", "unit": "kg", "qty": qty, "price": price, **more}


def sell(phone, item, qty, price=14000, expect=None, **more):
    """Posts a sale with one line and returns the server response."""
    total = round(qty * price)
    return phone.post("/sales", expect, branch_id=phone.branch, lines=[line(item, qty, price)],
                      **{"paid_cash": total, **more})


def item_of(phone, item):
    """Retrieves the item record with the specified id from sync data."""
    return next(row for row in phone.get("/sync/pull")["rows"]["items"] if row["id"] == item)


def receive(phone, item, qty, price=None, expect=None, **more):
    """Posts a stock-in entry for an item and returns the response."""
    return phone.post("/stock-ins", expect, branch_id=phone.branch,
                      lines=[{"item_id": item, "qty": qty, "price": price, **more}])


def test_sale_takes_stock_and_keeps_cost(shop, sugar):
    """Ensures a sale reduces stock, keeps original cost, and restores stock when deleted."""
    sale = sell(shop, sugar, 2.5)
    assert sale["lines"][0]["cost_total"] == 25000
    assert item_of(shop, sugar)["stock"] == 7.5
    shop.put(f"/items/{sugar}/cost", cost=12000)
    assert shop.get(f"/sales/{sale['id']}")["lines"][0]["cost_total"] == 25000
    shop.delete(f"/sales/{sale['id']}")
    assert item_of(shop, sugar)["stock"] == 10


def test_seller_never_gets_cost(shop, sugar):
    """Checks that a seller cannot see cost information and cannot set a lower price."""
    seller = add_seller(shop)
    sell(seller, sugar, 1)
    receive(seller, sugar, 5)
    everything = str(seller.get("/sync/pull")) + str(sell(seller, sugar, 1))
    for word in ("cost", "at_loss", "10000"):
        assert word not in everything.replace("can_see_cost", "")
    receive(seller, sugar, 5, price=9000, expect=403)
    trusted = add_seller(shop, "951112233", can_see_cost=True)
    assert item_of(trusted, sugar)["cost"] == 10000


def test_loss_warning(shop, sugar):
    """Verifies that selling below cost returns a loss warning and can be forced."""
    seller = add_seller(shop)
    answer = sell(shop, sugar, 1, 9000, expect=409)
    assert (answer["error"], answer["lines"][0]["cost_total"]) == ("loss_warning", 10000)
    assert "cost_total" not in str(sell(seller, sugar, 1, 9000, expect=409))
    assert sell(shop, sugar, 1, 9000, allow_loss=True)["at_loss"] is True


def test_average_cost_and_price_idea(shop, sugar):
    """Confirms average cost updates after receiving stock and reverts when the receipt is deleted."""
    answer = receive(shop, sugar, 10, 12000)
    assert answer["stock_in"]["total"] == 120000
    assert answer["new_prices"] == [
        {"item_id": sugar, "name": "Shakar", "price": 14000, "suggested": 15400}]
    item = item_of(shop, sugar)
    assert (item["stock"], item["cost"], item["price"]) == (20, 11000, 14000)
    shop.delete(f"/stock-ins/{answer['stock_in']['id']}")
    item = item_of(shop, sugar)
    assert (item["stock"], item["cost"]) == (10, 10000)


def price_line(phone, stock_in, price, expect=None):
    """Write the price of the only line of a delivery."""
    return phone.put(f"/stock-ins/{stock_in['id']}/prices", expect,
                     prices=[{"line_id": stock_in["lines"][0]["id"], "price": price}])


def test_lower_price_lowers_the_cost(shop):
    """The price of a delivery is corrected after some of its goods were sold."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy", price=2000,
                    opening_stock=5, opening_cost=500)["id"]
    got = receive(shop, tea, 5, 1000)["stock_in"]
    sell(shop, tea, 4, 2000)
    assert item_of(shop, tea)["cost"] == 750
    price_line(shop, got, 800)
    # 6 x 750 - 5 x 200 = 3500 for the 6 that are left.
    assert item_of(shop, tea)["cost"] == 583.3333
    # Such a big change would make the stock worth nothing, so the new price is used.
    price_line(shop, got, 10)
    assert item_of(shop, tea)["cost"] == 10


def test_seller_receives_and_owner_adds_price(shop, sugar):
    """Tests that a seller's stock-in needs a price and owner can set it to update cost."""
    seller = add_seller(shop)
    got = receive(seller, sugar, 10)["stock_in"]
    assert got["needs_price"] is True and "total" not in got
    assert item_of(shop, sugar)["cost"] == 10000
    answer = shop.put(f"/stock-ins/{got['id']}/prices",
                      prices=[{"line_id": got["lines"][0]["id"], "price": 12000}])
    assert answer["stock_in"]["needs_price"] is False
    assert item_of(shop, sugar)["cost"] == 11000


def test_unknown_cost_is_filled_later(shop):
    """Shows that a sale line without cost gets cost filled after the receipt price is later added."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy", price=5000)["id"]
    got = receive(add_seller(shop), tea, 10)["stock_in"]
    sale = sell(shop, tea, 2, 5000)
    assert sale["lines"][0]["cost_total"] is None
    before = shop.get("/sync/pull")
    shop.put(f"/stock-ins/{got['id']}/prices",
             prices=[{"line_id": got["lines"][0]["id"], "price": 3000}])
    changed = shop.get("/sync/pull", since=before["rev"], key=before["key"])["rows"]
    assert changed["sales"][0]["lines"][0]["cost_total"] == 6000
    assert item_of(shop, tea)["cost"] == 3000


def test_other_units(shop):
    """Validates handling of alternative units, stock conversion, and price checks."""
    cement = shop.post("/items", branch_id=shop.branch, name="Sement", unit="qop", price=60000,
                       units=[{"name": "tonna", "size": 20, "price": 1150000}])["id"]
    receive(shop, cement, 2, 1000000, unit="tonna", unit_size=20)
    item = item_of(shop, cement)
    assert (item["stock"], item["cost"]) == (40, 50000)
    sale = shop.post("/sales", branch_id=shop.branch, paid_cash=575000, allow_loss=True, lines=[
        {"item_id": cement, "name": "Sement", "unit": "tonna", "unit_size": 20, "qty": 0.5,
         "price": 1150000}])
    assert sale["lines"][0]["cost_total"] == 500000
    assert item_of(shop, cement)["stock"] == 30
    receive(shop, cement, 1, 1, unit_size=7, expect=400)


def test_return_in_parts(shop, sugar, ali):
    """Checks partial returns, debt reduction, and stock adjustments for a sale."""
    sale = sell(shop, sugar, 3, 1001, allow_loss=True, paid_cash=0, customer_id=ali)
    sale_line = sale["lines"][0]["id"]

    def give_back(qty, expect=None, **more):
        """Creates a return for a specific quantity of a sale line."""
        return shop.post("/returns", expect, sale_id=sale["id"],
                         lines=[{"sale_line_id": sale_line, "qty": qty}], **more)

    assert give_back(1.5)["off_debt"] == 1502
    assert give_back(2, expect=409)["error"] == "more_than_sold"
    shop.put(f"/sales/{sale['id']}", expect=409, branch_id=shop.branch,
             lines=[line(sugar, 1)], paid_cash=14000)
    shop.post("/payments", branch_id=shop.branch, customer_id=ali, amount=1501)
    assert give_back(1.5, expect=409)["error"] == "more_than_debt"
    last = give_back(1.5, cash_back=1501)
    assert (last["total"], last["off_debt"]) == (1501, 0)
    assert item_of(shop, sugar)["stock"] == 10
    shop.delete(f"/returns/{last['id']}")
    assert item_of(shop, sugar)["stock"] == 8.5
    kinds = [row["kind"] for row in shop.get(f"/customers/{ali}/statement")["rows"]]
    assert kinds == ["sale", "return", "payment"]


def test_damaged_goods_do_not_go_to_stock(shop, sugar):
    """Ensures returned damaged items do not increase stock and have zero cost."""
    sale = sell(shop, sugar, 2)
    back = shop.post("/returns", sale_id=sale["id"], cash_back=28000, lines=[
        {"sale_line_id": sale["lines"][0]["id"], "qty": 2, "to_stock": False}])
    assert back["lines"][0]["cost_total"] == 0
    assert item_of(shop, sugar)["stock"] == 8


def test_edit_sale(shop, sugar, ali):
    """Tests that a seller cannot edit a sale unless allowed, and edits keep original cost."""
    sale = sell(shop, sugar, 2, paid_cash=0, customer_id=ali)
    shop.put(f"/items/{sugar}/cost", cost=13000)
    body = {"branch_id": shop.branch, "customer_id": ali, "lines": [line(sugar, 3)]}
    seller = add_seller(shop)
    seller.put(f"/sales/{sale['id']}", expect=403, **body)
    shop.patch("/settings", sellers_can_edit_sales=True)
    seller.put(f"/sales/{sale['id']}", **body)
    edited = shop.get(f"/sales/{sale['id']}")
    assert (edited["credit"], edited["number"], len(edited["lines"])) == (42000, 1, 1)
    # The edited sale keeps its old cost.
    assert edited["lines"][0]["cost_total"] == 30000
    assert item_of(shop, sugar)["stock"] == 7
    assert shop.get(f"/customers/{ali}")["debt"] == 42000
    history = shop.get(f"/sales/{sale['id']}/history")
    assert (history[0]["before"]["total"], history[0]["created_by"]) == (28000, seller.user["id"])


def test_sizes(shop):
    """Verifies size selection is required, price updates affect child items, and deletion marks them deleted."""
    shoe = shop.post("/items", branch_id=shop.branch, name="Tufli")["id"]
    size = shop.post("/items", branch_id=shop.branch, name="Tufli 42", parent_id=shoe,
                     price=90000, opening_stock=3, opening_cost=70000)["id"]
    assert sell(shop, shoe, 1, expect=400)["error"] == "choose_size"
    sell(shop, size, 1, 90000)
    shop.put(f"/items/{size}", branch_id=shop.branch, name="Tufli 42 qora", parent_id=shoe,
             price=95000)
    item = item_of(shop, size)
    assert (item["stock"], item["cost"], item["price"]) == (2, 70000, 95000)
    shop.delete(f"/items/{shoe}")
    assert item_of(shop, size)["is_deleted"] is True


def test_new_item_with_old_name_is_new(shop):
    """Ensures a new item with a previously used name gets a new id and is not marked deleted."""
    old = shop.post("/items", branch_id=shop.branch, name="Qaychi", price=1)["id"]
    shop.delete(f"/items/{old}")
    new = shop.post("/items", branch_id=shop.branch, name="Qaychi", price=2)["id"]
    assert new != old
    assert (item_of(shop, old)["is_deleted"], item_of(shop, new)["is_deleted"]) == (True, False)


def test_low_stock_and_correction(shop, sugar):
    """Checks low-stock detection after a correction and that sellers cannot make corrections."""
    shop.put(f"/items/{sugar}", branch_id=shop.branch, name="Shakar", price=14000, min_stock=8)
    assert shop.get("/items/low") == []
    shop.post("/stock-corrections", item_id=sugar, change=-4, note="Sanoq")
    low = shop.get("/items/low")
    assert (low[0]["stock"], low[0]["order_qty"]) == (6, 10)
    add_seller(shop).post("/stock-corrections", expect=403, item_id=sugar, change=5)


def test_two_offline_phones_sell_the_same_item(shop, sugar):
    """Two phones without internet sell the same goods, so the stock may go below zero."""
    seller = add_seller(shop)
    for phone in (shop, seller):
        sale = {"id": str(uuid.uuid4()), "branch_id": shop.branch, "paid_cash": 84000,
                "lines": [line(sugar, 6)]}
        action = {"op": str(uuid.uuid4()), "action": "sale.add", "data": sale}
        for _ in range(2):
            phone.post("/sync/push", actions=[action])
    assert item_of(shop, sugar)["stock"] == -2


def test_items_of_another_shop(client, shop, sugar):
    """Confirms that items from one shop cannot be accessed or modified by another shop."""
    other = open_shop(client, "934445566")
    sell(other, sugar, 1, expect=404)
    receive(other, sugar, 1, 1, expect=404)
    other.delete(f"/items/{sugar}", expect=404)


def test_stock_equals_its_moves(shop, sugar):
    """Validates that the item stock equals the sum of all stock move quantities."""
    from sqlalchemy import text

    from app.core.db import engine
    sale = sell(shop, sugar, 4)
    receive(shop, sugar, 3, 9000)
    shop.put(f"/sales/{sale['id']}", branch_id=shop.branch, lines=[line(sugar, 1)],
             paid_cash=14000)
    with engine.connect() as conn:
        total = conn.scalar(text("SELECT sum(qty) FROM stock_moves WHERE NOT is_deleted"))
    assert float(total) == item_of(shop, sugar)["stock"] == 12


def test_partial_return_cost_adds_up_exactly(shop):
    """Ensures that costs of partial returns sum to the original sale line cost."""
    bread = shop.post("/items", branch_id=shop.branch, name="Non", price=1000,
                      opening_stock=10, opening_cost=333.3333)["id"]
    sale = sell(shop, bread, 3, 1000)
    sold_cost = sale["lines"][0]["cost_total"]
    costs = [shop.post("/returns", sale_id=sale["id"], cash_back=1000,
                       lines=[{"sale_line_id": sale["lines"][0]["id"], "qty": 1}]
                       )["lines"][0]["cost_total"] for _ in range(3)]
    assert sold_cost == 1000 and sum(costs) == sold_cost


def test_delivery_price_changed_to_zero_reverts_cost(shop):
    """Checks that setting a delivery line price to zero resets the item cost to its original."""
    tea = shop.post("/items", branch_id=shop.branch, name="Choy", price=1500,
                    opening_stock=5, opening_cost=500)["id"]
    got = receive(shop, tea, 5, 1000)["stock_in"]
    assert item_of(shop, tea)["cost"] == 750
    shop.put(f"/stock-ins/{got['id']}/prices",
             prices=[{"line_id": got["lines"][0]["id"], "price": 0}])
    assert item_of(shop, tea)["cost"] == 500
