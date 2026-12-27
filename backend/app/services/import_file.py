"""Reads customers from an Excel or CSV file. Nothing is saved: the user checks the list first."""
import csv
import re
from io import BytesIO, StringIO

from openpyxl import load_workbook

from app.core.errors import AppError
from app.schemas.common import MAX_MONEY, clean_optional_phone

MAX_BYTES = 2_000_000
MAX_ROWS = 5000


def _rows(content: bytes) -> list[list]:
    """Cells of the first sheet, or of a CSV file with commas or semicolons."""
    if content[:2] == b"PK":
        sheet = load_workbook(BytesIO(content), read_only=True, data_only=True).worksheets[0]
        return [list(row[:4]) for row in sheet.iter_rows(max_row=MAX_ROWS, values_only=True)]
    text = content.decode("utf-8-sig")
    first_line = text.split("\n", 1)[0]
    separator = ";" if ";" in first_line else ","
    lines = list(csv.reader(StringIO(text), delimiter=separator))
    return [cells[:4] for cells in lines[:MAX_ROWS]]


def _phone(value) -> str:
    """A correct phone number or an empty text."""
    try:
        # Excel keeps numbers as 901234567.0
        return clean_optional_phone(re.sub(r"\.0$", "", str(value or "")))
    except ValueError:
        return ""


def _money(value) -> int:
    """A sum like "120 000" as a number. Anything else becomes 0."""
    digits = re.sub(r"[\s\u00a0,]", "", re.sub(r"\.0+$", "", str(value or "")))
    return min(int(digits), MAX_MONEY) if digits.isascii() and digits.isdigit() else 0


def read_customers(content: bytes) -> list[dict]:
    """Columns: name, phone, debt, note. A heading row is skipped."""
    if len(content) > MAX_BYTES:
        raise AppError(413, "file_too_big")
    try:
        rows = _rows(content)
    except Exception as error:
        raise AppError(400, "file_not_readable") from error
    people = []
    for number, row in enumerate(rows):
        name, phone, debt, note = [*row, "", "", "", ""][:4]
        name = " ".join(str(name or "").split())[:80]
        is_heading = number == 0 and not _phone(phone) and not _money(debt)
        if len(name) >= 2 and not is_heading:
            people.append({"name": name, "phone": _phone(phone), "debt": _money(debt),
                           "note": str(note or "").strip()[:300]})
    return people
