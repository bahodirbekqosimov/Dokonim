"""Look of the Excel report: the same colours and formats as in the customer's sample."""
import re

from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.worksheet import Worksheet

MONEY = "#,##0"
DAY = "dd.mm.yyyy"
GREEN = PatternFill("solid", fgColor="E2EFDA")
YELLOW = PatternFill("solid", fgColor="FFF2CC")
BLUE = PatternFill("solid", fgColor="1F4E78")
THIN = Border(*[Side(style="thin")] * 4)
FORBIDDEN = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class Formula(str):
    """Text that Excel must calculate. Any other text is written as plain text."""


def put(sheet: Worksheet, place: str, value, bold: bool = False, style: str | None = None,
        fill: PatternFill | None = None, border: bool = True) -> None:
    """Write one cell."""
    cell = sheet[place]
    if isinstance(value, str) and not isinstance(value, Formula):
        cell.value = FORBIDDEN.sub("", value)
        # A product named "=1+1" must stay text and never run as a formula.
        cell.data_type = "s"
    else:
        cell.value = value
    cell.font = Font(name="Calibri", size=11, bold=bold)
    if style:
        cell.number_format = style
    if fill:
        cell.fill = fill
    if border:
        cell.border = THIN


def start_sheet(sheet: Worksheet, title: str, headers: list[str], widths: list[int]) -> None:
    """Write the title, the blue header row and column widths."""
    put(sheet, "A1", title, border=False)
    sheet["A1"].font = Font(name="Calibri", size=14, bold=True)
    for number, (header, width) in enumerate(zip(headers, widths)):
        column = chr(ord("A") + number)
        put(sheet, f"{column}3", header, fill=BLUE)
        sheet[f"{column}3"].font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        sheet[f"{column}3"].alignment = Alignment(wrap_text=True)
        sheet.column_dimensions[column].width = width


def total_row(sheet: Worksheet, label: str, columns: str, last: int) -> int:
    """Write "Jami" with sums under the table. Returns the row number."""
    # An empty table still sums one empty row, so the formula stays valid.
    row = max(last, 4) + 1
    put(sheet, f"{label}{row}", "Jami", bold=True)
    for column in columns:
        put(sheet, f"{column}{row}", Formula(f"=SUM({column}4:{column}{row - 1})"), bold=True,
            style=MONEY, fill=GREEN)
    return row


def quantity_style(value: float) -> str:
    """Whole numbers with spaces, fractions as they are (Excel would show "2." otherwise)."""
    return MONEY if value == int(value) else "General"
