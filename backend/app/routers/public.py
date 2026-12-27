"""The only addresses that work without a login, besides signing in."""
from datetime import datetime

from fastapi import APIRouter

from app.routers.deps import Db, Ip
from app.schemas.common import Output
from app.schemas.customer import MonthOut
from app.services.share import public_page

router = APIRouter(prefix="/public", tags=["public"])


class PublicRow(Output):
    happened_at: datetime
    kind: str
    details: str
    amount: int
    balance: int


class PublicPlan(Output):
    title: str
    left: int
    rows: list[MonthOut]


class PublicPage(Output):
    shop_name: str
    customer_name: str
    debt: int
    overpaid: int
    rows: list[PublicRow]
    plans: list[PublicPlan]


@router.get("/debt/{code}", response_model=PublicPage)
def customer_page(code: str, db: Db, ip: Ip):
    """A customer's own debt, opened with their QR code."""
    return public_page(db, code[:40], ip)
