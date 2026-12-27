// Report of a day counted on the phone, so the shop can close the day without internet.
// The same rules as services/reports.py in the backend.
import { localDay } from '../dates.js';
import { activeRows } from './tables.js';

/** Sum of one field of all rows. */
const total = (rows, field) => rows.reduce((sum, row) => sum + (row[field] ?? 0), 0);

/** Sum of the records that were paid in cash, not by card. */
const inCash = (rows, field = 'amount') => total(rows.filter((row) => row.method === 'cash'), field);

/** Adds up amounts with the same name, the biggest first: [{name, amount}]. */
function byName(pairs) {
  const sums = new Map();
  for (const [name, amount] of pairs) sums.set(name, (sums.get(name) ?? 0) + amount);
  return [...sums].map(([name, amount]) => ({ name, amount }))
    .sort((one, two) => two.amount - one.amount);
}

/** Cost and gross profit. Lines without a known cost are left out and listed. */
function countProfit(tables, sales, returns) {
  let revenue = 0;
  let cost = 0;
  const unknown = [];
  const count = (name, sum, lineCost, sign) => {
    if (lineCost === null || lineCost === undefined) {
      unknown.push([name, sign * sum]);
    } else {
      revenue += sign * sum;
      cost += sign * lineCost;
    }
  };
  for (const sale of sales) {
    for (const line of sale.lines) count(line.name, line.total, line.cost_total, 1);
  }
  for (const returned of returns) {
    const sale = tables.sales.get(returned.sale_id);
    for (const part of returned.lines) {
      const sold = sale?.lines.find((line) => line.id === part.sale_line_id);
      count(sold?.name ?? '', part.total, part.cost_total, -1);
    }
  }
  const noCost = byName(unknown);
  return { cost, gross_profit: revenue - cost, no_cost_items: noCost, no_cost_total: total(noCost, 'amount') };
}

/** All numbers of some days. `branchId` is optional. Fields are named as in the server's report. */
export function dayReport(tables, { first, last, branchId = null }) {
  const rows = (name) => activeRows(tables, name).filter((row) => {
    const day = localDay(row.happened_at);
    return day >= first && day <= last && (!branchId || row.branch_id === branchId);
  });
  const [sales, returns, payments, stockIns] = ['sales', 'returns', 'payments', 'stock_ins'].map(rows);
  const supplierPayments = rows('supplier_payments');
  const cash = rows('cash_records');
  const categoryOf = (record) => tables.cash_categories.get(record.category_id);
  const takenHome = cash.filter((record) => categoryOf(record)?.is_personal);
  const income = cash.filter((record) => record.kind === 'in');
  const spent = cash.filter((record) => record.kind === 'out' && !categoryOf(record)?.is_personal);
  const sign = (row) => (row.kind === 'in' ? 1 : -1);
  const signed = (list, field) => list.reduce((sum, row) => sum + sign(row) * (row[field] ?? 0), 0);

  const profit = countProfit(tables, sales, returns);
  const expenses = total(spent, 'amount');
  const desk = {
    sales: total(sales, 'paid_cash'), debt_payments: inCash(payments), income: inCash(income),
    suppliers: signed(stockIns.filter((row) => row.method === 'cash'), 'paid') + inCash(supplierPayments),
    expenses: inCash(spent), taken_home: inCash(takenHome), returns: total(returns, 'cash_back'),
  };
  const came = desk.sales + desk.debt_payments + desk.income;
  const went = desk.suppliers + desk.expenses + desk.taken_home + desk.returns;
  return {
    sale_count: sales.length, sales: total(sales, 'total'), by_cash: total(sales, 'paid_cash'),
    by_card: total(sales, 'paid_card'), by_credit: total(sales, 'credit'),
    returns: total(returns, 'total'), revenue: total(sales, 'total') - total(returns, 'total'),
    ...profit, other_income: total(income, 'amount'), expenses,
    expenses_by_category: byName(spent.map((record) => [categoryOf(record)?.name ?? '', record.amount])),
    net_profit: profit.gross_profit - expenses, taken_home: total(takenHome, 'amount'),
    debt_payments: total(payments, 'amount'), deliveries: signed(stockIns, 'total'),
    cash: { ...desk, expected: came - went },
  };
}
