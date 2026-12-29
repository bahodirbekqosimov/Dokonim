// One customer: debt, buttons, instalment plans and the whole history.
import { customerRow, hasRecords } from '../../core/data/customers.js';
import { debtOf } from '../../core/data/ledger.js';
import { listReminders } from '../../core/data/reminders.js';
import { nowIso } from '../../core/dates.js';
import { initials, money, phoneText } from '../../core/texts/format.js';
import { reminderText, shopTitle } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { Icon } from '../../ui/icons.jsx';
import { mapLink } from '../../ui/PlaceField.jsx';
import { BackLink, ContactButtons, Empty, RATING_NAMES } from '../../ui/rows.jsx';
import { History } from './History.jsx';
import { PlanCards } from './PlanCards.jsx';

const RATING_CLASSES = { green: 'r1', yellow: 'r2', red: 'r3' };

/** Name, phone, note and guarantor. */
function Head({ customer }) {
  const { t, nav } = useShop();
  const guarantor = [customer.guarantor_name, phoneText(customer.guarantor_phone)]
    .filter(Boolean).join(', ');
  return (
    <div className="chead">
      <span className="av lg">{initials(customer.name)}</span>
      <div>
        <h1>{customer.name}</h1>
        <div className="mut">{[phoneText(customer.phone), customer.note].filter(Boolean).join(' · ')}</div>
        {guarantor && <div className="mut sm">{t('Kafil')}: {guarantor}</div>}
      </div>
      <button className="lnk" onClick={() => nav.open('customerForm', { id: customer.id })}>
        {t('Tahrirlash')}
      </button>
    </div>
  );
}

/** Payment habit, limit, group and place. Only for the shop. */
function Details({ customer, rating, debt }) {
  const { t, tables } = useShop();
  const group = tables.customer_groups.get(customer.group_id);
  return (
    <>
      {RATING_NAMES[rating] && (
        <p className="rtl"><span className={`rtb ${RATING_CLASSES[rating]}`}>{t(RATING_NAMES[rating])}</span></p>
      )}
      {customer.debt_limit > 0 && (
        <p className="mut sm">
          {t('Qarz chegarasi')}: <b>{money(customer.debt_limit, t)}</b>
          {debt > customer.debt_limit && <span className="coral"> · {t('oshib ketgan')}</span>}
        </p>
      )}
      {group && <p className="mut sm">{t('Guruh')}: {group.name}</p>}
      {customer.latitude !== null && (
        <div className="locb">
          <a className="btn sm ghost" href={mapLink(customer)} target="_blank" rel="noopener noreferrer">
            {t("Xaritada ko'rish")}
          </a>
        </div>
      )}
    </>
  );
}

/** Total debt and the debt in every branch. */
function DebtBox({ money: customerMoney }) {
  const { t, branches, branchName } = useShop();
  const { debt, overpaid } = customerMoney;
  return (
    <div className={debt > 0 ? 'debtbox' : 'debtbox clear'}>
      <span>{debt === 0 && overpaid > 0 ? t("Ortiqcha to'lagan") : t('Umumiy qarzi')}</span>
      <b>{money(debt === 0 && overpaid > 0 ? overpaid : debt, t)}</b>
      {branches.length > 1 && (
        <div className="split">
          {[...customerMoney.branches].map(([branchId, branch]) => (
            <div key={branchId}><span>{branchName(branchId)}</span><b>{money(branch.debt, t)}</b></div>
          ))}
        </div>
      )}
    </div>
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
    <div className="archbar">
      <button className="btn sm ghost" onClick={toggleArchive}>
        {customer.is_archived ? t('Arxivdan chiqarish') : t('Arxivga olish')}
      </button>
      {isOwner && canDelete && !(customer.is_archived && keepsRecords) && (
        <button className="lnk" onClick={remove}>{t("O'chirish")}</button>
      )}
    </div>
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
      {customer.is_archived && <p><span className="tag">{t('Arxivda')}</span></p>}
      <Details customer={customer} rating={rating} debt={money_.debt} />
      <ContactButtons phone={customer.phone} text={text} />
      <DebtBox money={money_} />
      <div className="threebtn">
        <button className="btn" disabled={money_.debt === 0} onClick={() => nav.open('payment', { id })}>
          {t("To'lov oldim")}
        </button>
        <button className="btn nasiya" onClick={() => nav.open('credit', { customerId: id })}>
          + {t('Qarz yozish')}
        </button>
        <button className="btn ghost" disabled={money_.debt === 0}
          onClick={() => nav.open('remind', { id, text })}>{t('Eslatish')}</button>
      </div>
      <button className="btn ghost stbtn" onClick={() => nav.open('statement', { id })}>
        <Icon name="book" /><span>{t('Hisob-varaq')}</span>
      </button>
      <div className="twobtn">
        <button className="btn ghost" onClick={() => nav.open('plan', { customerId: id })}>
          + {t("Bo'lib sotish")}
        </button>
        <button className="btn ghost" onClick={() => nav.open('customerLink', { id })}>
          {t('Mijoz sahifasi (QR)')}
        </button>
      </div>
      <PlanCards customerId={id} />
      <h2 className="mt">{t('Tarix')}</h2>
      <History customerId={id} />
      <Removal customer={customer} canDelete={money_.debt === 0 && money_.overpaid === 0} />
    </>
  );
}
