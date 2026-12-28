// Where a customer lives: a point on the map.
import { useState } from '@lynx-js/react';
import { findPlace } from '../platform/device.js';
import { useShop } from './context.jsx';
import { Field } from './fields.jsx';
import { Tap } from './Tap.jsx';

/** Coordinates of a customer as a text for the field. */
export function placeText(customer) {
  return customer?.latitude ? `${customer.latitude}, ${customer.longitude}` : '';
}

/** Reads "40.38, 71.78" or a map link. Returns null for an empty text, undefined for a wrong one. */
export function readPlace(text) {
  if (!text.trim()) return null;
  const parts = /(-?\d{1,2}\.\d+)\s*(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i.exec(text);
  if (!parts) return undefined;
  const [latitude, longitude] = [Number(parts[1]), Number(parts[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : undefined;
}

/** Link that opens a point in the map app. */
export const mapLink = ({ latitude, longitude }) =>
  `https://www.google.com/maps?q=${latitude},${longitude}`;

/** The field for a map link, with a button that asks the phone where it is now. */
export function PlaceField({ value, onChange }) {
  const { t } = useShop();
  const [status, setStatus] = useState('');
  const useHere = async () => {
    setStatus(t('Joy aniqlanmoqda…'));
    const place = await findPlace();
    if (place) onChange(place);
    setStatus(place ? '' : t("Joyni aniqlab bo'lmadi. Telefon sozlamasida ruxsat bering."));
  };
  return (
    <>
      <Field label={t('Manzil (xarita nuqtasi)')} value={value} onChange={onChange}
        placeholder={t('Xarita havolasi yoki 40.38, 71.78')} />
      <Tap className="lnk" onTap={useHere}><text>{t('Hozirgi joyimni olish')}</text></Tap>
      {status && <text className="p mut sm">{status}</text>}
    </>
  );
}
