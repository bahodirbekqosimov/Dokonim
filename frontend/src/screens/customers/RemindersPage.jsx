// Who to remind today, and a calendar of the days when debts must be paid.
import { useState } from 'react';
import { addMonths, daysBetween, dayParts, makeDay, monthLength } from '../../core/dates.js';
import { dayName, MONTHS, money, number } from '../../core/texts/format.js';
import { mark } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { BackLink, ReminderRow, useReminders } from '../../ui/rows.jsx';

const WEEK = [mark('Du'), mark('Se'), mark('Ch'), mark('Pa'), mark('Ju'), mark('Sh'), mark('Ya')];

/** Open debts by their due day: Map(day -> [{customer, left}]), and the sum without a date. */
function debtsByDay(tables, debts) {
  const byDay = new Map();
  const undated = { people: new Set(), sum: 0 };
  const add = (day, customer, left) => {
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push({ customer, left });
  };
  for (const [customerId, money_] of debts) {
    const customer = tables.customers.get(customerId);
    if (!customer) continue;
    for (const branch of money_.branches.values()) {
      for (const part of branch.ordinary.open) {
        if (part.due) add(part.due, customer, part.left);
        else {
          undated.people.add(customerId);
          undated.sum += part.left;
        }
      }
      for (const { state } of branch.plans) {
        for (const row of state.rows) {
          if (row.status !== 'paid') add(row.due, customer, row.amount - row.paid);
        }
      }
    }
  }
  return { byDay, undated };
}

/** 1 250 000 -> "1,3 mln", 45 000 -> "45 ming". It must fit into a small box. */
function shortSum(value, t) {
  if (value >= 1e6) return `${String(Math.round(value / 1e5) / 10).replace('.', ',')} ${t('mln')}`;
  return value >= 1000 ? `${Math.round(value / 1000)} ${t('ming')}` : String(value);
}

/** One month with coloured days. */
function Calendar({ first, byDay, day, chosen, onChoose }) {
  const { t } = useShop();
  const { year, month } = dayParts(first);
  const emptyBefore = (new Date(first).getUTCDay() + 6) % 7; // Monday is the first day
  const days = Array.from({ length: monthLength(year, month) }, (_, index) => makeDay(year, month, index + 1));
  const classOf = (one) => {
    const names = ['kd'];
    if (one === day) names.push('now');
    if (byDay.has(one)) names.push(one < day ? 'late' : 'has');
    if (one === chosen) names.push('sel');
    return names.join(' ');
  };
  return (
    <div className="kg">
      {WEEK.map((name) => <span key={name} className="kw">{t(name)}</span>)}
      {Array.from({ length: emptyBefore }, (_, index) => <span key={index} />)}
      {days.map((one) => (
        <button key={one} className={classOf(one)} onClick={() => onChoose(one)}>
          <span>{dayParts(one).date}</span>
          {byDay.has(one) && (
            <small>{shortSum(byDay.get(one).reduce((sum, { left }) => sum + left, 0), t)}</small>
          )}
        </button>
      ))}
    </div>
  );
}

/** The page. */
export function RemindersPage() {
  const { t, nav, tables, debts, day } = useShop();
  const reminders = useReminders();
  const [first, setFirst] = useState(`${day.slice(0, 7)}-01`);
  const [chosen, setChosen] = useState(null);
  const { byDay, undated } = debtsByDay(tables, debts);
  const { year, month } = dayParts(first);
  const onDay = chosen ? byDay.get(chosen) ?? [] : [];
  return (
    <>
      <BackLink />
      <h1 className="mt">{t('Qaytarish kalendari')}</h1>
      <h2 className="mt">
        {t('Bugun eslatish kerak')} {reminders.length > 0 && <span className="tag">{reminders.length}</span>}
      </h2>
      {reminders.length === 0 ? <p className="mut sm">{t("Bugun eslatadigan qarz yo'q.")}</p> : (
        <div className="box2 rems mt">
          {reminders.map((reminder) => (
            <ReminderRow key={`${reminder.customer.id}${reminder.plan?.id}`} reminder={reminder} />
          ))}
        </div>
      )}
      <div className="kh">
        <button className="btn sm ghost" aria-label={t('Oldingi oy')}
          onClick={() => setFirst(addMonths(first, -1))}>‹</button>
        <b>{t(MONTHS[month - 1])} {year}</b>
        <button className="btn sm ghost" aria-label={t('Keyingi oy')}
          onClick={() => setFirst(addMonths(first, 1))}>›</button>
      </div>
      <Calendar first={first} byDay={byDay} day={day} chosen={chosen} onChoose={setChosen} />
      <p className="mut sm">{t('Kunni bosing: shu kuni kim qaytarishi kerakligi chiqadi.')}</p>
      {chosen && (
        <>
          <h2 className="mt">{dayName(chosen, t)}</h2>
          {onDay.length === 0 ? <p className="mut sm">{t("Bu kunda qaytariladigan qarz yo'q.")}</p> : (
            <div className="box2 rems mt">
              {onDay.map(({ customer, left }, index) => (
                <div className="rem" key={`${customer.id}${index}`}>
                  <button className="remn" onClick={() => nav.open('customer', { id: customer.id })}>
                    <b>{customer.name}</b>
                    {chosen < day && (
                      <small className="coral">{t('{days} kun kechikdi', { days: daysBetween(chosen, day) })}</small>
                    )}
                  </button>
                  <b className="ra">{number(left)}</b>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {undated.sum > 0 && (
        <p className="mut sm mt">
          {t('Muddatsiz qarzlar')}: {undated.people.size} {t('kishi')}, {money(undated.sum, t)}
        </p>
      )}
    </>
  );
}
