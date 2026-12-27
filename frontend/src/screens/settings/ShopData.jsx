// Trying the app with sample records, and starting again with an empty shop.
import { useState } from 'react';
import { addSample } from '../../core/sample.js';
import { activeRows } from '../../core/data/tables.js';
import { useShop } from '../../ui/context.jsx';
import { Field } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** The sample can be added only to an empty shop, so it never mixes with real debts. */
export function ShopData() {
  const { app, t, nav, tables, branch, show } = useShop();
  const [isBusy, setBusy] = useState(false);
  const isEmpty = activeRows(tables, 'customers').length === 0 && activeRows(tables, 'sales').length === 0;
  const fill = async () => {
    setBusy(true);
    await addSample(app, branch, t);
    setBusy(false);
    show(t("Namuna qo'shildi"));
    nav.goTo('home');
  };
  return (
    <section className="set">
      <h2>{t("Do'kon ma'lumotlari")}</h2>
      {isEmpty ? (
        <>
          <p className="mut sm">{t("Ilovani sinab ko'rish uchun to'qima mijoz va savdolar qo'shiladi. Keyin hammasini o'chirib, noldan boshlaysiz.")}</p>
          <button className="btn ghost" disabled={isBusy} onClick={fill}>{t("Namuna yozuvlar qo'shish")}</button>
        </>
      ) : (
        <button className="btn danger mt" onClick={() => nav.open('wipe')}>
          {t("Hamma yozuvni o'chirib, noldan boshlash")}
        </button>
      )}
    </section>
  );
}

/** Asks for the PIN before everything is cleared. The server keeps a backup. */
export function WipeSheet() {
  const { app, t, nav, show } = useShop();
  const { values, set, error, isBusy, submit } = useForm({ pin: '' });
  const wipe = async () => {
    await app.api.post('/shop/wipe', { pin: values.pin }, { timeout: 60000 });
    await app.syncNow();
    show(t("Do'kon bo'shatildi"));
    nav.goTo('home');
  };
  return (
    <Sheet title={t("Hamma yozuv o'chirilsinmi?")}>
      <p>{t("Mijozlar, qarzlar, savdolar va mollar ro'yxatdan yo'qoladi. Do'kon, sotuvchilar va sozlamalar qoladi. O'chirishdan oldin serverda zaxira nusxa olinadi.")}</p>
      <Field label={t('PIN kod')} type="password" inputMode="numeric" value={values.pin}
        onChange={(pin) => set.pin(pin.replace(/\D/g, '').slice(0, 4))} data-focus />
      <ErrorText>{error}</ErrorText>
      <div className="twobtn">
        <button className="btn ghost" onClick={() => nav.back()}>{t("Yo'q")}</button>
        <button className="btn nasiya" disabled={isBusy || values.pin.length < 4} onClick={() => submit(wipe)}>
          {isBusy ? t('Kutib turing…') : t("O'chirish")}
        </button>
      </div>
    </Sheet>
  );
}
