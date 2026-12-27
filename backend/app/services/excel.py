"""Monthly Excel report. The layout follows the customer's sample file."""
import calendar
import uuid
from dataclasses import dataclass
from datetime import date, datetime
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from openpyxl.worksheet.worksheet import Worksheet

from app.core.clock import local_day
from app.models import Account, Branch, Customer, ShopSettings, Supplier
from app.services.context import Context
from app.services.excel_style import (DAY, GREEN, MONEY, YELLOW, Formula, put, quantity_style,
                                      start_sheet, total_row)
from app.services.reports import PeriodData, load_period

MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr",
          "oktabr", "noyabr", "dekabr"]
PAY_TYPES = ("Naqd", "Karta", "Nasiya")
TAX_NOTE = ("Soliq hisoboti my.soliq.uz dagi rasmiy şakl orqali topşiriladi, bu jadval faqat "
            "raqamlarni tayyorlaş uçun. Stavka (sariq katak) va hisob tartibini buxgalter bilan "
            "tekşiring.")


def _product(sheet: Worksheet, place: str, left: str, right: str, qty: float, price: float,
             total: int) -> None:
    """Write a sum as a formula. If rounding makes it differ, write the exact saved sum."""
    exact = abs(qty * price - total) < 0.001
    put(sheet, place, Formula(f"={left}*{right}") if exact else total, style=MONEY, fill=GREEN)


def _deliveries(sheet: Worksheet, data: PeriodData, names: dict, month: str) -> int:
    """Sheet "Kirim": goods that arrived. Returns the row of the total."""
    start_sheet(sheet, f"Tovar kelişi (kirim) — {month}",
                ["Sana", "Hujjat №", "Ta'minotçi", "Tovar", "Birlik", "Miqdor", "Keliş narxi",
                 "Summa"], [12, 10, 17, 24, 9, 10, 14, 14])
    row = 3
    for stock_in in data.stock_ins:
        for line in stock_in.lines:
            row += 1
            # Goods sent back are written with a minus.
            qty = float(line.qty) * stock_in.sign
            put(sheet, f"A{row}", local_day(stock_in.happened_at), style=DAY)
            put(sheet, f"B{row}", f"N-{stock_in.number}")
            put(sheet, f"C{row}", names.get(stock_in.supplier_id, ""))
            put(sheet, f"D{row}", line.name if qty > 0 else f"Qaytarildi: {line.name}")
            put(sheet, f"E{row}", line.unit)
            put(sheet, f"F{row}", qty, style=quantity_style(qty))
            put(sheet, f"G{row}", line.price, style=MONEY)
            _product(sheet, f"H{row}", f"F{row}", f"G{row}", qty, line.price or 0,
                     (line.total or 0) * stock_in.sign)
    return total_row(sheet, "G", "H", row)


def _pay_type(sums: tuple[int, int, int]) -> str:
    """Payment type of a receipt. "Aralaş" means it was paid in more than one way."""
    used = [name for name, amount in zip(PAY_TYPES, sums) if amount]
    return used[0] if len(used) == 1 else "Aralaş"


@dataclass
class ReceiptLine:
    """One product of a sale or return."""

    name: str
    unit: str
    qty: float
    price: int
    total: int
    cost: int | None  # None if the cost is not known


@dataclass
class Receipt:
    """One sale or return in the sheet "Sotuv". Returns have minus signs."""

    happened_at: datetime
    number: int | str
    customer_id: uuid.UUID | None
    paid: tuple[int, int, int]  # in the order of PAY_TYPES
    lines: list[ReceiptLine]


def _receipts(data: PeriodData) -> list[Receipt]:
    """All sales and returns of the period in time order."""
    receipts = []
    for sale in data.sales:
        lines = [ReceiptLine(line.name, line.unit, float(line.qty), line.price, line.total,
                             line.cost_total) for line in sale.lines]
        receipts.append(Receipt(sale.happened_at, sale.number, sale.customer_id,
                                (sale.paid_cash, sale.paid_card, sale.credit), lines))
    for returned in data.returns:
        lines = []
        for part in returned.lines:
            sold = data.sold_lines[part.sale_line_id]
            cost = None if part.cost_total is None else -part.cost_total
            lines.append(ReceiptLine(f"Qaytariş: {sold.name}", sold.unit, -float(part.qty),
                                     sold.price, -part.total, cost))
        paid = (-returned.cash_back, -returned.card_back, -returned.off_debt)
        receipts.append(Receipt(returned.happened_at, "Q", returned.customer_id, paid, lines))
    return sorted(receipts, key=lambda receipt: receipt.happened_at)


def _put_cost(sheet: Worksheet, row: int, line: ReceiptLine) -> None:
    """Write cost and profit of one line. If the cost is unknown they stay empty."""
    if line.cost is None:
        for column in "IJK":
            put(sheet, f"{column}{row}", None)
        return
    unit_cost = line.cost / line.qty
    put(sheet, f"I{row}", unit_cost, style=MONEY)
    _product(sheet, f"J{row}", f"F{row}", f"I{row}", line.qty, unit_cost, line.cost)
    put(sheet, f"K{row}", Formula(f"=H{row}-J{row}"), style=MONEY, fill=GREEN)


def _sales(sheet: Worksheet, data: PeriodData, names: dict, month: str) -> int:
    """Sheet "Sotuv": sold and returned goods. Returns the row of the total."""
    start_sheet(sheet, f"Sotuv — {month}",
                ["Sana", "Çek №", "Mijoz", "Tovar", "Birlik", "Miqdor", "Sotiş narxi", "Summa",
                 "Tannarx (1 birlik)", "Tannarx summa", "Foyda", "Tölov turi", *PAY_TYPES],
                [12, 7, 15, 26, 8, 9, 13, 13, 13, 13, 13, 11, 13, 13, 13])
    row = 3
    for receipt in _receipts(data):
        for position, line in enumerate(receipt.lines):
            row += 1
            put(sheet, f"A{row}", local_day(receipt.happened_at), style=DAY)
            put(sheet, f"B{row}", receipt.number)
            put(sheet, f"C{row}", names.get(receipt.customer_id, "Naqd mijoz"))
            put(sheet, f"D{row}", line.name)
            put(sheet, f"E{row}", line.unit)
            put(sheet, f"F{row}", line.qty, style=quantity_style(line.qty))
            put(sheet, f"G{row}", line.price, style=MONEY)
            _product(sheet, f"H{row}", f"F{row}", f"G{row}", line.qty, line.price, line.total)
            _put_cost(sheet, row, line)
            put(sheet, f"L{row}", _pay_type(receipt.paid))
            # The first line of a receipt carries its payment, so mixed payments add up right.
            for column, amount in zip("MNO", receipt.paid):
                put(sheet, f"{column}{row}", amount if position == 0 else None, style=MONEY)
    return total_row(sheet, "G", "HJKMNO", row)


def _expenses(sheet: Worksheet, data: PeriodData, month: str) -> int:
    """Sheet "Xarajatlar": business expenses. Returns the row of the total."""
    start_sheet(sheet, f"Xarajatlar — {month}", ["Sana", "Turi", "Izoh", "Summa"],
                [12, 17, 24, 14])
    row = 3
    for record in data.expenses():
        row += 1
        put(sheet, f"A{row}", local_day(record.happened_at), style=DAY)
        put(sheet, f"B{row}", data.category_name(record))
        put(sheet, f"C{row}", record.note)
        put(sheet, f"D{row}", record.amount, style=MONEY)
    return total_row(sheet, "C", "D", row)


def _summary(sheet: Worksheet, month: str, shop: str, options: ShopSettings, kirim: int,
             sotuv: int, xarajat: int) -> None:
    """Sheet "Oylik hisobot": totals taken from the other sheets."""
    start_sheet(sheet, f"Oylik hisobot — {month}", ["Körsatkiç", "Summa (söm)"], [35, 17])
    put(sheet, "A2", f"Dökon: «{shop}» · STIR: {options.tax_id or '_' * 14}", border=False)
    known = f'SUMIF(Sotuv!I4:I{sotuv - 1},"<>",Sotuv!H4:H{sotuv - 1})'
    rows = [
        ("Tuşum (jami sotuv)", f"=Sotuv!H{sotuv}", True),
        ("  şundan naqd", f"=Sotuv!M{sotuv}", False),
        ("  şundan karta", f"=Sotuv!N{sotuv}", False),
        ("  şundan nasiya", f"=Sotuv!O{sotuv}", False),
        ("Sotilgan tovar tannarxi", f"=Sotuv!J{sotuv}", False),
        ("Yalpi foyda", f"=Sotuv!K{sotuv}", True),
        ("Xarajatlar", f"=Xarajatlar!D{xarajat}", False),
        ("Sof foyda", "=B9-B10", True),
        ("Oy davomida kelgan tovar (kirim)", f"=Kirim!H{kirim}", False),
        ("Tannarxi noma'lum sotuv (foydaga kirmagan)", f"=B4-{known}", False),
    ]
    for row, (label, formula, bold) in enumerate(rows, start=4):
        put(sheet, f"A{row}", label, bold=bold)
        put(sheet, f"B{row}", Formula(formula), bold=bold, style=MONEY, fill=GREEN)
    if options.tax_enabled:
        put(sheet, "A15", "Aylanmadan soliq stavkasi")
        percent = float(options.tax_percent)
        put(sheet, "B15", percent / 100, style="0%" if percent == int(percent) else "0.0#%",
            fill=YELLOW)
        put(sheet, "A16", "Hisoblangan soliq (tuşum × stavka)", bold=True)
        put(sheet, "B16", Formula("=B4*B15"), bold=True, style=MONEY, fill=GREEN)
        sheet.merge_cells("A18:B21")
        put(sheet, "A18", TAX_NOTE, border=False)
        sheet["A18"].font = Font(name="Calibri", size=11, italic=True)
        sheet["A18"].alignment = Alignment(wrap_text=True, vertical="top")


def month_excel(ctx: Context, year: int, month: int, branch_id: uuid.UUID | None) -> bytes:
    """Build the report of one month as an .xlsx file."""
    last_day = calendar.monthrange(year, month)[1]
    data = load_period(ctx, date(year, month, 1), date(year, month, last_day), branch_id)
    names = {row.id: row.name for model in (Customer, Supplier)
             for row in ctx.db.scalars(ctx.query(model, with_deleted=True))}
    shop = ctx.db.get(Account, ctx.account_id).name
    if branch_id:
        shop = f"{shop}: {ctx.get(Branch, branch_id, with_deleted=True).name}"
    title = f"{MONTHS[month - 1]} {year}"

    book = Workbook()
    kirim = _deliveries(book.active, data, names, title)
    book.active.title = "Kirim"
    sotuv = _sales(book.create_sheet("Sotuv"), data, names, title)
    xarajat = _expenses(book.create_sheet("Xarajatlar"), data, title)
    _summary(book.create_sheet("Oylik hisobot"), title, shop, ctx.settings(), kirim, sotuv,
             xarajat)
    # Excel calculates all formulas when the file is opened.
    book.calculation.fullCalcOnLoad = True
    file = BytesIO()
    book.save(file)
    return file.getvalue()
