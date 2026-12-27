"""Addresses for reports (owner only)."""
import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.routers.deps import Ctx
from app.schemas.money import ReportOut
from app.services.excel import month_excel
from app.services.reports import make_report

router = APIRouter(prefix="/reports", tags=["reports"])
EXCEL_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("", response_model=ReportOut)
def report(ctx: Ctx, first: date, last: date, branch_id: uuid.UUID | None = None):
    """Sales, profit, expenses and expected cash of a period. One day: first = last."""
    return make_report(ctx, first, last, branch_id)


@router.get("/excel", response_class=Response)
def excel(ctx: Ctx, year: Annotated[int, Query(ge=2020, le=2100)],
          month: Annotated[int, Query(ge=1, le=12)], branch_id: uuid.UUID | None = None):
    """Monthly report as an Excel file."""
    return Response(month_excel(ctx, year, month, branch_id), media_type=EXCEL_TYPE, headers={
        "Content-Disposition": f'attachment; filename="dokonim-{year}-{month:02}.xlsx"'})
