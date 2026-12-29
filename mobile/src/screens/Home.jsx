// The home screen: total debt, quick buttons, today's reminders and the main numbers of the day.
import { useState } from '@lynx-js/react';
import { customerTotals, listCustomers } from 'core/data/customers.js';
import { countPeople } from 'core/data/reminders.js';
import { supplierRows } from 'core/data/suppliers.js';
import { dayName, money, number } from 'core/texts/format.js';
import { useShop } from '../ui/context.jsx';
import { SearchField } from '../ui/fields.jsx';
import { Icon } from '../ui/icons.jsx';
import { CustomerRow, ReminderRow, remindersOf, useReminders } from '../ui/rows.jsx';
import { DayBlock, LowGoods } from './HomeDay.jsx';
import { Tap } from '../ui/Tap.jsx';

const SHOWN_REMINDERS = 4;

/** One number inside the green card. */
function Count({ label, value, tone = '' }) {
  return <view className={`count ${tone}`}><text>{label}</text><text className="b">{value}</text></view>;
}

/** The big green card with the total debt. */
function DebtCard() {
  const { t, nav, tables, debts, day, settings, branch, branches } = useShop();
  const isMany = branches.length > 1;
  const branchId = isMany ? branch.id : null;
  const here = customerTotals(tables, debts, branchId);
  const all = customerTotals(tables, debts);
  const reminders = remindersOf(tables, debts, day, settings.reminder_days, branchId);
  const late = countPeople(reminders, 'late');
  return (
    <Tap className="book cu hero" onTap={() => nav.goTo('customers')}>
      <text className="go">→</text>
      <view className="bt"><Icon name="book" /><text>{t('Mijozlar daftari')}</text></view>
      <text className="bl">{t('Jami qarz')}</text>
      <text className="ba">{money(here.debt, t)}</text>
      {isMany && <text className="bs">{t("Hamma do'konlar")}: {number(all.debt)}</text>}
      <view className="counts">
        <Count label={t('Qarzdorlar')} value={here.debtors} />
        <Count label={t("Muddati o'tgan")} value={late} tone={late > 0 ? 'bad' : ''} />
        <Count label={t("Bugun to'lashi kerak")} value={countPeople(reminders, 'today')} />
      </view>
    </Tap>
  );
}

/** Search for a customer right on the home screen. */
function QuickSearch() {
  const { t, nav, tables, debts, day, settings } = useShop();
  const [search, setSearch] = useState('');
  const rows = search.trim() ? listCustomers(tables, debts,
    { search, day, reminderDays: settings.reminder_days }).slice(0, 5) : [];
  return (
    <view className="mt">
      <SearchField value={search} onChange={setSearch} label={t('Mijozni qidirish: ism yoki telefon')} />
      {rows.length > 0 && (
        <view className="box2 mt">{rows.map((row) => <CustomerRow key={row.customer.id} row={row} />)}</view>
      )}
      {search.trim() && rows.length === 0 && (
        <view className="p mut sm">
          <text>{t('Mijoz topilmadi')}.{' '}</text>
          <Tap className="lnk" onTap={() => nav.open('customerForm', { name: search })}>
            <text>+ {t('Yangi mijoz')}</text>
          </Tap>
        </view>
      )}
    </view>
  );
}

/** Customers who must be reminded today. */
function TodayReminders() {
  const { t, nav } = useShop();
  const reminders = useReminders();
  return (
    <>
      <view className="hrow">
        <view className="h2">
          <text>{t('Bugun eslatish kerak')}{' '}</text>
          {reminders.length > 0 && <text className="tag">{reminders.length}</text>}
        </view>
        <Tap className="lnk" onTap={() => nav.open('reminders')}><text>{t('Kalendar')} →</text></Tap>
      </view>
      {reminders.length === 0 ? <text className="p mut sm">{t("Bugun eslatadigan qarz yo'q.")}</text> : (
        <view className="box2 rems">
          {reminders.slice(0, SHOWN_REMINDERS).map((reminder) => (
            <ReminderRow key={`${reminder.customer.id}${reminder.plan?.id}`} reminder={reminder} />
          ))}
        </view>
      )}
      {reminders.length > SHOWN_REMINDERS && (
        <Tap className="lnk" onTap={() => nav.open('reminders')}>
          <text>{t('Hammasi')} ({reminders.length}) →</text>
        </Tap>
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
      <view className="hrow">
        <text className="h2">{t('Eng katta qarzdorlar')}</text>
        <Tap className="lnk" onTap={() => nav.goTo('customers')}><text>{t('Hammasi')} →</text></Tap>
      </view>
      <view className="box2">{rows.map((row) => <CustomerRow key={row.customer.id} row={row} />)}</view>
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
      <view className="books one mt">
        <Tap className={debt > 0 ? 'book su' : 'book su clear'} onTap={() => nav.goTo('suppliers')}>
          <text className="go">→</text>
          <view className="bt"><Icon name="supplier" /><text>{t("Ta'minotchilar daftari")}</text></view>
          <text className="bl">{t('Men qarzdorman')}</text>
          <text className="ba">{money(debt, t)}</text>
          <text className="bs">{rows.length} {t("ta'minotchi")}</text>
        </Tap>
      </view>
      <view className="qa">
        <Tap className="btn sup" onTap={() => nav.open('stockIn')}><text>+ {t('Mol keldi')}</text></Tap>
        <Tap className="btn sup" onTap={() => nav.open('supplierPayment')}>
          <text>{t("Ta'minotchiga to'ladim")}</text>
        </Tap>
      </view>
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
    <view className="tip">
      <text className="b">{t('Boshlash uchun')}</text>
      <view className="ol">
        <view className="li">
          <text>{hasGoods ? '✓ ' : ''}</text>
          <Tap className="lnk" onTap={() => nav.open('goods')}><text>{t("Mollarni qo'shing")}</text></Tap>
        </view>
        <view className="li">
          <text>{hasPeople ? '✓ ' : ''}</text>
          <Tap className="lnk" onTap={() => nav.open('credit')}><text>{t('Birinchi qarzni yozing')}</text></Tap>
        </view>
        <view className="li"><Tap className="lnk" onTap={() => nav.open('staffForm')}><text>{t("Sotuvchi qo'shing")}</text></Tap></view>
      </view>
      <Tap className="btn sm gbtn" onTap={() => nav.open('guide')}><text>{t("Qo'llanmani ko'rish")}</text></Tap>
    </view>
  );
}

/** The page. */
export function Home() {
  const { t, nav, user, day, isOwner } = useShop();
  return (
    <>
      <view className="hello">
        <text className="h1">{t('Assalomu alaykum')}, {user.name}</text>
        <text className="p">{t('Bugun')}, {dayName(day, t)}</text>
      </view>
      <FirstSteps />
      <view className="books one"><DebtCard /></view>
      <QuickSearch />
      <view className="qa v1">
        <Tap className="btn nasiya" onTap={() => nav.open('credit')}>
          <Icon name="plus" /><text>{t('Nasiya yozish')}</text>
        </Tap>
        <Tap className="btn" onTap={() => nav.open('paymentPicker')}>
          <Icon name="coin" /><text>{t("To'lov olish")}</text>
        </Tap>
      </view>
      <TodayReminders />
      <BiggestDebts />
      <text className="h2 lower">{t('Savdo va kassa')}</text>
      <DayBlock />
      <LowGoods />
      {isOwner ? <SupplierCard /> : (
        <view className="qa">
          <Tap className="btn sup" onTap={() => nav.open('stockIn')}><text>+ {t('Mol keldi')}</text></Tap>
          <Tap className="btn sup" onTap={() => nav.goTo('sale')}><text>{t('Savdo')}</text></Tap>
        </view>
      )}
    </>
  );
}
