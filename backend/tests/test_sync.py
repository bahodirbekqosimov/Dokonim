"""Offline records: repeated sends, conflicts, refused records and downloads."""
import uuid
from datetime import datetime, timedelta

from app.core.clock import now
from tests.helpers import add_seller, open_shop


def new_id() -> str:
    """Generates a new random UUID string."""
    return str(uuid.uuid4())


def ago(minutes: int) -> str:
    """Returns an ISO timestamp minutes ago from now."""
    return (now() - timedelta(minutes=minutes)).isoformat()


def action(kind: str, **data) -> dict:
    """Creates an action dict with a unique id, type and data."""
    return {"op": new_id(), "action": kind, "data": data}


def push(phone, *actions):
    """Send actions and return their statuses (or error codes)."""
    results = phone.post("/sync/push", actions=list(actions))["results"]
    return [result["error"] or result["status"] for result in results]


def sale(phone, customer, amount, **more):
    """Creates a sale action with a new id, branch, customer and line item."""
    return action("sale.add", id=new_id(), branch_id=phone.branch, customer_id=customer,
                  lines=[{"name": "Mol", "price": amount}], **more)


def test_offline_day_is_sent_once(shop):
    """Ensures a day's actions are sent once and duplicates are flagged."""
    ali = new_id()
    day = [action("customer.save", id=ali, name="Ali", happened_at=ago(60)),
           sale(shop, ali, 9000, happened_at=ago(50)),
           action("payment.add", id=new_id(), branch_id=shop.branch, customer_id=ali,
                  amount=4000, happened_at=ago(40))]
    assert push(shop, *day) == ["ok", "ok", "ok"]
    # The answer was lost, so the phone sends everything again.
    assert push(shop, *day)[1:] == ["duplicate", "duplicate"]
    assert shop.get(f"/customers/{ali}")["debt"] == 5000


def test_last_edit_wins_and_older_is_kept(shop):
    """Checks newer edit overwrites older, older is marked stale."""
    seller = add_seller(shop)
    ali = new_id()
    push(shop, action("customer.save", id=ali, name="Ali", happened_at=ago(60)))
    assert push(shop, action("customer.save", id=ali, name="Newer", happened_at=ago(10))) == ["ok"]
    old = action("customer.save", id=ali, name="Older", happened_at=ago(30))
    answer = seller.post("/sync/push", actions=[old])["results"][0]
    assert answer["status"] == "stale"
    assert shop.get(f"/customers/{ali}")["name"] == "Newer"
    push(seller, old)
    rejects = shop.get("/sync/rejects")
    assert len(rejects) == 1 and "Older" in rejects[0]["data"]
    shop.post(f"/sync/rejects/{rejects[0]['id']}/resolve")
    assert shop.get("/sync/rejects") == []


def test_deleted_record_does_not_come_back(shop):
    """An old edit never brings a deleted customer back. A real sale to them does."""
    ali = new_id()
    push(shop, action("customer.save", id=ali, name="Ali", happened_at=ago(60)))
    shop.delete(f"/customers/{ali}")
    edit = action("customer.save", id=ali, name="Ali 2")
    assert push(shop, edit) == ["record_deleted"]
    assert shop.get("/customers") == []
    # A real sale to that customer already happened, so it is saved and visible.
    assert push(shop, sale(shop, ali, 3000)) == ["ok"]
    assert shop.get("/customers")[0]["debt"] == 3000
    # A customer with records is never deleted, so they stay in the list also without a debt.
    assert push(shop, action("payment.add", id=new_id(), branch_id=shop.branch, customer_id=ali,
                             amount=3000)) == ["ok"]
    assert [(row["name"], row["debt"]) for row in shop.get("/customers")] == [("Ali", 0)]
    row = shop.get("/sync/pull")["rows"]["customers"][0]
    assert (row["is_deleted"], row["deleted_at"], row["deleted_by"]) == (False, None, None)


def test_phone_cannot_delete_a_customer_with_records(shop):
    """A phone without internet deletes customers, but others have already written about them."""
    ali, vali = new_id(), new_id()
    push(shop, action("customer.save", id=ali, name="Ali"),
         action("customer.save", id=vali, name="Vali"), sale(shop, ali, 3000),
         action("payment.add", id=new_id(), branch_id=shop.branch, customer_id=vali, amount=500))
    assert push(shop, action("customer.delete", id=ali),
                action("customer.delete", id=vali)) == ["customer_has_records"] * 2
    assert [row["name"] for row in shop.get("/customers")] == ["Ali", "Vali"]
    # The owner sees both refused records.
    assert len(shop.get("/sync/rejects")) == 2


def test_records_of_a_deleted_group_or_branch_are_kept(shop):
    """The owner deletes a group and a branch while another phone has no internet."""
    group = shop.post("/customer-groups", name="Ustalar")["id"]
    branch = shop.post("/branches", name="Second")["id"]
    shop.delete(f"/customer-groups/{group}")
    shop.delete(f"/branches/{branch}")
    ali, tea = new_id(), new_id()
    assert push(shop, action("customer.save", id=ali, name="Ali", group_id=group),
                action("item.save", id=tea, branch_id=branch, name="Choy", price=100),
                action("sale.add", id=new_id(), branch_id=branch, customer_id=ali,
                       lines=[{"item_id": tea, "name": "Choy", "price": 100}])) == ["ok"] * 3
    card = shop.get(f"/customers/{ali}")
    assert (card["group_id"], card["debt"]) == (None, 100)


def test_one_bad_record_does_not_stop_others(shop):
    """Confirms bad actions return errors while good ones succeed."""
    ali = new_id()
    bad = [action("sale.add", id=new_id(), nonsense=True), action("nothing.here", id=new_id()),
           action("customer.save", name="No id"),
           # Fails only inside the database, after it already took a receipt number.
           action("sale.add", id=new_id(), branch_id=shop.branch, paid_cash=1,
                  lines=[{"name": "zero\0byte", "price": 1}])]
    good = action("customer.save", id=ali, name="Ali")
    assert push(shop, *bad, good) == ["bad_input", "unknown_action", "id_needed", "server", "ok"]
    first = shop.post("/sales", branch_id=shop.branch, paid_cash=1,
                      lines=[{"name": "Non", "price": 1}])
    assert first["number"] == 1
    assert len(shop.get("/sync/rejects")) == 4


def test_offline_rules_mark_but_do_not_refuse(shop):
    """Checks over-limit flags are set but actions are accepted."""
    ali = new_id()
    push(shop, action("customer.save", id=ali, name="Ali", debt_limit=1000), sale(shop, ali, 5000))
    pay = {"branch_id": shop.branch, "customer_id": ali, "amount": 5000}
    seller = add_seller(shop)
    assert push(shop, action("payment.add", id=new_id(), **pay)) == ["ok"]
    assert push(seller, action("payment.add", id=new_id(), **pay)) == ["ok"]
    rows = shop.get("/sync/pull")["rows"]
    assert rows["sales"][0]["over_limit"] is True
    assert [payment["over_debt"] for payment in rows["payments"]] == [False, True]
    assert shop.get(f"/customers/{ali}")["overpaid"] == 5000


def test_offline_reminder_keeps_its_own_time(shop):
    """A reminder sent yesterday must not hide the customer from today's list."""
    ali = shop.post("/customers", name="Ali")["id"]
    yesterday, earlier = ago(24 * 60), ago(48 * 60)
    for sent in (yesterday, earlier):
        assert push(shop, action("customer.reminded", id=ali, happened_at=sent)) == ["ok"]
    saved = shop.get(f"/customers/{ali}")["reminded_at"]
    assert datetime.fromisoformat(saved) == datetime.fromisoformat(yesterday)


def test_payment_for_a_cancelled_plan_is_not_lost(shop):
    """A phone without internet takes money for a plan that the owner has just cancelled."""
    ali = shop.post("/customers", name="Ali")["id"]
    sold = {"branch_id": shop.branch, "customer_id": ali,
            "lines": [{"name": "Televizor", "price": 900000}]}
    plan = shop.post("/plans", sale=sold, months=3, first_due="2027-01-15")
    shop.delete(f"/sales/{plan['sale_id']}")
    assert push(shop, action("payment.add", id=new_id(), branch_id=shop.branch, customer_id=ali,
                             plan_id=plan["id"], amount=300000)) == ["ok"]
    assert shop.get(f"/customers/{ali}")["overpaid"] == 300000
    assert shop.get(f"/customers/{ali}/statement")["overpaid"] == 300000


def test_pull_gives_only_changes(shop):
    """Validates pull returns only changes after initial full reset."""
    first = shop.get("/sync/pull")
    assert first["reset"] is True and set(first["rows"]) == {"settings", "users", "branches"}
    ali = shop.post("/customers", name="Ali")["id"]
    state = {"since": first["rev"], "key": first["key"]}
    second = shop.get("/sync/pull", **state)
    assert (second["reset"], list(second["rows"])) == (False, ["customers"])
    shop.delete(f"/customers/{ali}")
    third = shop.get("/sync/pull", since=second["rev"], key=second["key"])
    assert third["rows"]["customers"][0]["is_deleted"] is True
    assert shop.get("/sync/pull", since=third["rev"], key=third["key"])["rows"] == {}


def test_pull_in_pages(shop, monkeypatch):
    """Ensures pull pagination returns all records across pages."""
    from app.services import sync
    monkeypatch.setattr(sync, "PAGE", 2)
    names = [f"Customer {number}" for number in range(5)]
    push(shop, *[action("customer.save", id=new_id(), name=name) for name in names])
    got, state, more = [], {}, True
    while more:
        page = shop.get("/sync/pull", **state)
        got += [customer["name"] for customer in page["rows"].get("customers", [])]
        state, more = {"since": page["rev"], "key": page["key"]}, page["more"]
    assert got == names


def test_changed_rights_reset_the_phone(shop):
    """Tests that changing user rights forces a phone reset."""
    seller = add_seller(shop)
    first = seller.get("/sync/pull")
    assert "phone" not in first["rows"]["users"][0]
    shop.patch(f"/staff/{seller.user['id']}", can_see_cost=True)
    assert seller.get("/sync/pull", since=first["rev"], key=first["key"])["reset"] is True


def test_phones_learn_who_cancelled_a_record(shop):
    """The owner sees which person cancelled a payment, also one of the time before this field."""
    seller = add_seller(shop)
    ali = shop.post("/customers", name="Ali")["id"]
    push(shop, sale(shop, ali, 9000))
    paid = seller.post("/payments", branch_id=shop.branch, customer_id=ali, amount=4000)
    first = shop.get("/sync/pull")
    assert first["rows"]["payments"][0]["deleted_by"] is None
    seller.delete(f"/payments/{paid['id']}")
    changed = shop.get("/sync/pull", since=first["rev"], key=first["key"])["rows"]
    row = changed["payments"][0]
    assert (row["is_deleted"], row["deleted_by"]) == (True, seller.user["id"])
    assert row["deleted_at"] is not None
    # A phone that downloaded its rows before the field existed gets all of them again.
    old_key = first["key"].rsplit(":", 1)[0]
    assert shop.get("/sync/pull", since=first["rev"], key=old_key)["reset"] is True


def test_ids_of_another_shop(client, shop):
    """Ensures actions with another shop's IDs are rejected."""
    other = open_shop(client, "934445566")
    ali = shop.post("/customers", name="Ali")["id"]
    assert push(other, action("customer.save", id=ali, name="Stolen")) == ["id_taken"]
    assert push(other, sale(other, ali, 100)) == ["customer_not_found"]
    assert shop.get(f"/customers/{ali}")["name"] == "Ali"


def test_two_phones_at_the_same_time(shop):
    """Parallel sales must not lose revision numbers or repeat receipt numbers."""
    from concurrent.futures import ThreadPoolExecutor
    ali = shop.post("/customers", name="Ali")["id"]
    records = [sale(shop, ali, 100) for _ in range(12)]
    with ThreadPoolExecutor(6) as pool:
        assert list(pool.map(lambda record: push(shop, record), records)) == [["ok"]] * 12
    sales = shop.get("/sync/pull")["rows"]["sales"]
    assert sorted(sale["number"] for sale in sales) == list(range(1, 13))
    assert len({sale["rev"] for sale in sales}) == 12
