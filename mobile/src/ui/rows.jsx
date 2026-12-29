// Rows and small blocks that many screens use: customer, reminder, contact buttons.
import { listReminders, wasRemindedToday } from 'core/data/reminders.js';
import { remember } from 'core/data/tables.js';
import { dayName, initials, money, number, phoneText } from 'core/texts/format.js';
import { reminderText, shopTitle } from 'core/texts/messages.js';
import { mark } from 'core/texts/translate.js';
import { nowIso } from 'core/dates.js';
import { callLink, openLink, telegramChat, telegramShare } from '../platform/links.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';
import { Tap, Words } from './Tap.jsx';

const RATINGS = { green: 'r1', yellow: 'r2', red: 'r3' };
export const RATING_NAMES = {
  green: mark("Vaqtida to'laydi"), yellow: mark("Ba'zan kechikadi"), red: mark("Ko'p kechikadi"),
};

/** Coloured point of the payment habit. The customer never sees it. */
export function RatingDot({ rating }) {
  const { t } = useShop();
  if (!RATINGS[rating]) return null;
  return <view className={`i ${`rt ${RATINGS[rating]}`}`} />;
}

/** A customer in a list: name, phone and debt. */
export function CustomerRow({ row, onClick }) {
  const { nav, t } = useShop();
  const { customer, debt, overpaid, rating } = row;
  const open = onClick ?? (() => nav.open('customer', { id: customer.id }));
  const about = [phoneText(customer.phone), customer.note].filter(Boolean).join(' · ');
  return (
    <Tap className="crow" onTap={open}>
      <text className="av">{initials(customer.name)}</text>
      <view>
        <view className="b n"><RatingDot rating={rating} /><text>{customer.name}</text></view>
        {about && <text className="small">{about}</text>}
      </view>
      {debt > 0 && <text className="b debt">{number(debt)}</text>}
      {debt === 0 && overpaid > 0 && <text className="b green">+{number(overpaid)}</text>}
      {debt === 0 && overpaid === 0 && <text className="zero">{t("Qarzi yo'q")}</text>}
    </Tap>
  );
}

/** Why this customer must be reminded. */
export function reminderReason({ status, days }, t) {
  if (status === 'late') return t('{days} kun kechikdi', { days });
  if (status === 'today') return t("Bugun to'lov kuni");
  if (status === 'tomorrow') return t("Ertaga to'lov muddati");
  return t("{days} kundan beri to'lanmagan", { days });
}

/** All reminders. The last answer is kept, because several parts of a page ask for it. */
export const remindersOf = remember(listReminders);

/** Reminders of the chosen branch that are not done today yet. */
export function useReminders() {
  const { tables, debts, day, settings, branch, branches } = useShop();
  const branchId = branches.length > 1 ? branch.id : null;
  return remindersOf(tables, debts, day, settings.reminder_days, branchId)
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
  const openTelegram = () => {
    openLink(telegramShare(text));
    markDone();
  };
  return (
    <view className="rem">
      <Tap className="remn" onTap={() => nav.open('customer', { id: customer.id })}>
        <text className="b">{customer.name}</text>
        <text className={`small ${status === 'late' ? 'coral' : ''}`}>{reminderReason(reminder, t)}</text>
      </Tap>
      <text className="b ra">{number(amount)}</text>
      <view className="remb">
        {customer.phone && (
          <Tap className="btn sm" onTap={() => nav.open('sms', { name: customer.name, phone: customer.phone, text, onSent: markDone })}>
            <Icon name="sms" /><text>SMS</text>
          </Tap>
        )}
        <Tap className="btn sm ghost" onTap={openTelegram}>
          <Icon name="telegram" /><text>Telegram</text>
        </Tap>
        <Tap className="btn sm ghost" onTap={markDone}><text>{t('Eslatildi')}</text></Tap>
      </view>
    </view>
  );
}

/** Buttons to call, write an SMS or open Telegram. */
export function ContactButtons({ name, phone, text }) {
  const { t, nav } = useShop();
  if (!phone) {
    return (
      <text className="p mut sm mt">
        {t("Qo'ng'iroq va xabar tugmalari chiqishi uchun telefon raqamini yozing.")}
      </text>
    );
  }
  return (
    <view className="cbtns">
      <Tap className="cb" onTap={() => openLink(callLink(phone))}><Icon name="phone" /><text>{t("Qo'ng'iroq")}</text></Tap>
      <Tap className="cb" onTap={() => nav.open('sms', { name, phone, text })}><Icon name="sms" /><text>SMS</text></Tap>
      <Tap className="cb" onTap={() => openLink(telegramChat(phone))}>
        <Icon name="telegram" /><text>Telegram</text>
      </Tap>
    </view>
  );
}

/** A dashed box shown when a list is empty. */
export function Empty({ title, children }) {
  return <view className="empty">{title && <text className="b">{title}</text>}<Words>{children}</Words></view>;
}

/** A number with its name, for example "Jami qarz". */
export function Kpi({ label, value, tone = '', note }) {
  return (
    <view className={`kpi ${tone}`}>
      <text>{label}</text><text className="b" text-maxline="1">{value}</text>{note && <text className="small">{note}</text>}
    </view>
  );
}

/** Title of a page with its buttons. */
export function PageHead({ title, children }) {
  return <view className="head"><text className="h1">{title}</text><view className="hbtns">{children}</view></view>;
}

/** "← Orqaga" at the top of a page that lies on another one. */
export function BackLink({ label }) {
  const { nav, t } = useShop();
  return <Tap className="back" onTap={() => nav.back()}><text>← {label ?? t('Orqaga')}</text></Tap>;
}

/** A row of a settings-like list with a small text and an arrow. */
export function MenuRow({ icon, title, text, onClick, end = '→' }) {
  return (
    <Tap className="irow" onTap={onClick}>
      <view className="inline">
        {icon && <view className="ic"><Icon name={icon} /></view>}
        <view><text className="b">{title}</text>{text && <text className="small">{text}</text>}</view>
      </view>
      <text className="mut">{end}</text>
    </Tap>
  );
}

export { dayName, money, number };
