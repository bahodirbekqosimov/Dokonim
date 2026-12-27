"""The whole notebook as one Excel file, so the owner can keep a copy in Telegram."""
from io import BytesIO

from openpyxl import Workbook

from app.core.clock import local_day, today
from app.models import Customer, Item, Payment, Return, Sale
from app.services.context import Context
from app.services.excel_style import DAY, MONEY, put, start_sheet
from app.services.ledger import CustomerDebt, load_debts
from app.services.suppliers import list_suppliers


def _table(book: Workbook, title: str, headers: list[str], widths: list[int],
           rows: list[list]) -> None:
    """Add one sheet with a table."""
    sheet = book.create_sheet(title)
    start_sheet(sheet, f"{title} — {today():%d.%m.%Y}", headers, widths)
    for number, values in enumerate(rows, start=4):
        for column, value in zip("ABCDEFGH", values):
            style = MONEY if isinstance(value, int) else DAY if hasattr(value, "year") else None
            put(sheet, f"{column}{number}", value, style=style)


def _credit_rows(ctx: Context, names: dict) -> list[list]:
    """Every credit sale, payment and return in time order."""
    rows = [(s.happened_at, names[s.customer_id], "Nasiya",
             ", ".join(line.name for line in s.lines) or s.note, s.credit)
            for s in ctx.db.scalars(ctx.query(Sale).where(Sale.credit > 0))]
    rows += [(p.happened_at, names[p.customer_id], "Tölov", p.note, -p.amount)
             for p in ctx.db.scalars(ctx.query(Payment))]
    rows += [(r.happened_at, names[r.customer_id], "Qaytariş", r.note, -r.off_debt)
             for r in ctx.db.scalars(ctx.query(Return).where(Return.off_debt > 0))]
    return [[local_day(row[0]), *row[1:]] for row in sorted(rows, key=lambda row: row[0])]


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
           [[i.name, i.category, i.unit, float(i.stock), i.price,
             None if i.cost is None else round(i.cost)]
            for i in ctx.db.scalars(ctx.query(Item).order_by(Item.name))])
    _table(book, "Ta'minotçilar", ["Nomi", "Telefon", "Qarzimiz"], [26, 15, 14],
           [[s["name"], s["phone"], s["debt"]] for s in list_suppliers(ctx)])
    file = BytesIO()
    book.save(file)
    return file.getvalue()
