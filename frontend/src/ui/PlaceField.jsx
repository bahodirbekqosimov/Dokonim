// Where a customer lives: a point on the map.
import { useState } from 'react';
import { useShop } from './context.jsx';
import { Field } from './fields.jsx';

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

/** The field with a button that asks the phone where it is now. */
export function PlaceField({ value, onChange }) {
  const { t } = useShop();
  const [status, setStatus] = useState('');
  const useHere = () => {
    setStatus(t('Joy aniqlanmoqda…'));
    navigator.geolocation?.getCurrentPosition(({ coords }) => {
      onChange(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
      setStatus('');
    }, () => setStatus(t("Joyni aniqlab bo'lmadi. Telefon sozlamasida ruxsat bering.")),
    { enableHighAccuracy: true, timeout: 15000 });
  };
  return (
    <>
      <Field label={t('Manzil (xarita nuqtasi)')} value={value} onChange={onChange}
        placeholder={t('Xarita havolasi yoki 40.38, 71.78')} />
      <button type="button" className="lnk" onClick={useHere}>{t('Hozirgi joyimni olish')}</button>
      {status && <p className="mut sm">{status}</p>}
    </>
  );
}
