// Days as "2026-12-28" texts in the shop's time zone. Tashkent is always 5 hours ahead of UTC.
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const ZONE = 5 * HOUR;

/** The shop's calendar day of a moment (a Date, a number or an ISO text). */
export function localDay(time) {
  return new Date(new Date(time).getTime() + ZONE).toISOString().slice(0, 10);
}

/** Hours and minutes of a moment in the shop's time zone, for example "09:05". */
export function localTime(time) {
  return new Date(new Date(time).getTime() + ZONE).toISOString().slice(11, 16);
}

/** Today in the shop. */
export function today() {
  return localDay(Date.now());
}

/** This moment as the server expects it. */
export function nowIso() {
  return new Date().toISOString();
}

/** The day some days later (or earlier, if the number is negative). */
export function addDays(day, count) {
  return new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
}

/** How many days passed from the first day to the second one. */
export function daysBetween(first, second) {
  return Math.round((Date.parse(second) - Date.parse(first)) / DAY);
}

/** Splits a day into numbers. The month is from 1 to 12. */
export function dayParts(day) {
  const [year, month, date] = day.split('-').map(Number);
  return { year, month, date };
}

/** Builds a day from numbers. */
export function makeDay(year, month, date) {
  return `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
}

/** How many days a month has. */
export function monthLength(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Same day some months later. Short months use their last day. */
export function addMonths(day, count) {
  const { year, month, date } = dayParts(day);
  const index = year * 12 + month - 1 + count;
  const newYear = Math.floor(index / 12);
  const newMonth = (index % 12) + 1;
  return makeDay(newYear, newMonth, Math.min(date, monthLength(newYear, newMonth)));
}
