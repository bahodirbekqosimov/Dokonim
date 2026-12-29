// Ready texts to send by SMS or Telegram: reminder, receipt, statement, order and end of day.
// The customer's rating and the shop's own notes must never get into these texts.
// They are read later, so they have the whole date with the year, never "today".
import { creditEvents } from '../data/ledger.js';
import { localDay } from '../dates.js';
import { dayName, fullDay, fullMoment, money, number, quantity } from './format.js';

/** Messages use usual spaces: some phones show the special ones as squares. */
function plain(lines) {
  return lines.filter(Boolean).join('\n').replace(/\u00a0/g, ' ');
}

/** Name of the shop, with the branch if there are many. */
export function shopTitle(account, branch, branches) {
  return branches.length > 1 && branch ? `${account.name}, ${branch.name}` : account.name;
}

/** Asks a customer to pay. The owner's own text may have {ism}, {summa} and {dokon}. */
export function reminderText({ name, amount, due, shop, template }, t) {
  const sum = money(amount, t);
  if (template) {
    return plain([template.replaceAll('{ism}', name).replaceAll('{summa}', sum)
      .replaceAll('{dokon}', shop)]);
  }
  const date = due ? ` ${t('Muddati: {day}.', { day: dayName(due, t) })}` : '';
  return plain([t("Assalomu alaykum, {name}! «{shop}» do'konidan {sum} qarzingiz bor.{date} Imkon bo'lganda to'lab ketishingizni so'raymiz. Rahmat!",
    { name, shop, sum, date })]);
}

/** Name of the way of payment. */
export function methodName(method, t) {
  if (method === 'cash') return t('Naqd');
  return method === 'card' ? t('Karta') : t('Nasiya');
}

/** How a sale was paid: one way, or "naqd 5 000 + nasiya 3 000". */
export function paymentOfSale(sale, t) {
  const parts = [['cash', sale.paid_cash], ['card', sale.paid_card], ['credit', sale.credit]]
    .filter(([, amount]) => amount > 0);
  if (parts.length === 1) return methodName(parts[0][0], t);
  return parts.map(([method, amount]) => `${methodName(method, t).toLowerCase()} ${number(amount)}`)
    .join(' + ');
}

/** What cancelling a sale changes: goods, money and debt, only those this sale really has. */
export function cancelNote(sale, tables, t) {
  const hasStock = sale.lines.some((line) => tables.items.get(line.item_id)?.tracks_stock);
  return [
    hasStock && t('Mol omborga qaytadi.'),
    sale.paid_cash > 0 && t('Naqd pul kassadan ayiriladi.'),
    sale.paid_card > 0 && t("Karta to'lovi hisobdan ayiriladi."),
    sale.credit > 0 && t('Qarz kamayadi.'),
  ].filter(Boolean).join(' ');
}

/** One sold product: "Shakar 2 kg: 28 000". */
export function lineText(line, t) {
  const isSum = !line.item_id && line.qty === 1;
  const amount = isSum ? '' : ` ${quantity(line.qty)} ${t(line.unit)}`.trimEnd();
  return `${line.name}${amount}: ${number(line.total)}`;
}

/** Receipt of a sale. `debt` is what the customer owes after it. */
export function saleReceipt({ sale, shop, debt }, t) {
  return plain([
    `${shop} · ${fullMoment(sale.happened_at, t)}`,
    ...sale.lines.map((line) => lineText(line, t)),
    `${t('Jami')}: ${money(sale.total, t)}`,
    `${t("To'lov")}: ${paymentOfSale(sale, t)}`,
    debt === null ? '' : `${t('Qolgan qarzingiz')}: ${money(debt, t)}`,
    t('Rahmat!'),
  ]);
}

/** Receipt of a payment: "you paid ..., left ...". */
export function paymentReceipt({ amount, time, shop, debt }, t) {
  return plain([
    `${shop} · ${fullMoment(time, t)}`,
    `${t("To'lov qabul qilindi")}: ${money(amount, t)}`,
    `${t('Qolgan qarzingiz')}: ${money(debt, t)}`,
    t('Rahmat!'),
  ]);
}

/** Credit records of a customer with the balance after each one, oldest first. */
export function statementRows(tables, customerId) {
  let balance = 0;
  return creditEvents(tables, customerId).map(({ row, kind, amount }) => {
    balance += amount;
    const goods = kind === 'sale' ? row.lines.map((line) => line.name) : [];
    return { id: row.id, day: localDay(row.happened_at), kind, amount, balance, goods };
  });
}

/** What one record of the statement is about. */
export function statementTitle({ kind, goods }, t) {
  if (kind === 'payment') return t("To'lov");
  if (kind === 'return') return t('Qaytarildi');
  return `${t('Nasiya')}: ${goods.slice(0, 3).join(', ')}${goods.length > 3 ? '…' : ''}`;
}

/** The whole statement as a text for the customer. */
export function statementText({ customer, rows, shop, debt, day }, t) {
  return plain([
    shop, `${t('Hisob-varaq')}: ${customer.name}`, fullDay(day, t), ' ',
    ...rows.map((row) => `${fullDay(row.day, t)} · ${statementTitle(row, t)}: `
      + `${row.amount > 0 ? '+' : '−'}${number(Math.abs(row.amount))} → ${number(row.balance)}`),
    ' ', `${t('Qolgan qarzi')}: ${money(debt, t)}`,
  ]);
}

/** Order for a supplier: goods that are running out. */
export function orderText({ supplierName, shop, rows }, t) {
  return plain([
    `${t('Assalomu alaykum')}${supplierName ? `, ${supplierName}` : ''}! «${shop}» ${t('uchun buyurtma')}:`,
    ...rows.map((row) => `- ${row.name}: ${quantity(row.amount)} ${t(row.unit)}`),
    t('Rahmat!'),
  ]);
}

/** Goods and prices for a customer who has not decided yet. */
export function quoteText({ shop, title, day, lines, total }, t) {
  return plain([
    shop, `${t('Smeta')}${title ? `: ${title}` : ''}`, fullDay(day, t),
    ...lines.map((line) => `- ${line.name} ${quantity(line.qty)} ${t(line.unit)} × `
      + `${number(line.price)} = ${number(line.qty * line.price)}`),
    `${t('Jami')}: ${money(total, t)}`, t("Narxlar shu kun bo'yicha. Rahmat!"),
  ]);
}
