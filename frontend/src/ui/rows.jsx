// Rows and small blocks that many screens use: customer, reminder, contact buttons.
import { listReminders, wasRemindedToday } from '../core/data/reminders.js';
import { dayName, initials, money, number, phoneText } from '../core/texts/format.js';
import { reminderText, shopTitle } from '../core/texts/messages.js';
import { mark } from '../core/texts/translate.js';
import { nowIso } from '../core/dates.js';
import { callLink, smsLink, telegramChat, telegramShare } from '../platform/share.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';

const RATINGS = { green: 'r1', yellow: 'r2', red: 'r3' };
export const RATING_NAMES = {
  green: mark("Vaqtida to'laydi"), yellow: mark("Ba'zan kechikadi"), red: mark("Ko'p kechikadi"),
};

/** Coloured point of the payment habit. The customer never sees it. */
export function RatingDot({ rating }) {
  const { t } = useShop();
  if (!RATINGS[rating]) return null;
  return <i className={`rt ${RATINGS[rating]}`} title={t(RATING_NAMES[rating])} />;
}

/** A customer in a list: name, phone and debt. */
export function CustomerRow({ row, onClick }) {
  const { nav, t } = useShop();
  const { customer, debt, overpaid, rating } = row;
  const open = onClick ?? (() => nav.open('customer', { id: customer.id }));
  const about = [phoneText(customer.phone), customer.note].filter(Boolean).join(' · ');
  return (
    <button className="crow" onClick={open}>
      <span className="av">{initials(customer.name)}</span>
      <span>
        <b className="n"><RatingDot rating={rating} />{customer.name}</b>
        {about && <small>{about}</small>}
      </span>
      {debt > 0 && <b className="debt">{number(debt)}</b>}
      {debt === 0 && overpaid > 0 && <b className="green">+{number(overpaid)}</b>}
      {debt === 0 && overpaid === 0 && <span className="zero">{t("Qarzi yo'q")}</span>}
    </button>
  );
}

/** Why this customer must be reminded. */
export function reminderReason({ status, days }, t) {
  if (status === 'late') return t('{days} kun kechikdi', { days });
  if (status === 'today') return t("Bugun to'lov kuni");
  if (status === 'tomorrow') return t("Ertaga to'lov muddati");
  return t("{days} kundan beri to'lanmagan", { days });
}

/** Reminders of the chosen branch that are not done today yet. */
export function useReminders() {
  const { tables, debts, day, settings, branch, branches } = useShop();
  const branchId = branches.length > 1 ? branch.id : null;
  return listReminders(tables, debts, day, settings.reminder_days, branchId)
    .filter((reminder) => !wasRemindedToday(reminder.customer, day));
}

/** A customer to remind, with ready SMS and Telegram messages. */
export function ReminderRow({ reminder }) {
  const { nav, t, act, state, settings, branch, branches } = useShop();
  const { customer, amount, due, status } = reminder;
  const text = reminderText({ name: customer.name, amount, due, template: settings.sms_template,
    shop: shopTitle(state.session.account, branch, branches) }, t);
  const markDone = () =>
    act('customer.reminded', { id: customer.id, happened_at: nowIso() });
  return (
    <div className="rem">
      <button className="remn" onClick={() => nav.open('customer', { id: customer.id })}>
        <b>{customer.name}</b>
        <small className={status === 'late' ? 'coral' : ''}>{reminderReason(reminder, t)}</small>
      </button>
      <b className="ra">{number(amount)}</b>
      <div className="remb">
        {customer.phone && (
          <a className="btn sm" href={smsLink(customer.phone, text)} onClick={markDone}>
            <Icon name="sms" /><span>SMS</span>
          </a>
        )}
        <a className="btn sm ghost" href={telegramShare(text)} target="_blank" rel="noopener noreferrer"
          onClick={markDone}><Icon name="telegram" /><span>Telegram</span></a>
        <button className="btn sm ghost" onClick={markDone}>{t('Eslatildi')}</button>
      </div>
    </div>
  );
}

/** Buttons to call, write an SMS or open Telegram. */
export function ContactButtons({ phone, text }) {
  const { t } = useShop();
  if (!phone) {
    return (
      <p className="mut sm mt">
        {t("Qo'ng'iroq va xabar tugmalari chiqishi uchun telefon raqamini yozing.")}
      </p>
    );
  }
  return (
    <div className="cbtns">
      <a className="cb" href={callLink(phone)}><Icon name="phone" /><span>{t("Qo'ng'iroq")}</span></a>
      <a className="cb" href={smsLink(phone, text)}><Icon name="sms" /><span>SMS</span></a>
      <a className="cb" href={telegramChat(phone)} target="_blank" rel="noopener noreferrer">
        <Icon name="telegram" /><span>Telegram</span>
      </a>
    </div>
  );
}

/** A dashed box shown when a list is empty. */
export function Empty({ title, children }) {
  return <div className="empty">{title && <b>{title}</b>}{children}</div>;
}

/** A number with its name, for example "Jami qarz". */
export function Kpi({ label, value, tone = '', note }) {
  return (
    <div className={`kpi ${tone}`}>
      <span>{label}</span><b>{value}</b>{note && <small>{note}</small>}
    </div>
  );
}

/** Title of a page with its buttons. */
export function PageHead({ title, children }) {
  return <div className="head"><h1>{title}</h1><div className="hbtns">{children}</div></div>;
}

/** "← Orqaga" at the top of a page that lies on another one. */
export function BackLink({ label }) {
  const { nav, t } = useShop();
  return <button className="back" onClick={() => nav.back()}>← {label ?? t('Orqaga')}</button>;
}

/** A row of a settings-like list with a small text and an arrow. */
export function MenuRow({ icon, title, text, onClick, end = '→' }) {
  return (
    <button className="irow" onClick={onClick}>
      <span className="inline">
        {icon && <span className="ic"><Icon name={icon} /></span>}
        <span><b>{title}</b>{text && <small>{text}</small>}</span>
      </span>
      <span className="mut">{end}</span>
    </button>
  );
}

export { dayName, money, number };
