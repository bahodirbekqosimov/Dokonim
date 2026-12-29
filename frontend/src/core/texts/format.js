// How numbers, sums, days and phone numbers look on the screen.
import { addDays, dayParts, localDay, localTime, today } from '../dates.js';
import { mark } from './translate.js';

const SPACE = '\u00a0'; // does not break the line inside a number

export const MONTHS = [
  mark('yanvar'), mark('fevral'), mark('mart'), mark('aprel'), mark('may'), mark('iyun'),
  mark('iyul'), mark('avgust'), mark('sentyabr'), mark('oktyabr'), mark('noyabr'), mark('dekabr'),
];

/** 1234567 -> "1 234 567". */
export function number(value) {
  const digits = String(Math.abs(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, SPACE);
  return value < 0 ? `−${digits}` : digits;
}

/** 1234567 -> "1 234 567 so'm" in the chosen language. */
export function money(value, t) {
  return `${number(value)}${SPACE}${t("so'm")}`;
}

/** 2.5 -> "2,5". Whole numbers have no comma. */
export function quantity(value) {
  return String(Math.round(value * 1000) / 1000).replace('.', ',');
}

/** Number written by a person: "1 200,5" -> 1200.5. Anything else is 0. */
export function readNumber(text) {
  const value = Number.parseFloat(String(text ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : 0;
}

/** "2026-12-28" -> "28-dekabr 2026". For texts that somebody reads later, maybe next year. */
export function fullDay(day, t) {
  const { year, month, date } = dayParts(day);
  return `${date}-${t(MONTHS[month - 1])} ${year}`;
}

/** "2026-12-28" -> "28-dekabr". The year is added when it is not this year. */
export function dayName(day, t) {
  const { year, month, date } = dayParts(day);
  return year === dayParts(today()).year ? `${date}-${t(MONTHS[month - 1])}` : fullDay(day, t);
}

/** "Bugun", "Kecha" or the date. */
export function dayLabel(day, t) {
  if (day === today()) return t('Bugun');
  if (day === addDays(today(), -1)) return t('Kecha');
  return dayName(day, t);
}

/** Day and time of a record on the screen: "Bugun, 14:05". */
export function momentLabel(time, t) {
  return `${dayLabel(localDay(time), t)}, ${localTime(time)}`;
}

/** Day and time in a receipt: "28-dekabr 2026, 14:05". The customer may read it tomorrow. */
export function fullMoment(time, t) {
  return `${fullDay(localDay(time), t)}, ${localTime(time)}`;
}

/** Short date for tables: "28.12". */
export function shortDay(day) {
  return `${day.slice(8, 10)}.${day.slice(5, 7)}`;
}

/** Phone number for reading: "998901234567" -> "+998 90 123 45 67". */
export function phoneText(phone) {
  const parts = /^(998)(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(phone ?? '');
  if (parts) return `+${parts.slice(1).join(' ')}`;
  return phone ? `+${phone}` : '';
}

/** Digits of a written phone number with the country code, or an empty text if it is wrong. */
export function readPhone(text) {
  const digits = String(text ?? '').replace(/\D/g, '');
  const full = digits.length === 9 ? `998${digits}` : digits;
  return full.length >= 11 && full.length <= 15 ? full : '';
}

/** First letters of a name for the round picture: "Anvar Karimov" -> "AK". */
export function initials(name) {
  const words = name.trim().split(/\s+/);
  return words.slice(0, 2).map((word) => [...word][0]?.toUpperCase() ?? '').join('');
}

/** Time of a record: "14:05". */
export const localTimeOf = localTime;
