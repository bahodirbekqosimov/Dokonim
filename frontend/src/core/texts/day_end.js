// The end of the day as a text the owner can send to Telegram.
import { listReminders } from '../data/reminders.js';
import { today } from '../dates.js';
import { fullDay, money } from './format.js';

const SHOWN_LATE = 10;

/** Numbers of the day and the customers who are late. */
export function dayEndText({ report, shop, day, tables, debts }, t) {
  const late = listReminders(tables, debts, today(), 14).filter((row) => row.status === 'late');
  const optional = (title, value) => (value ? `${title}: ${money(value, t)}` : '');
  const lines = [
    `${shop} · ${t('Kun yakuni')} · ${fullDay(day, t)}`,
    `${t('Savdo')}: ${report.sale_count} ${t('ta savdo')}, ${money(report.revenue, t)}`,
    `${t('Naqd')}: ${money(report.by_cash, t)}`,
    optional(t('Karta'), report.by_card),
    optional(t('Yangi nasiya'), report.by_credit),
    optional(t("Qarz to'lovlari"), report.debt_payments),
    optional(t('Xarajatlar'), report.expenses),
    `${t('Sof foyda')}: ${money(report.net_profit, t)}`,
    `${t("Kassada bo'lishi kerak")}: ${money(report.cash.expected, t)}`,
    late.length > 0 ? `${t("To'lamaganlar")}:` : '',
    ...late.slice(0, SHOWN_LATE).map((row) =>
      `- ${row.customer.name}: ${money(row.amount, t)} (${row.days} ${t('kun')})`),
  ];
  return lines.filter(Boolean).join('\n').replace(/\u00a0/g, ' ');
}
