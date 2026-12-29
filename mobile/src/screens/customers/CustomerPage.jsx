// One customer: debt, buttons, instalment plans and the whole history.
import { customerRow, hasRecords } from 'core/data/customers.js';
import { debtOf } from 'core/data/ledger.js';
import { listReminders } from 'core/data/reminders.js';
import { nowIso } from 'core/dates.js';
import { initials, money, phoneText } from 'core/texts/format.js';
import { reminderText, shopTitle } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { Icon } from '../../ui/icons.jsx';
import { mapLink } from '../../ui/PlaceField.jsx';
import { BackLink, ContactButtons, Empty, RATING_NAMES } from '../../ui/rows.jsx';
import { History } from './History.jsx';
import { PlanCards } from './PlanCards.jsx';
import { openLink } from '../../platform/links.js';
import { Tap } from '../../ui/Tap.jsx';

const RATING_CLASSES = { green: 'r1', yellow: 'r2', red: 'r3' };

/** Name, phone, note and guarantor. */
function Head({ customer }) {
  const { t, nav } = useShop();
  const guarantor = [customer.guarantor_name, phoneText(customer.guarantor_phone)]
    .filter(Boolean).join(', ');
  return (
    <view className="chead">
      <text className="av lg">{initials(customer.name)}</text>
      <view>
        <text className="h1">{customer.name}</text>
        <text className="mut">{[phoneText(customer.phone), customer.note].filter(Boolean).join(' · ')}</text>
        {guarantor && <text className="mut sm">{t('Kafil')}: {guarantor}</text>}
      </view>
      <Tap className="lnk" onTap={() => nav.open('customerForm', { id: customer.id })}>
        <text>{t('Tahrirlash')}</text>
      </Tap>
    </view>
  );
}

/** Payment habit, limit, group and place. Only for the shop. */
function Details({ customer, rating, debt }) {
  const { t, tables } = useShop();
  const group = tables.customer_groups.get(customer.group_id);
  return (
    <>
      {RATING_NAMES[rating] && (
        <text className="p rtl"><text className={`rtb ${RATING_CLASSES[rating]}`}>{t(RATING_NAMES[rating])}</text></text>
      )}
      {customer.debt_limit > 0 && (
        <view className="p mut sm">
          <text>{t('Qarz chegarasi')}: <text className="b">{money(customer.debt_limit, t)}</text></text>
          {debt > customer.debt_limit && <text className="coral"> · {t('oshib ketgan')}</text>}
        </view>
      )}
      {group && <text className="p mut sm">{t('Guruh')}: {group.name}</text>}
      {customer.latitude !== null && (
        <view className="locb">
          <Tap className="btn sm ghost" onTap={() => openLink(mapLink(customer))}>
            <text>{t("Xaritada ko'rish")}</text>
          </Tap>
        </view>
      )}
    </>
  );
}

/** Total debt and the debt in every branch. */
function DebtBox({ money: customerMoney }) {
  const { t, branches, branchName } = useShop();
  const { debt, overpaid } = customerMoney;
  return (
    <view className={debt > 0 ? 'debtbox' : 'debtbox clear'}>
      <text>{debt === 0 && overpaid > 0 ? t("Ortiqcha to'lagan") : t('Umumiy qarzi')}</text>
      <text className="b">{money(debt === 0 && overpaid > 0 ? overpaid : debt, t)}</text>
      {branches.length > 1 && (
        <view className="split">
          {[...customerMoney.branches].map(([branchId, branch]) => (
            <view key={branchId}><text>{branchName(branchId)}</text><text className="b">{money(branch.debt, t)}</text></view>
          ))}
        </view>
      )}
    </view>
  );
}

/**
 * The last buttons of the page: the archive and deleting. Only a customer added by mistake is deleted. One with
 * records is offered the archive, otherwise the whole history of money would disappear with them.
 */
function Removal({ customer, canDelete }) {
  const { t, nav, tables, act, show, isOwner } = useShop();
  const keepsRecords = hasRecords(tables, customer.id);
  const setArchived = (isArchived) => {
    const { id, name, phone, note, group_id: groupId, debt_limit: limit, latitude, longitude,
      guarantor_name: guarantor, guarantor_phone: guarantorPhone } = customer;
    return act('customer.save', { id, happened_at: nowIso(), name, phone, note, group_id: groupId,
      debt_limit: limit, latitude, longitude, guarantor_name: guarantor, guarantor_phone: guarantorPhone,
      is_archived: isArchived });
  };
  const toggleArchive = async () => {
    await setArchived(!customer.is_archived);
    show(customer.is_archived ? t('Arxivdan chiqarildi') : t('Arxivga olindi'));
  };
  const remove = () => nav.open('confirm', keepsRecords ? {
    question: t('Mijoz arxivga olinsinmi?'),
    note: t("Bu mijozning yozuvlari bor, shuning uchun u o'chirilmaydi: tarixi yo'qolib qolmasin. Arxivda u ro'yxatda ko'rinmaydi, yozuvlari saqlanadi."),
    work: () => setArchived(true), button: t('Arxivga olish'),
  } : {
    question: t("Mijoz o'chirilsinmi?"), note: t("Hali yozuv yo'q."),
    action: 'customer.delete', data: { id: customer.id }, steps: 2,
  });
  return (
    <view className="archbar">
      <Tap className="btn sm ghost" onTap={toggleArchive}>
        <text>{customer.is_archived ? t('Arxivdan chiqarish') : t('Arxivga olish')}</text>
      </Tap>
      {isOwner && canDelete && !(customer.is_archived && keepsRecords) && (
        <Tap className="lnk" onTap={remove}><text>{t("O'chirish")}</text></Tap>
      )}
    </view>
  );
}

/** The page. */
export function CustomerPage({ id }) {
  const { t, nav, tables, debts, day, settings, state, branch, branches } = useShop();
  const customer = tables.customers.get(id);
  if (!customer) return <><BackLink /><Empty title={t('Mijoz topilmadi')} /></>;
  const money_ = debtOf(debts, id);
  const { rating } = customerRow(customer, debts, { day, reminderDays: settings.reminder_days });
  const reminder = listReminders(tables, new Map([[id, money_]]), day, settings.reminder_days)[0];
  const text = money_.debt > 0 ? reminderText({ name: customer.name, amount: money_.debt,
    due: reminder?.due, shop: shopTitle(state.session.account, branch, branches),
    template: settings.sms_template }, t) : '';

  return (
    <>
      <BackLink label={t('Mijozlar daftari')} />
      <Head customer={customer} />
      {customer.is_archived && <text className="p"><text className="tag">{t('Arxivda')}</text></text>}
      <Details customer={customer} rating={rating} debt={money_.debt} />
      <ContactButtons name={customer.name} phone={customer.phone} text={text} />
      <DebtBox money={money_} />
      <view className="threebtn">
        <Tap className="btn" isOff={money_.debt === 0} onTap={() => nav.open('payment', { id })}>
          <text>{t("To'lov oldim")}</text>
        </Tap>
        <Tap className="btn nasiya" onTap={() => nav.open('credit', { customerId: id })}>
          <text>+ {t('Qarz yozish')}</text>
        </Tap>
        <Tap className="btn ghost" isOff={money_.debt === 0}
          onTap={() => nav.open('remind', { id, text })}><text>{t('Eslatish')}</text></Tap>
      </view>
      <Tap className="btn ghost stbtn" onTap={() => nav.open('statement', { id })}>
        <Icon name="book" /><text>{t('Hisob-varaq')}</text>
      </Tap>
      <view className="twobtn">
        <Tap className="btn ghost" onTap={() => nav.open('plan', { customerId: id })}>
          <text>+ {t("Bo'lib sotish")}</text>
        </Tap>
        <Tap className="btn ghost" onTap={() => nav.open('customerLink', { id })}>
          <text>{t('Mijoz sahifasi (QR)')}</text>
        </Tap>
      </view>
      <PlanCards customerId={id} />
      <text className="h2 mt">{t('Tarix')}</text>
      <History customerId={id} />
      <Removal customer={customer} canDelete={money_.debt === 0 && money_.overpaid === 0} />
    </>
  );
}
