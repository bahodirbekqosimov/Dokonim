"""Deleting a shop in the administrator's panel and bringing it back."""
import os
import uuid
from pathlib import Path

from tests.helpers import Phone, add_seller, log_in, log_in_admin, open_shop, pay

# Phone numbers of the shop that every test deletes.
OWNER, SELLER = "901112233", "957778899"


def shop_id(phone: Phone) -> str:
    """Id of the shop that this phone works in."""
    return phone.tokens["account"]["id"]


def in_panel(phone: Phone, more: str = "") -> str:
    """Address of the shop of this phone in the administrator's panel."""
    return f"/admin/shops/{shop_id(phone)}{more}"


def login_status(client, phone: str, pin: str) -> int:
    """Try to log in and return only the status of the answer."""
    return client.post("/api/auth/login", json={"phone": phone, "pin": pin}).status_code


def test_delete_and_return(client, shop, admin):
    """Nobody can open a deleted shop. It comes back with the same people and records."""
    ali = shop.post("/customers", name="Ali")["id"]
    shop.post("/sales", branch_id=shop.branch, customer_id=ali,
              lines=[{"name": "Mol", "price": 5000}])
    public_page = "/api/public/debt/" + shop.post(f"/customers/{ali}/share")["share_code"]
    removed = add_seller(shop, "946667788")
    shop.delete(f"/staff/{removed.user['id']}")
    seller = add_seller(shop)
    client.post("/api/auth/forgot-pin", json={"phone": OWNER})

    admin.delete(in_panel(shop))
    for phone in (shop, seller):
        assert phone.get("/me", 401)["error"] == "login_again"
    assert login_status(client, OWNER, "4321") == 401
    assert client.get(public_page).status_code == 404
    card = admin.get(in_panel(shop))
    assert card["deleted_at"] is not None
    assert (card["owner_name"], card["phones"], card["pin_asked_at"]) == ("Owner", 0, None)
    assert admin.delete(in_panel(shop), 409)["error"] == "shop_deleted"

    admin.post(in_panel(shop, "/return"))
    admin.post(in_panel(shop, "/return"))  # pressed twice: the second one changes nothing
    assert admin.get(in_panel(shop))["deleted_at"] is None
    owner = log_in(client, OWNER, "4321")
    assert owner.get(f"/customers/{ali}")["debt"] == 5000
    assert [person["phone"][-9:] for person in owner.get("/staff")] == [OWNER, SELLER]
    log_in(client, SELLER, "2222")
    assert login_status(client, "946667788", "2222") == 401  # the owner removed this one earlier
    assert client.get(public_page).status_code == 200
    log = [(line["action"], line["admin_name"], line["shop_name"])
           for line in admin.get("/admin/log")]
    assert log == [("shop.return", "boss", "Test shop"), ("shop.delete", "boss", "Test shop")]


def test_stopped_shop_works_after_the_return(client, shop, admin):
    """The panel says that everybody can log in after the return, also if the shop was stopped."""
    admin.post(in_panel(shop, "/block"), is_blocked=True)
    admin.delete(in_panel(shop))
    admin.post(in_panel(shop, "/return"))
    assert admin.get(in_panel(shop))["is_blocked"] is False
    log_in(client, OWNER, "4321")


def test_phone_numbers_are_free(client, shop, admin):
    """Numbers of a deleted shop can be used at once. Nobody ever belongs to two shops."""
    add_seller(shop)
    admin.delete(in_panel(shop))
    other = open_shop(client, OWNER, "5678")
    add_seller(other)
    assert admin.post(in_panel(shop, "/return"), 409)["error"] == "owner_phone_taken"
    assert admin.get(in_panel(shop))["deleted_at"] is not None

    # The new shop gets another number. Its seller stays there and is not taken back.
    admin.patch(in_panel(other), owner_phone="934445566")
    admin.post(in_panel(shop, "/return"))
    owner = log_in(client, OWNER, "4321")
    assert shop_id(owner) == shop_id(shop)
    assert [person["role"] for person in owner.get("/staff")] == ["owner"]
    assert shop_id(log_in(client, SELLER, "2222")) == shop_id(other)


def test_only_people_of_the_last_day_come_back(client, shop, admin):
    """A seller who went to another shop never gets into the old one again by a later return."""
    add_seller(shop)
    admin.delete(in_panel(shop))
    other = open_shop(client, "934445566")
    seller = add_seller(other)
    admin.post(in_panel(shop, "/return"))
    other.delete(f"/staff/{seller.user['id']}")  # the number is free again
    admin.delete(in_panel(shop))
    admin.post(in_panel(shop, "/return"))
    assert login_status(client, SELLER, "2222") == 401


def test_only_the_main_administrator(client, shop, admin):
    """A helper sees a deleted shop but can neither delete one nor bring it back."""
    password = admin.post("/admin/admins", login="lola", name="Lola Saidova")["password"]
    helper = log_in_admin(client, "lola", password)
    assert helper.delete(in_panel(shop), 403)["error"] == "main_admin_only"
    shop.get("/me")
    admin.delete(in_panel(shop))
    assert helper.get(in_panel(shop))["deleted_at"] is not None
    assert helper.post(in_panel(shop, "/return"), 403)["error"] == "main_admin_only"
    admin.delete(f"/admin/shops/{uuid.uuid4()}", 404)
    admin.post(f"/admin/shops/{uuid.uuid4()}/return", 404)


def test_deleted_shop_cannot_be_changed(shop, admin):
    """A deleted shop can only be looked at. The money it has paid stays in the income."""
    payment = str(uuid.uuid4())
    pay(admin, shop_id(shop), amount=50000, payment_id=payment)
    admin.delete(in_panel(shop))
    answers = [
        admin.patch(in_panel(shop), 409, name="New name"),
        admin.post(in_panel(shop, "/block"), 409, is_blocked=False),
        admin.post(in_panel(shop, "/owner-pin"), 409),
        admin.delete(in_panel(shop, "/pin-request"), 409),
        admin.post(in_panel(shop, "/logout"), 409),
        admin.post(in_panel(shop, "/payments"), 409, id=str(uuid.uuid4()), months=1, amount=50000,
                   method="cash"),
        admin.delete(f"/admin/payments/{payment}", 409)]
    assert [answer["error"] for answer in answers] == ["shop_deleted"] * 7
    assert [one["cancelled_at"] for one in admin.get(in_panel(shop))["payments"]] == [None]
    assert admin.get("/admin/income")[-1]["amount"] == 50000


def test_backup_before_deleting(client, shop, admin):
    """The last state is saved with its people. The night backup leaves a deleted shop out."""
    from sqlalchemy import text

    from app.core.db import SessionLocal, engine
    from app.jobs import nightly
    from app.services.backup import restore_shop

    def files(phone: Phone) -> list[Path]:
        """Backup files of the shop of this phone."""
        return sorted((Path(os.environ["BACKUP_DIR"]) / shop_id(phone)).glob("*.enc"))

    other = open_shop(client, "934445566")
    admin.delete(in_panel(shop))
    assert nightly.run() == 0
    assert (len(files(shop)), len(files(other))) == (1, 1)
    assert "before-delete" in files(shop)[0].name

    # Even if the whole database is lost, this file opens the shop again with its owner.
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE accounts CASCADE"))
    with SessionLocal() as db:
        restore_shop(db, files(shop)[0])
    log_in(client, OWNER, "4321")
