"""Signup, login, PIN lock, roles and soft delete."""
import logging
import re

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from tests.helpers import add_seller, log_in, new_invite, open_shop


def try_login(client, phone, pin):
    """Sends a login request with phone and PIN and returns the response."""
    return client.post("/api/auth/login", json={"phone": phone, "pin": pin})


def test_health(client):
    """The health address checks the database and Redis."""
    assert client.get("/api/health").json() == {"ok": True}


def test_docs_page_needs_no_other_site(client):
    """All files of the page come from this server, so it opens without internet."""
    page = client.get("/docs").text
    files = re.findall(r'(?:src|href)="([^"]+)"', page)
    assert [file for file in files if file.startswith("http")] == []
    for name in ("swagger-ui-bundle.js", "swagger-ui.css"):
        assert f"/api/docs-assets/{name}" in files
        assert client.get(f"/api/docs-assets/{name}").status_code == 200
    assert client.get("/redoc").status_code == 404


def test_signup_needs_unused_invite(client):
    """Ensures signup fails with wrong invite and succeeds only with a fresh code."""
    code = new_invite()
    body = {"invite": "WRONG", "shop_name": "Shop", "owner_name": "Ali", "phone": "901112233",
            "pin": "1111"}
    assert client.post("/api/auth/signup", json=body).json()["error"] == "bad_invite"
    assert client.post("/api/auth/signup", json={**body, "invite": code}).status_code == 201
    again = {**body, "invite": code, "phone": "901112244"}
    assert client.post("/api/auth/signup", json=again).json()["error"] == "bad_invite"


def test_phone_is_unique(client, shop):
    """Checks that registering a phone already in use returns a phone_taken error."""
    answer = client.post("/api/auth/signup", json={
        "invite": new_invite(), "shop_name": "Other", "owner_name": "Vali",
        "phone": "+998 90 111 22 33", "pin": "1111"})
    assert answer.json()["error"] == "phone_taken"


def test_pin_lock(client, shop):
    """Confirms repeated wrong PIN attempts reduce tries left and then lock the account."""
    for left in (4, 3, 2, 1):
        assert try_login(client, "901112233", "0000").json()["tries_left"] == left
    locked = try_login(client, "901112233", "0000")
    assert (locked.status_code, locked.json()["wait_minutes"]) == (429, 15)
    # The right PIN does not work during the lock either.
    assert try_login(client, "901112233", "4321").status_code == 429


def test_second_lock_is_longer(client, shop):
    """Verifies that after a lock the next lock period is doubled."""
    from app.core.cache import cache
    for _ in range(5):
        try_login(client, "901112233", "0000")
    cache.delete("lock:phone:998901112233")
    for _ in range(5):
        answer = try_login(client, "901112233", "0000")
    assert answer.json()["wait_minutes"] == 30


def test_unknown_phone_gives_same_answer(client, shop):
    """Ensures unknown phone and wrong PIN give the same error response as a known phone."""
    unknown = try_login(client, "909999999", "0000")
    wrong = try_login(client, "901112233", "0000")
    assert (unknown.status_code, unknown.json()) == (wrong.status_code, wrong.json())


def test_refresh_and_logout(client, shop):
    """Checks that refreshing a token works, logout invalidates it, and refresh fails afterwards."""
    token = shop.tokens["refresh_token"]
    new = client.post("/api/auth/refresh", json={"refresh_token": token})
    shop.tokens["access_token"] = new.json()["access_token"]
    shop.post("/auth/logout")
    shop.get("/me", expect=401)
    assert client.post("/api/auth/refresh", json={"refresh_token": token}).status_code == 401


def test_wrong_tokens(client, shop):
    """Validates that using an invalid refresh token or no token returns unauthorized."""
    assert client.get("/api/me").status_code == 401
    bad = shop.tokens["refresh_token"][:-3] + "abc"
    assert client.post("/api/auth/refresh", json={"refresh_token": bad}).status_code == 401


def test_seller_rights(client, shop):
    """Confirms a seller cannot access or modify admin-only endpoints."""
    seller = add_seller(shop)
    seller.get("/me")
    seller.get("/staff", expect=403)
    seller.post("/staff", expect=403, name="Other", phone="951111111", pin="1111")
    seller.patch("/settings", expect=403, limit_blocks=True)
    seller.post("/branches", expect=403, name="New branch")


def test_deleted_seller_is_logged_out_at_once(client, shop):
    """Ensures deleting a seller logs them out and frees their phone number."""
    seller = add_seller(shop)
    shop.delete(f"/staff/{seller.user['id']}")
    seller.get("/me", expect=401)
    assert try_login(client, "957778899", "2222").status_code == 401
    # The same number can be used for a new seller, who gets a new id.
    assert add_seller(shop).user["id"] != seller.user["id"]


def test_shops_are_separate(client, shop):
    """Verifies that staff and branches cannot be accessed across different shops."""
    other = open_shop(client, "934445566")
    seller = add_seller(shop)
    other.delete(f"/staff/{seller.user['id']}", expect=404)
    other.put(f"/branches/{shop.branch}", expect=404, name="Stolen")


def test_change_pin_logs_out_other_phones(client, shop):
    """Checks that changing a PIN logs out sessions on other phones but keeps current session."""
    second = log_in(client, "901112233", "4321")
    shop.post("/auth/pin", expect=403, old_pin="0000", new_pin="5555")
    shop.post("/auth/pin", old_pin="4321", new_pin="5555")
    second.get("/me", expect=401)
    shop.get("/me")
    log_in(client, "901112233", "5555")


def test_admin_pin_reset(client, shop):
    """Ensures admin CLI can reset a PIN and the user can log in with the new PIN."""
    from app.cli import reset_pin
    reset_pin("901112233", "7777")
    shop.get("/me", expect=401)
    log_in(client, "901112233", "7777")


def test_branches_and_settings(client, shop):
    """Tests creating, deleting branches and updating shop settings."""
    first = shop.branch
    shop.delete(f"/branches/{first}", expect=400)
    shop.post("/branches", name="Second", trade_types=["oziq", "qurilish"])
    shop.delete(f"/branches/{first}")
    assert [branch["name"] for branch in shop.get("/me")["branches"]] == ["Second"]
    assert shop.patch("/settings", reminder_days=10)["reminder_days"] == 10


def test_database_refuses_real_delete(client, shop):
    """Confirms the database raises an error when attempting to delete all branches."""
    from app.core.db import engine
    with pytest.raises(DBAPIError), engine.begin() as conn:
        conn.execute(text("DELETE FROM branches"))


def test_pin_never_reaches_answers_or_logs(client, shop, caplog):
    """Ensures that an invalid PIN does not appear in logs or stored data."""
    with caplog.at_level(logging.DEBUG):
        answer = client.post("/api/auth/login", json={"phone": "901112233", "pin": "98765"})
        try_login(client, "901112233", "9876")
    assert answer.status_code == 422 and "98765" not in answer.text
    assert "9876" not in caplog.text and "901112233" not in caplog.text
    assert "pin_hash" not in str(shop.get("/staff"))


def test_owner_edits_shop_and_profile(client, shop):
    """The owner renames the shop and changes the phone only with the right PIN."""
    seller = add_seller(shop)
    seller.patch("/shop", expect=403, name="Hack")
    seller.patch("/me", expect=403, name="Hack")
    assert shop.patch("/shop", name="Yangi dokon")["name"] == "Yangi dokon"
    assert shop.get("/me")["account"]["name"] == "Yangi dokon"
    # Same phone does not need a PIN and keeps the session open.
    second = log_in(client, "901112233", "4321")
    renamed = shop.patch("/me", name="Aliyev", phone="+998 90 111 22 33")
    assert renamed["name"] == "Aliyev"
    second.get("/me")
    # Changing the phone needs the right PIN and a free number.
    assert shop.patch("/me", expect=400, phone="902223344")["error"] == "pin_needed"
    assert shop.patch("/me", expect=403, phone="902223344", pin="0000")["error"] == "wrong_pin"
    assert shop.patch("/me", expect=409, phone="957778899", pin="4321")["error"] == "phone_taken"
    assert shop.patch("/me", phone="902223344", pin="4321")["phone"] == "998902223344"
    second.get("/me", expect=401)
    assert try_login(client, "901112233", "4321").status_code == 401
    log_in(client, "902223344", "4321").get("/me")


def test_edit_seller_phone(client, shop):
    """A seller's new phone number works for login and the old session is closed."""
    seller = add_seller(shop)
    seller_id = seller.user["id"]
    # Same phone keeps the seller logged in.
    assert shop.patch(f"/staff/{seller_id}", phone="+998 95 777 88 99")["id"] == seller_id
    seller.get("/me")
    # Owner's phone cannot be taken.
    answer = shop.patch(f"/staff/{seller_id}", expect=409, phone="901112233")
    assert answer["error"] == "phone_taken"
    # New phone keeps the same id and logs out the old session.
    edited = shop.patch(f"/staff/{seller_id}", phone="958889900")
    assert (edited["id"], edited["phone"]) == (seller_id, "998958889900")
    seller.get("/me", expect=401)
    assert try_login(client, "957778899", "2222").status_code == 401
    assert log_in(client, "958889900", "2222").get("/me")["user"]["id"] == seller_id


# The website calls the API from the browser of a visitor, see CORSMiddleware in main.py.
WEBSITE = {"Origin": "https://website.test"}
ALLOWED = "access-control-allow-origin"


def test_only_our_website_may_call(client):
    """The browser gets a permission for our website and none for a foreign one."""
    def ask(origin):
        return client.options("/api/auth/login", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type"})
    ours, foreign = ask(WEBSITE["Origin"]), ask("https://foreign.test")
    assert (ours.status_code, ours.headers[ALLOWED]) == (200, WEBSITE["Origin"])
    assert foreign.status_code == 400 and ALLOWED not in foreign.headers


def test_website_can_read_errors(client, shop, monkeypatch):
    """Without the mark the browser hides an answer, and the website would say "no internet"."""
    def log_in(pin):
        return client.post("/api/auth/login", headers=WEBSITE,
                           json={"phone": "901112233", "pin": pin})
    wrong = log_in("0000")
    assert (wrong.status_code, wrong.headers[ALLOWED]) == (401, WEBSITE["Origin"])

    def break_down(*_):
        raise RuntimeError("a mistake in our code")
    monkeypatch.setattr("app.routers.auth.auth.login", break_down)
    broken = log_in("4321")
    assert (broken.status_code, broken.json()) == (500, {"error": "server"})
    assert broken.headers[ALLOWED] == WEBSITE["Origin"]


def test_wrong_pins_lock_only_their_own_address(app, client, shop):
    """A stranger who types 30 wrong PINs closes the login for themselves, not for other visitors."""
    from fastapi.testclient import TestClient
    stranger = TestClient(app, client=("203.0.113.5", 50000))
    visitor = TestClient(app, client=("198.51.100.7", 50000))
    for number in range(30):
        try_login(stranger, f"90000{number:04d}", "0000")
    assert try_login(stranger, "901112233", "4321").status_code == 429
    assert try_login(visitor, "901112233", "4321").status_code == 200
