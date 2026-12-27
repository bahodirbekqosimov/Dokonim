"""The whole notebook as one Excel file, so the owner can keep a copy in Telegram."""
from datetime import date
from io import BytesIO

from openpyxl import Workbook

from app.core.clock import local_day, today
from app.models import Customer, Item, Payment, Return, Sale
from app.services.context import Context
from app.services.excel_style import DAY, MONEY, put, start_sheet
from app.services.ledger import CustomerDebt, load_debts
from app.services.suppliers import list_suppliers


def _cell_style(value) -> str | None:
    """Number format of a cell: money, day, or None for plain text."""
    if isinstance(value, int):
        return MONEY
    if isinstance(value, date):
        return DAY
    return None


def _table(book: Workbook, title: str, headers: list[str], widths: list[int],
           rows: list[list]) -> None:
    """Add one sheet with a table."""
    sheet = book.create_sheet(title)
    start_sheet(sheet, f"{title} — {today():%d.%m.%Y}", headers, widths)
    for number, values in enumerate(rows, start=4):
        for column, value in zip("ABCDEFGH", values):
            put(sheet, f"{column}{number}", value, style=_cell_style(value))


def _credit_rows(ctx: Context, names: dict) -> list[list]:
    """Every credit sale, payment and return in time order."""
    found = []
    for sale in ctx.db.scalars(ctx.query(Sale).where(Sale.credit > 0)):
        goods = ", ".join(line.name for line in sale.lines)
        found.append((sale, "Nasiya", goods or sale.note, sale.credit))
    for payment in ctx.db.scalars(ctx.query(Payment)):
        found.append((payment, "Tölov", payment.note, -payment.amount))
    for returned in ctx.db.scalars(ctx.query(Return).where(Return.off_debt > 0)):
        found.append((returned, "Qaytariş", returned.note, -returned.off_debt))
    found.sort(key=lambda entry: entry[0].happened_at)
    return [[local_day(record.happened_at), names[record.customer_id], kind, details, amount]
            for record, kind, details, amount in found]


def notebook_excel(ctx: Context) -> bytes:
    """Customers, credit records, goods and suppliers. The rating is never exported."""
    ctx.require_owner()
    debts = load_debts(ctx)
    people = ctx.db.scalars(ctx.query(Customer, with_deleted=True).order_by(Customer.name)).all()
    book = Workbook()
    book.remove(book.active)
    customers = []
    for person in people:
        money = debts.get(person.id) or CustomerDebt()
        if not person.is_deleted or money.debt or money.overpaid:
            customers.append([person.name, person.phone, person.note, money.debt,
                              money.overpaid])
    _table(book, "Mijozlar", ["Ism", "Telefon", "Izoh", "Qarz", "Ortiqça tölov"],
           [26, 15, 30, 14, 14], customers)
    _table(book, "Yozuvlar", ["Sana", "Mijoz", "Turi", "Izoh", "Summa"], [12, 26, 11, 40, 14],
           _credit_rows(ctx, {person.id: person.name for person in people}))
    _table(book, "Mollar", ["Nomi", "Kategoriya", "Birlik", "Qoldiq", "Sotiş narxi", "Tannarx"],
           [30, 18, 9, 10, 14, 14],
           [[item.name, item.category, item.unit, float(item.stock), item.price,
             None if item.cost is None else round(item.cost)]
            for item in ctx.db.scalars(ctx.query(Item).order_by(Item.name))])
    _table(book, "Ta'minotçilar", ["Nomi", "Telefon", "Qarzimiz"], [26, 15, 14],
           [[supplier["name"], supplier["phone"], supplier["debt"]]
            for supplier in list_suppliers(ctx)])
    file = BytesIO()
    book.save(file)
    return file.getvalue()
