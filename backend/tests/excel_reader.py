"""Calculates the few formulas our Excel report uses, so tests can check real numbers."""
import re
from io import BytesIO

from openpyxl import load_workbook


class Book:
    """An .xlsx file with calculated cells."""

    def __init__(self, content: bytes):
        self.book = load_workbook(BytesIO(content))

    def cells(self, sheet: str, area: str) -> list:
        """Values of a range like H4:H9."""
        return [self.value(sheet, cell.coordinate) for row in self.book[sheet][area]
                for cell in row]

    def value(self, sheet: str, place: str):
        """Value of one cell. Supports +, -, *, SUM and SUMIF(range, "<>", range)."""
        cell = self.book[sheet][place]
        if cell.data_type != "f":
            return cell.value
        text = cell.value[1:]

        def sum_if(match):
            marks, sums = self.cells(match[1], match[2]), self.cells(match[3], match[4])
            return str(sum(s for m, s in zip(marks, sums) if m is not None and s))

        text = re.sub(r'SUMIF\((\w+)!(\w+:\w+),"<>",(\w+)!(\w+:\w+)\)', sum_if, text)
        text = re.sub(r"SUM\((\w+:\w+)\)",
                      lambda m: str(sum(v or 0 for v in self.cells(sheet, m[1]))), text)
        text = re.sub(r"(?:(\w+)!)?\b([A-Z]\d+)\b",
                      lambda m: f"({self.value(m[1] or sheet, m[2]) or 0})", text)
        assert re.fullmatch(r"[-+*().\de]+", text), text
        return eval(text)
