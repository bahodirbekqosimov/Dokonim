// Who to remind today, and a calendar of the days when debts must be paid.
import { useState } from '@lynx-js/react';
import { addMonths, daysBetween, dayParts, makeDay, monthLength } from 'core/dates.js';
import { dayName, MONTHS, money, number } from 'core/texts/format.js';
import { mark } from 'core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { LongList } from '../../ui/LongList.jsx';
import { BackLink, ReminderRow, useReminders } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
    <view className="kg">
      {WEEK.map((name) => <text key={name} className="kw">{t(name)}</text>)}
      {Array.from({ length: emptyBefore }, (_, index) => <view key={index} />)}
      {days.map((one) => (
        <Tap key={one} className={classOf(one)} onTap={() => onChoose(one)}>
          <text>{dayParts(one).date}</text>
          {byDay.has(one) && (
            <text className="small">{shortSum(byDay.get(one).reduce((sum, { left }) => sum + left, 0), t)}</text>
          )}
        </Tap>
      ))}
    </view>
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
      <text className="h1 mt">{t('Qaytarish kalendari')}</text>
      <view className="h2 mt">
        <text>{t('Bugun eslatish kerak')}</text> {reminders.length > 0 && <text className="tag">{reminders.length}</text>}
      </view>
      {reminders.length === 0 ? <text className="p mut sm">{t("Bugun eslatadigan qarz yo'q.")}</text> : (
        <LongList className="box2 rems mt" rows={reminders} draw={(reminder) => (
          <ReminderRow key={`${reminder.customer.id}${reminder.plan?.id}`} reminder={reminder} />
        )} />
      )}
      <view className="kh">
        <Tap className="btn sm ghost"
          onTap={() => setFirst(addMonths(first, -1))}><text>‹</text></Tap>
        <text className="b">{t(MONTHS[month - 1])} {year}</text>
        <Tap className="btn sm ghost"
          onTap={() => setFirst(addMonths(first, 1))}><text>›</text></Tap>
      </view>
      <Calendar first={first} byDay={byDay} day={day} chosen={chosen} onChoose={setChosen} />
      <text className="p mut sm">{t('Kunni bosing: shu kuni kim qaytarishi kerakligi chiqadi.')}</text>
      {chosen && (
        <>
          <text className="h2 mt">{dayName(chosen, t)}</text>
          {onDay.length === 0 ? <text className="p mut sm">{t("Bu kunda qaytariladigan qarz yo'q.")}</text> : (
            <view className="box2 rems mt">
              {onDay.map(({ customer, left }, index) => (
                <view className="rem" key={`${customer.id}${index}`}>
                  <Tap className="remn" onTap={() => nav.open('customer', { id: customer.id })}>
                    <text className="b">{customer.name}</text>
                    {chosen < day && (
                      <text className="small coral">{t('{days} kun kechikdi', { days: daysBetween(chosen, day) })}</text>
                    )}
                  </Tap>
                  <text className="b ra">{number(left)}</text>
                </view>
              ))}
            </view>
          )}
        </>
      )}
      {undated.sum > 0 && (
        <text className="p mut sm mt">
          {t('Muddatsiz qarzlar')}: {undated.people.size} {t('kishi')}, {money(undated.sum, t)}
        </text>
      )}
    </>
  );
}
