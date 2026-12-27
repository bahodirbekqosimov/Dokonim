"""Calculates the few formulas our Excel report uses, so tests can check real numbers."""
import re
from io import BytesIO

from openpyxl import load_workbook


class Book:
    """An .xlsx file with calculated cells."""

    def __init__(self, content: bytes):
        """Open the file from its bytes."""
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

        def sum_if(match: re.Match) -> str:
            """Add the sums whose mark in the other column is not empty."""
            marks, sums = self.cells(match[1], match[2]), self.cells(match[3], match[4])
            return str(sum(amount for mark, amount in zip(marks, sums)
                           if mark is not None and amount))

        def sum_area(match: re.Match) -> str:
            """Add all cells of a range."""
            return str(sum(value or 0 for value in self.cells(sheet, match[1])))

        def one_cell(match: re.Match) -> str:
            """Value of a cell, possibly of another sheet."""
            return f"({self.value(match[1] or sheet, match[2]) or 0})"

        text = re.sub(r'SUMIF\((\w+)!(\w+:\w+),"<>",(\w+)!(\w+:\w+)\)', sum_if, text)
        text = re.sub(r"SUM\((\w+:\w+)\)", sum_area, text)
        text = re.sub(r"(?:(\w+)!)?\b([A-Z]\d+)\b", one_cell, text)
        assert re.fullmatch(r"[-+*().\de]+", text), text
        return eval(text)
