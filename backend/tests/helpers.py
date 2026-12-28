"""Small helpers that keep the tests short."""
import uuid


class Phone:
    """A logged-in phone. Sends requests with its own token."""

    def __init__(self, client, tokens: dict):
        """Remember the tokens and the person who logged in."""
        self.client = client
        self.tokens = tokens
        self.user = tokens["user"]

    def call(self, method: str, path: str, expect: int | None = None, **kwargs):
        """Send a request, check the status and return the JSON answer."""
        headers = {"Authorization": "Bearer " + self.tokens["access_token"]}
        answer = self.client.request(method, "/api" + path, headers=headers, **kwargs)
        expected = [expect] if expect else [200, 201, 204]
        assert answer.status_code in expected, (
            f"{method} {path}: {answer.status_code} {answer.text[:500]}")
        is_json = "json" in answer.headers.get("content-type", "")
        return answer.json() if is_json and answer.content else answer

    def get(self, path, expect=None, **params):
        """Read data. Extra names become search parameters."""
        return self.call("GET", path, expect, params=params)

    def post(self, path, expect=None, **data):
        """Send new data."""
        return self.call("POST", path, expect, json=data)

    def put(self, path, expect=None, **data):
        """Replace data."""
        return self.call("PUT", path, expect, json=data)

    def patch(self, path, expect=None, **data):
        """Change some fields."""
        return self.call("PATCH", path, expect, json=data)

    def delete(self, path, expect=None):
        """Delete or cancel."""
        return self.call("DELETE", path, expect)

    @property
    def branch(self) -> str:
        """Id of the first branch."""
        return self.get("/me")["branches"][0]["id"]


def new_invite() -> str:
    """Code for one new shop."""
    from app.core.db import SessionLocal
    from app.services.admin.invites import create_invite
    with SessionLocal() as db:
        return create_invite(db, "test").code


def open_shop(client, phone: str, pin: str = "4321") -> Phone:
    """Create an invite, open a shop and return the owner's phone."""
    answer = client.post("/api/auth/signup", json={
        "invite": new_invite(), "shop_name": "Test shop", "owner_name": "Owner",
        "phone": phone, "pin": pin})
    assert answer.status_code == 201, answer.text
    return Phone(client, answer.json())


def log_in(client, phone: str, pin: str) -> Phone:
    """Log in on one more phone."""
    answer = client.post("/api/auth/login", json={"phone": phone, "pin": pin})
    assert answer.status_code == 200, answer.text
    return Phone(client, answer.json())


def add_seller(owner: Phone, phone: str = "957778899", **rights) -> Phone:
    """Add a seller and log in as them."""
    owner.post("/staff", name="Seller", phone=phone, pin="2222", **rights)
    return log_in(owner.client, phone, "2222")


def log_in_admin(client, login: str, password: str) -> Phone:
    """Log in to the administrator's panel."""
    answer = client.post("/api/admin/login", json={"login": login, "password": password})
    assert answer.status_code == 200, answer.text
    return Phone(client, {**answer.json(), "user": None})


def pay(admin: Phone, shop_id: str, months: int = 1, amount: int = 50000, method: str = "cash",
        payment_id: str | None = None) -> str | None:
    """Write a subscription payment and return the new end of the subscription."""
    answer = admin.post(f"/admin/shops/{shop_id}/payments", months=months, amount=amount,
                        method=method, id=payment_id or str(uuid.uuid4()))
    return answer["paid_until"]
