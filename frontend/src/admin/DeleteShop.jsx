// Deleting a shop and bringing it back. Only the main administrator can do both.
import { useState } from 'react';
import { momentLabel } from '../core/texts/format.js';
import { searchKey } from '../core/texts/search.js';
import { Field } from '../ui/fields.jsx';
import { usePanel, useWork } from './panel.jsx';
import { Dialog } from './parts.jsx';
import { t } from './texts.js';

/** Asks before deleting. The name of the shop must be typed, so a quick tap never deletes a wrong one. */
export function DeleteShop({ shop, onClose, onChanged }) {
  const { api, show } = usePanel();
  const { isBusy, error, run } = useWork();
  const [name, setName] = useState('');
  // Any alphabet is fine: "Do'kon", "Dökon" and "Дўкон" are the same name.
  const isSame = name.trim() !== '' && searchKey(name) === searchKey(shop.name);
  const remove = (event) => {
    event.preventDefault();
    if (!isSame) return;
    run(async () => {
      await api.remove(`/admin/shops/${shop.id}`);
      show(t("Do'kon o'chirildi"));
      onClose();
      onChanged();
    });
  };
  return (
    <Dialog title={t("Do'kon o'chirilsinmi?")} onClose={onClose}>
      <form onSubmit={remove}>
        <p className="mut">{t("Egasi va sotuvchilar ilovaga kira olmaydi, mijozlarning QR sahifalari yopiladi. Telefon raqamlari bo'shaydi: ular bilan yangi do'kon ochish mumkin.")}</p>
        <p className="mut">{t("Yozuvlar serverda saqlanadi, do'konni keyin qaytarsa bo'ladi. Vaqtincha to'xtatish uchun «Bloklash» yetarli.")}</p>
        <Field label={t("Tasdiqlash uchun do'kon nomini yozing: {name}", { name: shop.name })} value={name} onChange={setName} autoFocus />
        {error && <p className="err" role="alert">{error}</p>}
        <div className="a-buttons">
          <button type="button" className="btn ghost" onClick={onClose}>{t("Yo'q")}</button>
          <button className="btn nasiya" disabled={isBusy || !isSame}>{t("O'chirish")}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** What the page of a deleted shop says instead of the usual buttons, with the way back. */
export function DeletedShop({ shop, onChanged }) {
  const { api, admin, show } = usePanel();
  const { isBusy, error, run } = useWork();
  const bringBack = () => run(async () => {
    await api.post(`/admin/shops/${shop.id}/return`);
    show(t("Do'kon qaytarildi"));
    onChanged();
  });
  return (
    <div className="a-line bad">
      <span>
        <b>{t("Do'kon o'chirilgan")}</b> ({momentLabel(shop.deleted_at, t)}).{' '}
        {error || t("Yozuvlari serverda turibdi. Qaytarilsa, egasi va sotuvchilar eski PIN bilan yana kira oladi.")}
      </span>
      {admin.is_main && <button className="a-small" disabled={isBusy} onClick={bringBack}>{t('Qaytarish')}</button>}
    </div>
  );
}
