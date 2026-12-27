"""Addresses for reports (owner only)."""
import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.core.clock import today
from app.routers.deps import Ctx
from app.schemas.money import ReportOut, SellerOut
from app.services.excel import month_excel
from app.services.notebook import notebook_excel
from app.services.reports import make_report, seller_report

router = APIRouter(prefix="/reports", tags=["reports"])
EXCEL_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("", response_model=ReportOut)
def report(ctx: Ctx, first: date, last: date, branch_id: uuid.UUID | None = None):
    """Sales, profit, expenses and expected cash of a period. One day: first = last."""
    return make_report(ctx, first, last, branch_id)


@router.get("/sellers", response_model=list[SellerOut])
def sellers(ctx: Ctx, first: date, last: date, branch_id: uuid.UUID | None = None):
    """What each person did in a period."""
    return seller_report(ctx, first, last, branch_id)


@router.get("/notebook", response_class=Response)
def notebook(ctx: Ctx):
    """The whole notebook as one Excel file, to keep a copy outside the app."""
    return Response(notebook_excel(ctx), media_type=EXCEL_TYPE, headers={
        "Content-Disposition": f'attachment; filename="dokonim-daftar-{today()}.xlsx"'})


@router.get("/excel", response_class=Response)
def excel(ctx: Ctx, year: Annotated[int, Query(ge=2020, le=2100)],
          month: Annotated[int, Query(ge=1, le=12)], branch_id: uuid.UUID | None = None):
    """Monthly report as an Excel file."""
    return Response(month_excel(ctx, year, month, branch_id), media_type=EXCEL_TYPE, headers={
        "Content-Disposition": f'attachment; filename="dokonim-{year}-{month:02}.xlsx"'})
