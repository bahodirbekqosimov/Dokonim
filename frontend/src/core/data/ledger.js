// What every customer owes, calculated on the phone from sales, payments and returns.
import { localDay } from '../dates.js';
import { rateCustomer, splitDebt } from '../rules/debt.js';
import { planState } from '../rules/plan.js';
import { activeRows } from './tables.js';

const NO_DEBT = { open: [], closed: [], overpaid: 0, debt: 0 };

/** Debt of one customer: {debt, overpaid, branches: Map(branchId -> {ordinary, plans, debt, overpaid})}. */
function emptyDebt() {
  return { debt: 0, overpaid: 0, branches: new Map() };
}

/** Debt of a customer in one branch. It is created when it is asked for the first time. */
function branchOf(debts, customerId, branchId) {
  if (!debts.has(customerId)) debts.set(customerId, emptyDebt());
  const { branches } = debts.get(customerId);
  if (!branches.has(branchId)) {
    branches.set(branchId, { ordinary: NO_DEBT, plans: [], debt: 0, overpaid: 0 });
  }
  return branches.get(branchId);
}

/** All credit records in time order: {row, amount, due, planId}. */
export function creditEvents(tables, customerId = null) {
  const plans = activeRows(tables, 'plans');
  const planOfSale = new Map(plans.map((plan) => [plan.sale_id, plan.id]));
  const planIds = new Set(plans.map((plan) => plan.id));
  const isWanted = (row) => row.customer_id && (!customerId || row.customer_id === customerId);
  const events = [];
  for (const sale of activeRows(tables, 'sales')) {
    if (sale.credit > 0 && isWanted(sale)) {
      events.push({ row: sale, kind: 'sale', amount: sale.credit, due: sale.due_date,
        planId: planOfSale.get(sale.id) ?? null });
    }
  }
  for (const payment of activeRows(tables, 'payments')) {
    if (isWanted(payment)) {
      // Money paid for a cancelled plan stays with the customer as an ordinary payment.
      const planId = planIds.has(payment.plan_id) ? payment.plan_id : null;
      events.push({ row: payment, kind: 'payment', amount: -payment.amount, due: null, planId });
    }
  }
  for (const returned of activeRows(tables, 'returns')) {
    if (returned.off_debt > 0 && isWanted(returned)) {
      events.push({ row: returned, kind: 'return', amount: -returned.off_debt, due: null,
        planId: null });
    }
  }
  for (const event of events) event.time = Date.parse(event.row.happened_at);
  // At the same moment the sale comes before the payment.
  return events.sort((one, two) => one.time - two.time || two.amount - one.amount);
}

/** Debts of all customers who ever bought on credit: Map(customerId -> debt). */
export function loadDebts(tables, today) {
  const debts = new Map();
  const ordinary = new Map();
  const planPaid = new Map();
  for (const event of creditEvents(tables)) {
    const { customer_id: customerId, branch_id: branchId } = event.row;
    if (event.planId === null) {
      const branch = branchOf(debts, customerId, branchId);
      if (!ordinary.has(branch)) ordinary.set(branch, []);
      ordinary.get(branch).push({ day: localDay(event.time), amount: event.amount, due: event.due });
    } else if (event.amount < 0) {
      planPaid.set(event.planId, (planPaid.get(event.planId) ?? 0) - event.amount);
    }
  }
  for (const [branch, events] of ordinary) branch.ordinary = splitDebt(events);
  for (const plan of activeRows(tables, 'plans')) {
    const state = planState(plan.schedule, planPaid.get(plan.id) ?? 0, today);
    branchOf(debts, plan.customer_id, plan.branch_id).plans.push({ plan, state });
  }
  for (const customer of debts.values()) addTotals(customer);
  return debts;
}

/** Writes the sums of every branch and of the whole customer. */
function addTotals(customer) {
  for (const branch of customer.branches.values()) {
    branch.debt = branch.ordinary.debt
      + branch.plans.reduce((sum, { state }) => sum + state.left, 0);
    branch.overpaid = branch.ordinary.overpaid
      + branch.plans.reduce((sum, { state }) => sum + state.overpaid, 0);
    customer.debt += branch.debt;
    customer.overpaid += branch.overpaid;
  }
}

/** Debt of one customer. Someone who never bought on credit has zeros. */
export function debtOf(debts, customerId) {
  return debts.get(customerId) ?? emptyDebt();
}

/** Debt of a customer in one branch. */
export function debtInBranch(debts, customerId, branchId) {
  return debtOf(debts, customerId).branches.get(branchId)
    ?? { ordinary: NO_DEBT, plans: [], debt: 0, overpaid: 0 };
}

/** Payment habit of a customer. Instalment plans do not change it. */
export function ratingOf(debts, customerId, today, reminderDays) {
  const branches = [...debtOf(debts, customerId).branches.values()];
  return rateCustomer(branches.map((branch) => branch.ordinary), today, reminderDays);
}
