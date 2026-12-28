// Correcting a shop: a wrong phone number, a new name, or the end of the subscription.
import { useState } from 'react';
import { phoneText, readPhone } from '../core/texts/format.js';
import { Field, PhoneField, Toggle } from '../ui/fields.jsx';
import { usePanel, useWork } from './panel.jsx';
import { Dialog } from './parts.jsx';
import { t } from './texts.js';

/** The window. Only the changed fields are sent, so the log shows exactly what was corrected. */
export function EditShop({ shop, onClose, onChanged }) {
  const { api, show } = usePanel();
  const { isBusy, error, setError, run } = useWork();
  const until = shop.subscription.paid_until;
  const [name, setName] = useState(shop.name);
  const [owner, setOwner] = useState(shop.owner_name);
  const [phone, setPhone] = useState(phoneText(shop.owner_phone));
  const [isFree, setFree] = useState(!until);
  const [day, setDay] = useState(until ?? '');

  const save = (event) => {
    event.preventDefault();
    const fields = { name: name.trim(), owner_name: owner.trim(), owner_phone: readPhone(phone), paid_until: isFree ? null : day };
    if (fields.name.length < 2) return setError(t("Do'kon nomini yozing."));
    if (fields.owner_name.length < 2) return setError(t('Egasining ismini yozing.'));
    if (!fields.owner_phone) return setError(t('Telefon raqamini yozing.'));
    if (!isFree && !day) return setError(t('Obuna qaysi kungacha ekanini tanlang.'));
    const before = { name: shop.name, owner_name: shop.owner_name, owner_phone: shop.owner_phone, paid_until: until };
    const changed = Object.fromEntries(Object.entries(fields).filter(([field, value]) => value !== before[field]));
    if (Object.keys(changed).length === 0) return onClose();
    return run(async () => {
      await api.patch(`/admin/shops/${shop.id}`, changed);
      show(t('Saqlandi'));
      onChanged();
      onClose();
    });
  };

  return (
    <Dialog title={t("Do'kon ma'lumotlarini tuzatish")} onClose={onClose}>
      <form onSubmit={save}>
        <Field label={t("Do'kon nomi")} value={name} onChange={setName} maxLength={80} />
        <Field label={t('Egasining ismi')} value={owner} onChange={setOwner} maxLength={60} />
        <PhoneField label={t('Egasining telefoni (shu raqam bilan kiradi)')} value={phone} onChange={setPhone} />
        <Toggle label={t('Muddatsiz bepul')} value={isFree} onChange={setFree} />
        {!isFree && <Field label={t('Obunaning oxirgi kuni')} type="date" value={day} onChange={setDay} />}
        <p className="mut sm">{t("Pul olgan bo'lsangiz, muddatni bu yerda emas, «To'lov yozish» orqali uzaytiring: shunda tushum ham hisobga olinadi.")}</p>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="a-buttons">
          <button type="button" className="btn ghost" onClick={onClose}>{t('Bekor qilish')}</button>
          <button className="btn" disabled={isBusy}>{t('Saqlash')}</button>
        </div>
      </form>
    </Dialog>
  );
}
