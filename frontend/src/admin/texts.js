// Texts of the panel that are built from data: errors, reasons, the log and messages for owners.
import { localDay } from '../core/dates.js';
import { daysUntilStop } from '../core/rules/subscription.js';
import { errorText as commonError } from '../core/texts/errors.js';
import { dayName, money, phoneText } from '../core/texts/format.js';
import { createTranslator } from '../core/texts/translate.js';
import { asksPin, quietDays, stateOf } from './states.js';

/** The panel is only in Uzbek: nobody but the owner of the service and helpers use it. */
export const t = createTranslator('uz');

/** The shortest password. The server has the same number, contract/rights.json keeps them equal. */
export const MIN_PASSWORD = 8;

const ERRORS = {
  wrong_password: "Eski parol noto'g'ri.",
  login_taken: 'Bu login band.',
  main_admin_only: 'Buni faqat bosh administrator qila oladi.',
  own_access: "O'zingizning kirishingizni bu yerda o'zgartirib bo'lmaydi.",
  admin_not_found: 'Administrator topilmadi.',
  shop_not_found: "Do'kon topilmadi.",
  shop_deleted: "Do'kon o'chirilgan. Avval uni qaytaring.",
  owner_phone_taken: "Egasining telefon raqami bilan boshqa do'kon ochilgan. Avval o'sha do'konda raqamni almashtiring yoki uni o'chiring.",
  payment_not_found: "To'lov topilmadi.",
  payment_exists: "Bu to'lov avvalroq yozilgan ekan. Pastdagi tarixni tekshiring.",
  invite_not_found: 'Kod topilmadi.',
  invite_used: "Bu kod ishlatilgan, o'chirib bo'lmaydi.",
};

/** Text of an error of the server. */
export function errorText(error) {
  // An address that the server does not know: its program is older than this page.
  if (error.code === 'server' && [404, 405].includes(error.status)) {
    return t("Serverdagi dastur eski. Panel ishlashi uchun uni yangilang.");
  }
  return ERRORS[error.code] ? t(ERRORS[error.code]) : commonError(error, t);
}

/** Until when the shop is paid: "28-dekabr gacha", "4 kun o'tdi" or "Muddatsiz". */
export function untilText({ paid_until: until, days, state }) {
  if (!until) return t('Muddatsiz');
  if (state === 'grace' || state === 'read_only') return t("{days} kun o'tdi", { days });
  return t('{day} gacha', { day: dayName(until, t) });
}

/** The same with the date also for a subscription that has ended: "25-dekabr kuni tugagan". */
export function endText(subscription) {
  const { paid_until: until, state } = subscription;
  const isOver = state === 'grace' || state === 'read_only';
  return isOver ? t('{day} kuni tugagan', { day: dayName(until, t) }) : untilText(subscription);
}

/** Why the shop is in the list "to do today". */
export function reasonText(shop, day) {
  if (asksPin(shop)) return t("Egasi PIN'ini unutgan: qo'ng'iroq qilib, yangi PIN bering");
  const { days } = shop.subscription;
  switch (stateOf(shop)) {
    case 'ending': return days === 0 ? t('Obunasi bugun tugaydi') : t('Obunasi {days} kundan keyin tugaydi', { days });
    case 'grace': return t("{days} kun kechikdi, {left} kundan keyin yozolmay qoladi", { days, left: daysUntilStop(days) });
    case 'stopped': return t("{days} kun to'lamagan, hozir faqat o'qiy oladi", { days });
    default: return t("{days} kundan beri yangi yozuv yo'q", { days: quietDays(shop, day) });
  }
}

/** A moment in short: "bugun", "3 kun oldin" or "hali yo'q". */
export function agoText(time, day) {
  if (!time) return t("hali yo'q");
  const days = quietDays({ last_change_at: time }, day);
  return days <= 0 ? t('bugun') : t('{days} kun oldin', { days });
}

export const METHODS = { cash: 'Naqd', card: 'Karta', transfer: "O'tkazma", gift: "Sovg'a" };

const CHANGED = { name: "do'kon nomi", owner_name: 'egasining ismi', owner_phone: 'telefon raqami', paid_until: 'obuna muddati' };

/** The sum of a payment with its way: "150 000 so'm, naqd". Free months have no sum. */
export function sumText({ amount, method }) {
  if (method === 'gift') return t(METHODS.gift);
  return `${money(amount, t)}, ${t(METHODS[method]).toLowerCase()}`;
}

/** What an administrator did. The functions get the details of the line. */
const ACTIONS = {
  'shop.open': ({ trial_days: days }) => (days ? t("do'kon ochdi, {days} kun sinov", { days }) : t("do'kon ochdi, muddatsiz bepul")),
  'shop.edit': (details) => {
    const names = Object.keys(details).map((name) => t(CHANGED[name] ?? name)).join(', ');
    const until = 'paid_until' in details ? ` (${details.paid_until ? dayName(details.paid_until, t) : t('muddatsiz')})` : '';
    return `${t("o'zgartirdi")}: ${names}${until}`;
  },
  'shop.block': () => t('blokladi'),
  'shop.unblock': () => t('blokdan chiqardi'),
  'shop.delete': () => t("do'konni o'chirdi"),
  'shop.return': () => t("o'chirilgan do'konni qaytardi"),
  'shop.pin': () => t('egasiga yangi PIN berdi'),
  'shop.pin_refused': () => t("yangi PIN so'rovini yopdi"),
  'shop.logout': () => t('hamma telefonlardan chiqardi'),
  'payment.add': (payment) => `${t("{months} oylik to'lov yozdi", payment)}: ${sumText(payment)}`,
  'payment.cancel': ({ months, amount }) => `${t("{months} oylik to'lovni bekor qildi", { months })}: ${money(amount, t)}`,
  'invite.add': ({ code, note }) => `${t('taklif kodi yaratdi')}: ${code}${note ? `, ${note}` : ''}`,
  'invite.delete': ({ code, note }) => `${t("taklif kodini o'chirdi")}: ${code}${note ? `, ${note}` : ''}`,
  'admin.add': ({ login }) => `${t("administrator qo'shdi")}: ${login}`,
  'admin.close': ({ login }) => `${t('kirishini yopdi')}: ${login}`,
  'admin.open': ({ login }) => `${t('kirishini ochdi')}: ${login}`,
  'admin.password': ({ login }) => `${t('yangi parol berdi')}: ${login}`,
  'password.change': () => t("o'z parolini almashtirdi"),
};

/** One line of the log without the name of the person. */
export function actionText({ action, details }) {
  return ACTIONS[action]?.(details) ?? action;
}

// Messages for owners stay in the usual Latin letters: everybody reads them, and an SMS is shorter.

/** Reminds the owner to pay for the next months. */
export function reminderText(shop) {
  const { paid_until: until, state } = shop.subscription;
  const day = until ? dayName(until, (text) => text) : '';
  const about = state === 'grace' || state === 'read_only' ? `obunasi ${day} kuni tugagan` : `obunasi ${day} kuni tugaydi`;
  const start = `Assalomu alaykum, ${shop.owner_name}!`;
  if (!until) return `${start} «${shop.name}» do'koni bo'yicha yozyapman.`;
  return `${start} «${shop.name}» do'konining Dökonim ${about}. Davom etish uchun to'lov qilishingizni so'raymiz. Rahmat!`;
}

/** Tells the owner how to log in. */
export function loginText({ name, owner_name: owner, owner_phone: phone }, pin) {
  return `Assalomu alaykum, ${owner}! «${name}» do'koni uchun Dökonim ilovasiga kirish: telefon ${phoneText(phone)}, PIN ${pin}. Sayt: ${window.location.origin}`;
}

/** Sends a code to somebody who opens a shop without the administrator. */
export function inviteText(code) {
  return `Dökonim ilovasida do'kon ochish uchun taklif kodi: ${code}. Kirish sahifasida «Taklif kodim bor» tugmasini bosing. Sayt: ${window.location.origin}`;
}

/** Tells a new helper how to open the panel. */
export function helperText(login, password) {
  return `Dökonim boshqaruvi: ${window.location.origin}/admin. Login: ${login}, parol: ${password}. Kirgandan keyin parolni almashtiring.`;
}

/** Day of a moment for the lists: "28-dekabr". */
export const dayOf = (time) => dayName(localDay(time), t);
