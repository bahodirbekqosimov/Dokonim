// The home screen: total debt, quick buttons, today's reminders and the main numbers of the day.
import { useState } from 'react';
import { customerTotals, listCustomers } from '../core/data/customers.js';
import { countPeople, listReminders } from '../core/data/reminders.js';
import { supplierRows } from '../core/data/suppliers.js';
import { dayName, money, number } from '../core/texts/format.js';
import { useShop } from '../ui/context.jsx';
import { SearchField } from '../ui/fields.jsx';
import { Icon } from '../ui/icons.jsx';
import { CustomerRow, ReminderRow, useReminders } from '../ui/rows.jsx';
import { DayBlock, LowGoods } from './HomeDay.jsx';

const SHOWN_REMINDERS = 4;

/** The big green card with the total debt. */
function DebtCard() {
  const { t, nav, tables, debts, day, settings, branch, branches } = useShop();
  const isMany = branches.length > 1;
  const branchId = isMany ? branch.id : null;
  const here = customerTotals(tables, debts, branchId);
  const all = customerTotals(tables, debts);
  const reminders = listReminders(tables, debts, day, settings.reminder_days, branchId);
  const late = countPeople(reminders, 'late');
  return (
    <button className="book cu hero" onClick={() => nav.goTo('customers')}>
      <span className="go" aria-hidden="true">→</span>
      <span className="bt"><Icon name="book" />{t('Mijozlar daftari')}</span>
      <span className="bl">{t('Jami qarz')}</span>
      <span className="ba">{money(here.debt, t)}</span>
      {isMany && <span className="bs">{t("Hamma do'konlar")}: {number(all.debt)}</span>}
      <span className="hst">
        <span><b>{here.debtors}</b>{t('Qarzdorlar')}</span>
        <span className={late > 0 ? 'lt' : ''}><b>{late}</b>{t("Muddati o'tgan")}</span>
        <span><b>{countPeople(reminders, 'today')}</b>{t("Bugun to'lashi kerak")}</span>
      </span>
    </button>
  );
}

/** Search for a customer right on the home screen. */
function QuickSearch() {
  const { t, nav, tables, debts, day, settings } = useShop();
  const [search, setSearch] = useState('');
  const rows = search.trim() ? listCustomers(tables, debts,
    { search, day, reminderDays: settings.reminder_days }).slice(0, 5) : [];
  return (
    <div className="mt">
      <SearchField value={search} onChange={setSearch} label={t('Mijozni qidirish: ism yoki telefon')} />
      {rows.length > 0 && (
        <div className="box2 mt">{rows.map((row) => <CustomerRow key={row.customer.id} row={row} />)}</div>
      )}
      {search.trim() && rows.length === 0 && (
        <p className="mut sm">
          {t('Mijoz topilmadi')}.{' '}
          <button className="lnk" onClick={() => nav.open('customerForm', { name: search })}>
            + {t('Yangi mijoz')}
          </button>
        </p>
      )}
    </div>
  );
}

/** Customers who must be reminded today. */
function TodayReminders() {
  const { t, nav } = useShop();
  const reminders = useReminders();
  return (
    <>
      <div className="hrow">
        <h2>
          {t('Bugun eslatish kerak')}{' '}
          {reminders.length > 0 && <span className="tag">{reminders.length}</span>}
        </h2>
        <button className="lnk" onClick={() => nav.open('reminders')}>{t('Kalendar')} →</button>
      </div>
      {reminders.length === 0 ? <p className="mut sm">{t("Bugun eslatadigan qarz yo'q.")}</p> : (
        <div className="box2 rems">
          {reminders.slice(0, SHOWN_REMINDERS).map((reminder) => (
            <ReminderRow key={`${reminder.customer.id}${reminder.plan?.id}`} reminder={reminder} />
          ))}
        </div>
      )}
      {reminders.length > SHOWN_REMINDERS && (
        <button className="lnk" onClick={() => nav.open('reminders')}>
          {t('Hammasi')} ({reminders.length}) →
        </button>
      )}
    </>
  );
}

/** Three customers with the biggest debts. */
function BiggestDebts() {
  const { t, nav, tables, debts, day, settings } = useShop();
  const rows = listCustomers(tables, debts, { day, reminderDays: settings.reminder_days })
    .filter((row) => row.debt > 0).slice(0, 3);
  if (rows.length === 0) return null;
  return (
    <>
      <div className="hrow">
        <h2>{t('Eng katta qarzdorlar')}</h2>
        <button className="lnk" onClick={() => nav.goTo('customers')}>{t('Hammasi')} →</button>
      </div>
      <div className="box2">{rows.map((row) => <CustomerRow key={row.customer.id} row={row} />)}</div>
    </>
  );
}

/** What the shop itself owes to suppliers. Only for the owner. */
function SupplierCard() {
  const { t, nav, tables } = useShop();
  const rows = supplierRows(tables);
  const debt = rows.reduce((sum, row) => sum + Math.max(0, row.debt), 0);
  return (
    <>
      <div className="books one mt">
        <button className={debt > 0 ? 'book su' : 'book su clear'} onClick={() => nav.goTo('suppliers')}>
          <span className="go" aria-hidden="true">→</span>
          <span className="bt"><Icon name="supplier" />{t("Ta'minotchilar daftari")}</span>
          <span className="bl">{t('Men qarzdorman')}</span>
          <span className="ba">{money(debt, t)}</span>
          <span className="bs">{rows.length} {t("ta'minotchi")}</span>
        </button>
      </div>
      <div className="qa">
        <button className="btn sup" onClick={() => nav.open('stockIn')}>+ {t('Mol keldi')}</button>
        <button className="btn sup" onClick={() => nav.open('supplierPayment')}>
          {t("Ta'minotchiga to'ladim")}
        </button>
      </div>
    </>
  );
}

/** Help for a new shop. It disappears after the first goods and customers. */
function FirstSteps() {
  const { t, nav, tables, isOwner } = useShop();
  const hasGoods = tables.items.size > 0;
  const hasPeople = tables.customers.size > 0;
  if (!isOwner || (hasGoods && hasPeople)) return null;
  return (
    <div className="tip">
      <b>{t('Boshlash uchun')}</b>
      <ol>
        <li>
          {hasGoods ? '✓ ' : ''}
          <button className="lnk" onClick={() => nav.open('goods')}>{t("Mollarni qo'shing")}</button>
        </li>
        <li>
          {hasPeople ? '✓ ' : ''}
          <button className="lnk" onClick={() => nav.open('credit')}>{t('Birinchi qarzni yozing')}</button>
        </li>
        <li><button className="lnk" onClick={() => nav.open('staffForm')}>{t("Sotuvchi qo'shing")}</button></li>
      </ol>
      <button className="btn sm gbtn" onClick={() => nav.open('guide')}>{t("Qo'llanmani ko'rish")}</button>
    </div>
  );
}

/** The page. */
export function Home() {
  const { t, nav, user, day, isOwner } = useShop();
  return (
    <>
      <div className="hello">
        <h1>{t('Assalomu alaykum')}, {user.name}</h1>
        <p>{t('Bugun')}, {dayName(day, t)}</p>
      </div>
      <FirstSteps />
      <div className="books one"><DebtCard /></div>
      <QuickSearch />
      <div className="qa v1">
        <button className="btn nasiya" onClick={() => nav.open('credit')}>
          <Icon name="plus" /><span>{t('Nasiya yozish')}</span>
        </button>
        <button className="btn" onClick={() => nav.open('paymentPicker')}>
          <Icon name="coin" /><span>{t("To'lov olish")}</span>
        </button>
      </div>
      <TodayReminders />
      <BiggestDebts />
      <h2 className="lower">{t('Savdo va kassa')}</h2>
      <DayBlock />
      <LowGoods />
      {isOwner ? <SupplierCard /> : (
        <div className="qa">
          <button className="btn sup" onClick={() => nav.open('stockIn')}>+ {t('Mol keldi')}</button>
          <button className="btn sup" onClick={() => nav.goTo('sale')}>{t('Savdo')}</button>
        </div>
      )}
    </>
  );
}
