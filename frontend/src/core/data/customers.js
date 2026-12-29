// The customer list with debts, and the check of the credit limit.
import { findPeople } from '../texts/search.js';
import { debtInBranch, debtOf, ratingOf } from './ledger.js';
import { activeRows } from './tables.js';

/** Day of the oldest open debt, or null. */
function oldestDebt(branches) {
  const days = branches.flatMap((branch) => [
    ...branch.ordinary.open.map((part) => part.day),
    ...branch.plans.flatMap(({ state }) =>
      state.rows.filter((row) => row.status !== 'paid').slice(0, 1).map((row) => row.due)),
  ]);
  return days.sort()[0] ?? null;
}

/** One customer with calculated debt. `branchId` limits the debt to one branch. */
export function customerRow(customer, debts, { branchId = null, day, reminderDays }) {
  const money = branchId ? debtInBranch(debts, customer.id, branchId) : debtOf(debts, customer.id);
  const branches = branchId ? [money] : [...money.branches.values()];
  return {
    customer, debt: money.debt, overpaid: money.overpaid, oldest: oldestDebt(branches),
    rating: ratingOf(debts, customer.id, day, reminderDays),
  };
}

const ORDERS = {
  debt: (one, two) => two.debt - one.debt || one.customer.name.localeCompare(two.customer.name),
  name: (one, two) => one.customer.name.localeCompare(two.customer.name),
  oldest: (one, two) => (one.oldest ?? '9999').localeCompare(two.oldest ?? '9999')
    || two.debt - one.debt,
};

/**
 * Customers for the list. A search also finds archived ones.
 * A deleted customer appears again if an offline phone added a debt to them.
 */
export function listCustomers(tables, debts, { search = '', sort = 'debt', groupId = null, ...options }) {
  const people = search.trim()
    ? findPeople([...tables.customers.values()], search) : [...tables.customers.values()];
  const rows = people
    .filter((customer) => !groupId || customer.group_id === groupId)
    .map((customer) => customerRow(customer, debts, options))
    .filter((row) => !row.customer.is_deleted || row.debt > 0 || row.overpaid > 0);
  return rows.sort(ORDERS[sort]);
}

/** Totals for the head of the list. */
export function customerTotals(tables, debts, branchId = null) {
  let debt = 0;
  let debtors = 0;
  for (const customerId of debts.keys()) {
    const money = branchId ? debtInBranch(debts, customerId, branchId) : debtOf(debts, customerId);
    debt += money.debt;
    if (money.debt > 0) debtors += 1;
  }
  return { debt, debtors, people: activeRows(tables, 'customers').length };
}

/**
 * True if anything was ever written about the customer. Cancelled records count too. Such a customer goes
 * to the archive and is never deleted: the history of money would disappear together with them.
 */
export function hasRecords(tables, customerId) {
  return ['sales', 'payments'].some((name) =>
    [...tables[name].values()].some((row) => row.customer_id === customerId));
}

/**
 * Checks the credit limit before a sale. Returns null if everything is fine,
 * or {isBlocked, limit, newDebt}. The owner decides in the settings if the limit is a full stop.
 */
export function checkLimit(customer, debts, credit, settings) {
  const newDebt = debtOf(debts, customer.id).debt + credit;
  if (!customer.debt_limit || credit <= 0 || newDebt <= customer.debt_limit) return null;
  return { isBlocked: settings.limit_blocks, limit: customer.debt_limit, newDebt };
}
