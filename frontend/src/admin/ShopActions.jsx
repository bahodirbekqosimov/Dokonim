// What the administrator can do with a shop: call, remind, correct, give a PIN, log out phones, block, delete.
import { useState } from 'react';
import { phoneText } from '../core/texts/format.js';
import { callLink } from '../core/texts/links.js';
import { TextField } from '../ui/fields.jsx';
import { Icon } from '../ui/icons.jsx';
import { DeleteShop } from './DeleteShop.jsx';
import { EditShop } from './EditShop.jsx';
import { usePanel } from './panel.jsx';
import { Confirm, Dialog, Secret, SendText } from './parts.jsx';
import { loginText, reminderText, t } from './texts.js';

/** A ready message for the owner. It can be changed before sending. */
function Reminder({ shop, onClose }) {
  const [text, setText] = useState(reminderText(shop));
  return (
    <Dialog title={t('Egasiga xabar')} onClose={onClose}>
      <TextField label={`${shop.owner_name}, ${phoneText(shop.owner_phone)}`} value={text} onChange={setText} rows={6} />
      <SendText phone={shop.owner_phone} text={text} />
    </Dialog>
  );
}

/** The new PIN with ways to send it to the owner. */
function NewPin({ shop, pin, onClose }) {
  return (
    <Dialog title={t('Yangi PIN')} onClose={onClose} hasSecret>
      <Secret rows={[[t('Telefon'), phoneText(shop.owner_phone)], ['PIN', pin]]} text={loginText(shop, pin)} phone={shop.owner_phone}
        note={t("PIN faqat hozir ko'rinadi. Uni egasiga yuboring yoki aytib bering.")} />
      <div className="a-buttons"><button className="btn ghost" onClick={onClose}>{t('Yopish')}</button></div>
    </Dialog>
  );
}

/** The buttons. `onChanged` loads the shop again. */
export function ShopActions({ shop, onChanged }) {
  const { api, admin, show } = usePanel();
  const [open, setOpen] = useState(null);
  const [pin, setPin] = useState(null);
  const path = `/admin/shops/${shop.id}`;
  const close = () => setOpen(null);

  const givePin = async () => setPin((await api.post(`${path}/owner-pin`)).pin);
  const logOut = async () => {
    await api.post(`${path}/logout`);
    show(t('Hamma telefonlardan chiqarildi'));
    onChanged();
  };
  const block = async () => {
    await api.post(`${path}/block`, { is_blocked: !shop.is_blocked });
    show(shop.is_blocked ? t("Do'kon yana ishlaydi") : t("Do'kon bloklandi"));
    onChanged();
  };

  return (
    <div className="a-actions">
      <a className="a-action" href={callLink(shop.owner_phone)}><Icon name="phone" />{t("Qo'ng'iroq")}</a>
      <button className="a-action" onClick={() => setOpen('remind')}><Icon name="telegram" />{t('Xabar yuborish')}</button>
      <button className="a-action" onClick={() => setOpen('edit')}><Icon name="edit" />{t('Tuzatish')}</button>
      <button className="a-action" onClick={() => setOpen('pin')}><Icon name="key" />{t('Yangi PIN')}</button>
      <button className="a-action" onClick={() => setOpen('logout')}><Icon name="leave" />{t('Telefonlardan chiqarish')}</button>
      <button className="a-action danger" onClick={() => setOpen('block')}><Icon name="lock" />{shop.is_blocked ? t('Blokdan chiqarish') : t('Bloklash')}</button>
      {admin.is_main && <button className="a-action danger" onClick={() => setOpen('delete')}><Icon name="trash" />{t("O'chirish")}</button>}

      {open === 'remind' && <Reminder shop={shop} onClose={close} />}
      {open === 'edit' && <EditShop shop={shop} onClose={close} onChanged={onChanged} />}
      {open === 'delete' && <DeleteShop shop={shop} onClose={close} onChanged={onChanged} />}
      {open === 'pin' && (
        <Confirm title={t('Egasiga yangi PIN berilsinmi?')} button={t('Yangi PIN berish')} work={givePin} onClose={close}
          note={t("Eski PIN ishlamay qoladi va egasi hamma telefonlaridan chiqadi. Sotuvchilarga ta'sir qilmaydi.")} />
      )}
      {open === 'logout' && (
        <Confirm title={t('Hamma telefonlardan chiqarilsinmi?')} button={t('Chiqarish')} work={logOut} onClose={close}
          note={t("Egasi va sotuvchilar qaytadan kirishi kerak bo'ladi. Masalan, telefon yo'qolganda kerak. Yuborilmagan yozuvlar telefonda saqlanib turadi.")} />
      )}
      {open === 'block' && (
        <Confirm title={shop.is_blocked ? t("Do'kon blokdan chiqarilsinmi?") : t("Do'kon bloklansinmi?")} work={block} onClose={close}
          isDanger={!shop.is_blocked} button={shop.is_blocked ? t('Blokdan chiqarish') : t('Bloklash')}
          note={shop.is_blocked ? t('Egasi va sotuvchilar yana ishlay oladi.')
            : t("Egasi ham, sotuvchilar ham ilovaga kira olmaydi va yozuvlari serverga yuborilmaydi. Ma'lumotlar o'chmaydi.")} />
      )}
      {pin && <NewPin shop={shop} pin={pin} onClose={() => { setPin(null); onChanged(); }} />}
    </div>
  );
}
