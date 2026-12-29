"""The administrator's panel: shops, payments, invite codes, helpers and the log."""
import json
import uuid
from datetime import timedelta
from pathlib import Path

import pytest

from app.cli import create_admin
from app.core.clock import today
from app.rules.plan import add_months
from tests.helpers import Phone, add_seller, log_in, log_in_admin, new_invite, pay


def open_by_admin(admin: Phone, phone: str = "934445566", trial_days: int | None = 14) -> dict:
    """Open a shop from the panel: {id, pin}."""
    return admin.post("/admin/shops", name="Baraka", owner_name="Anvar", phone=phone,
                      trade_types=["oziq"], trial_days=trial_days)


def card(admin: Phone, shop_id: str) -> dict:
    """The page of one shop."""
    return admin.get(f"/admin/shops/{shop_id}")


def test_open_shop(client, admin):
    """The owner can log in at once with the PIN that the panel shows one time."""
    opened = open_by_admin(admin)
    owner = log_in(client, "934445566", opened["pin"])
    me = owner.get("/me")
    assert (me["subscription"]["state"], me["subscription"]["days"]) == ("active", 14)
    assert me["branches"][0]["trade_types"] == ["oziq"]
    owner.post("/customers", name="Ali")

    row = admin.get("/admin/shops")[0]
    assert (row["name"], row["owner_name"], row["has_paid"]) == ("Baraka", "Anvar", False)
    assert row["last_change_at"] is not None and row["is_blocked"] is False
    # Later nobody can read the PIN again, only when a new one was asked for.
    assert "pin" not in card(admin, opened["id"])
    # The same phone number cannot have two shops.
    admin.post("/admin/shops", 409, name="Ikkinchi", owner_name="Vali", phone="934445566",
               trial_days=None)


def test_shop_without_an_end(admin):
    """A free shop has no end. The administrator must choose this, it is not a silent default."""
    shop_id = open_by_admin(admin, trial_days=None)["id"]
    assert card(admin, shop_id)["subscription"]["state"] == "free"
    admin.post("/admin/shops", 422, name="Baraka", owner_name="Anvar", phone="901234567")


def test_payments_and_cancelling(admin):
    """Cancelling any payment counts the end of the subscription again."""
    shop_id = open_by_admin(admin, trial_days=None)["id"]
    first = str(uuid.uuid4())
    end = pay(admin, shop_id, months=3, amount=150000, payment_id=first)
    assert end == str(add_months(today(), 3))
    # The same payment sent twice is written once. Its id cannot be used for another sum.
    assert pay(admin, shop_id, months=3, amount=150000, payment_id=first) == end
    admin.post(f"/admin/shops/{shop_id}/payments", 409, id=first, months=6, amount=300000,
               method="cash")
    pay(admin, shop_id, months=1, amount=50000, method="card")
    assert sum(row["amount"] for row in admin.get("/admin/income")) == 200000

    after = admin.delete(f"/admin/payments/{first}")["paid_until"]
    assert after == str(add_months(today(), 1))
    assert admin.delete(f"/admin/payments/{first}")["paid_until"] == after
    shop = card(admin, shop_id)
    assert [one["cancelled_by"] for one in shop["payments"]] == [None, "boss"]
    assert admin.get("/admin/income")[-1]["amount"] == 50000

    last = shop["payments"][0]["id"]
    assert admin.delete(f"/admin/payments/{last}")["paid_until"] is None
    assert card(admin, shop_id)["has_paid"] is False
    assert len(admin.get("/admin/payments")) == 2
    assert admin.get("/admin/payments", month="2020-01") == []
    admin.get("/admin/payments", 422, month="2026-13")
    admin.delete(f"/admin/payments/{uuid.uuid4()}", 404)


def test_early_payment_keeps_free_days(admin):
    """Remaining days are not lost, and a cancelled payment gives exactly them back."""
    shop_id = open_by_admin(admin, trial_days=14)["id"]
    trial_end = today() + timedelta(days=14)
    payment = str(uuid.uuid4())
    assert pay(admin, shop_id, months=1, payment_id=payment) == str(add_months(trial_end, 1))
    assert admin.delete(f"/admin/payments/{payment}")["paid_until"] == str(trial_end)


def test_end_changed_by_hand_stays(admin):
    """After a correction by hand, cancelling an old payment does not move the end."""
    shop_id = open_by_admin(admin)["id"]
    payment = str(uuid.uuid4())
    pay(admin, shop_id, payment_id=payment)
    admin.patch(f"/admin/shops/{shop_id}", paid_until="2030-01-31")
    assert admin.delete(f"/admin/payments/{payment}")["paid_until"] == "2030-01-31"


def test_payment_needs_a_sum(admin):
    """Money without a sum is refused. Free months are written as a gift."""
    shop_id = open_by_admin(admin)["id"]
    path = f"/admin/shops/{shop_id}/payments"
    admin.post(path, 422, id=str(uuid.uuid4()), months=1, amount=0, method="cash")
    admin.post(path, 422, id=str(uuid.uuid4()), months=1, amount=5000, method="gift")
    pay(admin, shop_id, amount=0, method="gift")
    assert card(admin, shop_id)["has_paid"] is False


def test_blocked_shop(client, shop, admin):
    """A blocked shop says why, does not count wrong PINs, and works again later."""
    shop_id = shop.tokens["account"]["id"]
    admin.post(f"/admin/shops/{shop_id}/block", is_blocked=True)
    assert shop.get("/me", 403)["error"] == "shop_disabled"
    right, wrong = ({"phone": "901112233", "pin": pin} for pin in ("4321", "1111"))
    for _ in range(6):
        answer = client.post("/api/auth/login", json=right)
        assert (answer.status_code, answer.json()["error"]) == (403, "shop_disabled")
    assert client.post("/api/auth/login", json=wrong).status_code == 401
    assert admin.get("/admin/shops")[0]["is_blocked"] is True

    admin.post(f"/admin/shops/{shop_id}/block", is_blocked=False)
    shop.get("/me")


def test_help_for_the_owner(client, shop, admin):
    """A new PIN logs out the owner; "log out phones" logs out everybody."""
    shop_id = shop.tokens["account"]["id"]
    seller = add_seller(shop)
    pin = admin.post(f"/admin/shops/{shop_id}/owner-pin")["pin"]
    shop.get("/me", 401)
    seller.get("/me")
    owner = log_in(client, "901112233", pin)
    assert (card(admin, shop_id)["phones"], card(admin, shop_id)["sellers"]) == (2, 1)
    admin.post(f"/admin/shops/{shop_id}/logout")
    owner.get("/me", 401)
    seller.get("/me", 401)
    assert card(admin, shop_id)["phones"] == 0


def test_forgotten_pin(client, shop, admin):
    """An owner asks for a new PIN on the login page and the administrator sees it."""
    seller = add_seller(shop)
    shop_id = shop.tokens["account"]["id"]

    def ask(phone: str) -> str | None:
        """Send a request and return its time in the panel. The answer is always the same."""
        assert client.post("/api/auth/forgot-pin", json={"phone": phone}).status_code == 204
        return admin.get("/admin/shops")[0]["pin_asked_at"]

    assert ask("991234567") is None  # nobody has this number
    assert ask("957778899") is None  # a seller gets a new PIN from the owner
    assert ask("+998 90 111-22-33") is not None
    assert ask("901112233") is not None

    pin = admin.post(f"/admin/shops/{shop_id}/owner-pin")["pin"]
    assert card(admin, shop_id)["pin_asked_at"] is None
    ask("901112233")
    log_in(client, "957778899", "2222")
    assert card(admin, shop_id)["pin_asked_at"] is not None  # a login of the seller changes nothing
    log_in(client, "901112233", pin)
    assert card(admin, shop_id)["pin_asked_at"] is None  # the owner has remembered it

    ask("901112233")
    admin.delete(f"/admin/shops/{shop_id}/pin-request")
    assert card(admin, shop_id)["pin_asked_at"] is None
    assert admin.get("/admin/log")[0]["action"] == "shop.pin_refused"
    seller.get("/me")


def test_correct_a_shop(client, shop, admin):
    """A wrong phone number typed by the administrator can be corrected."""
    shop_id = shop.tokens["account"]["id"]
    open_by_admin(admin, phone="934445566")
    admin.patch(f"/admin/shops/{shop_id}", 409, owner_phone="934445566")
    admin.patch(f"/admin/shops/{shop_id}", owner_phone="977778899", name="Yangi nom")
    log_in(client, "977778899", "4321")
    row = card(admin, shop_id)
    assert (row["name"], row["owner_name"], row["owner_phone"]) == ("Yangi nom", "Owner",
                                                                  "998977778899")
    admin.patch(f"/admin/shops/{shop_id}", paid_until=str(today()))
    assert card(admin, shop_id)["subscription"]["state"] == "ending"
    admin.patch(f"/admin/shops/{shop_id}", paid_until=None)
    assert card(admin, shop_id)["subscription"]["state"] == "free"
    admin.get(f"/admin/shops/{uuid.uuid4()}", 404)


def test_invite_codes(client, admin):
    """A code gives its free days, shows its shop, and stops working when it is deleted."""
    def sign_up(code: str, phone: str) -> int:
        """Open a shop with a code and return the status of the answer."""
        return client.post("/api/auth/signup", json={
            "invite": code, "shop_name": "Oydin", "owner_name": "Rustam", "phone": phone,
            "pin": "4321"}).status_code

    code = admin.post("/admin/invites", note="Rustam aka", trial_days=30)["code"]
    unused = admin.post("/admin/invites", note="Lola opa")["code"]
    assert sign_up(code, "901234567") == 201
    rows = {row["code"]: row for row in admin.get("/admin/invites")}
    assert (rows[code]["shop_name"], rows[unused]["shop_name"]) == ("Oydin", None)
    assert admin.get("/admin/shops")[0]["subscription"]["days"] == 30

    admin.delete(f"/admin/invites/{code}", 409)
    admin.delete(f"/admin/invites/{unused}")
    assert [row["code"] for row in admin.get("/admin/invites")] == [code]
    assert sign_up(unused, "907654321") == 403
    assert sign_up(new_invite(), "907654321") == 201


def test_helpers_of_the_main_administrator(client, admin):
    """A helper works with shops but cannot touch administrators. A closed one is out at once."""
    password = admin.post("/admin/admins", login="Lola", name="Lola Saidova")["password"]
    admin.post("/admin/admins", 409, login="lola", name="Boshqa")
    helper = log_in_admin(client, "LOLA", password)
    assert (helper.tokens["admin"]["login"], helper.tokens["admin"]["is_main"]) == ("lola", False)
    helper.get("/admin/shops")
    for path in ("/admin/admins", "/admin/log"):
        assert helper.get(path, 403)["error"] == "main_admin_only"
    helper.post("/admin/admins", 403, login="other", name="Other")

    people = {row["login"]: row["id"] for row in admin.get("/admin/admins")}
    admin.post(f"/admin/admins/{people['lola']}/access", is_active=False)
    helper.get("/admin/shops", 401)
    admin.post(f"/admin/admins/{people['boss']}/access", 409, is_active=False)
    admin.post(f"/admin/admins/{people['lola']}/access", is_active=True)
    helper.get("/admin/shops")
    fresh = admin.post(f"/admin/admins/{people['lola']}/password")["password"]
    helper.get("/admin/shops", 401)
    log_in_admin(client, "lola", fresh)


def test_own_password(client, admin):
    """After a new password the old token stops and the returned one works."""
    path = "/admin/me/password"
    admin.post(path, 403, old_password="wrong-password", new_password="another-password")
    admin.post(path, 422, old_password="long-test-password", new_password="short")
    answer = admin.post(path, old_password="long-test-password", new_password="another-password")
    admin.get("/admin/me", 401)
    assert Phone(client, {**answer, "user": None}).get("/admin/me")["login"] == "boss"
    log_in_admin(client, "boss", "another-password")


def test_password_length(client, admin):
    """The server's own command and the panel want the length from contract/rights.json."""
    contract = Path(__file__).resolve().parents[2] / "contract" / "rights.json"
    limit = json.loads(contract.read_text())["admin_password_length"]
    with pytest.raises(SystemExit, match=str(limit)):
        create_admin("second", "a" * (limit - 1))
    create_admin("second", "a" * limit)
    second = log_in_admin(client, "second", "a" * limit)
    path = "/admin/me/password"
    second.post(path, 422, old_password="a" * limit, new_password="b" * (limit - 1))
    second.post(path, old_password="a" * limit, new_password="b" * limit)


def test_log(admin):
    """Every change has a line with the person and the shop, and never a PIN."""
    opened = open_by_admin(admin)
    pay(admin, opened["id"], months=2, amount=90000)
    admin.post(f"/admin/shops/{opened['id']}/owner-pin")
    lines = admin.get("/admin/log")
    assert [line["action"] for line in lines] == ["shop.pin", "payment.add", "shop.open"]
    assert {(line["admin_name"], line["shop_name"]) for line in lines} == {("boss", "Baraka")}
    assert (lines[1]["details"]["months"], lines[1]["details"]["amount"]) == (2, 90000)
    assert not any("pin" in line["details"] for line in lines)


def test_admin_and_shop_tokens_do_not_mix(client, shop, admin):
    """Shop phones cannot open the panel, administrators cannot open a shop, logins are limited."""
    shop.get("/admin/shops", expect=401)
    admin.get("/me", expect=401)
    body = {"login": "boss", "password": "wrong-password"}
    codes = [client.post("/api/admin/login", json=body).status_code for _ in range(6)]
    assert codes == [401, 401, 401, 401, 429, 429]
    # A new password from the server's own command also opens the lock.
    create_admin("boss", "one-more-password")
    log_in_admin(client, "boss", "one-more-password")
