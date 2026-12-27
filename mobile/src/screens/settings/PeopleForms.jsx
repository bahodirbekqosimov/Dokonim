// Forms about people and the shop: seller, own profile, PIN, branch, shop name, groups, language.
import { useState } from '@lynx-js/react';
import tradeTypes from 'core/catalog/trade_types.json';
import { activeRows } from 'core/data/tables.js';
import { nowIso } from 'core/dates.js';
import { phoneText, readPhone } from 'core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Field, PhoneField, Toggle } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { LanguageList } from '../gate/LanguageScreen.jsx';
import { Tap } from '../../ui/Tap.jsx';

const isPin = (text) => /^\d{4}$/.test(text);
const onlyPin = (change) => (text) => change(text.replace(/\D/g, '').slice(0, 4));

/** Adding a seller, changing the rights, blocking or a new PIN. */
export function StaffForm({ id }) {
  const { app, t, nav, tables, show } = useShop();
  const old = tables.users.get(id);
  const { values, set, error, isBusy, submit } = useForm({
    name: old?.name ?? '', phone: phoneText(old?.phone), pin: '', seesCost: old?.can_see_cost ?? false,
    isActive: old?.is_active ?? true,
  });
  const check = () => {
    if (values.name.trim().length < 2) return t('Ismini yozing.');
    if (!readPhone(values.phone)) return t('Telefon raqamini yozing.');
    return isPin(values.pin) || (id && !values.pin) ? '' : t("PIN 4 ta raqam bo'lsin.");
  };
  const save = async () => {
    const fields = { name: values.name.trim(), phone: readPhone(values.phone), can_see_cost: values.seesCost,
      ...(values.pin ? { pin: values.pin } : {}) };
    if (id) await app.api.patch(`/staff/${id}`, { ...fields, is_active: values.isActive });
    else await app.api.post('/staff', fields);
    app.syncNow();
    show(t('Saqlandi'));
    nav.back();
  };
  return (
    <Sheet title={id ? t('Sotuvchini tahrirlash') : t("Sotuvchi qo'shish")}>
      <text className="p mut sm">{t("Sotuvchi o'z telefonidan shu raqam va PIN bilan kiradi.")}</text>
      <Field label={t('Ismi')} value={values.name} onChange={set.name} maxLength={80} data-focus />
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <Field label={id ? t("Yangi PIN (o'zgartirmasangiz, bo'sh qoldiring)") : t('PIN kod')}
        value={values.pin} onChange={onlyPin(set.pin)} />
      <Toggle label={t("Olish narxi va foydani ko'rsin")} value={values.seesCost} onChange={set.seesCost} />
      {id && <Toggle label={t('Ilovaga kira oladi')} value={values.isActive} onChange={set.isActive} />}
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t('Saqlash')}</text></Tap>
      {id && (
        <Tap className="btn danger" onTap={() => nav.replace('confirm', {
          question: t("Sotuvchi o'chirilsinmi?"), note: t("Yozgan yozuvlari saqlanib qoladi."),
          work: async () => { await app.api.remove(`/staff/${id}`); app.syncNow(); } })}><text>{t("O'chirish")}</text></Tap>
      )}
    </Sheet>
  );
}

/** Name and phone number of the owner. A new number needs the PIN. */
export function ProfileForm() {
  const { app, t, nav, user, show } = useShop();
  const { values, set, error, isBusy, submit } = useForm({ name: user.name, phone: phoneText(user.phone), pin: '' });
  const isNewPhone = readPhone(values.phone) !== user.phone;
  const check = () => {
    if (values.name.trim().length < 2) return t('Ismini yozing.');
    if (!readPhone(values.phone)) return t('Telefon raqamini yozing.');
    return isNewPhone && !isPin(values.pin) ? t('PIN kodni yozing.') : '';
  };
  const save = async () => {
    await app.api.patch('/me', { name: values.name.trim(),
      ...(isNewPhone ? { phone: readPhone(values.phone), pin: values.pin } : {}) });
    await app.session.loadMe();
    show(t('Saqlandi'));
    nav.back();
  };
  return (
    <Sheet title={t("Mening ma'lumotlarim")}>
      <Field label={t('Ismingiz')} value={values.name} onChange={set.name} maxLength={80} />
      <PhoneField label={t('Telefon (kirish uchun)')} value={values.phone} onChange={set.phone} />
      {isNewPhone && (
        <Field label={t('PIN kod')} type="pin" value={values.pin} onChange={onlyPin(set.pin)} />
      )}
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t('Saqlash')}</text></Tap>
    </Sheet>
  );
}

/** Changing one's own PIN. */
export function PinForm() {
  const { app, t, nav, show } = useShop();
  const { values, set, error, isBusy, submit } = useForm({ old: '', next: '', again: '' });
  const check = () => {
    if (!isPin(values.old) || !isPin(values.next)) return t("PIN 4 ta raqam bo'lsin.");
    return values.next === values.again ? '' : t('Yangi PIN ikki marta bir xil yozilsin.');
  };
  const save = async () => {
    await app.session.changePin(values.old, values.next);
    show(t('PIN almashtirildi'));
    nav.back();
  };
  const field = { type: 'password', inputMode: 'numeric' };
  return (
    <Sheet title={t('PIN kodni almashtirish')}>
      <Field label={t('Hozirgi PIN')} value={values.old} onChange={onlyPin(set.old)} {...field} data-focus />
      <Field label={t('Yangi PIN')} value={values.next} onChange={onlyPin(set.next)} {...field} />
      <Field label={t('Yangi PIN yana bir marta')} value={values.again} onChange={onlyPin(set.again)} {...field} />
      <text className="p mut sm">{t('Boshqa telefonlaringizda qaytadan kirish kerak bo\'ladi.')}</text>
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t('Saqlash')}</text></Tap>
    </Sheet>
  );
}

/** Name of the whole shop. */
export function ShopForm() {
  const { app, t, nav, state, show } = useShop();
  const { values, set, error, isBusy, submit } = useForm({ name: state.session.account.name });
  const save = async () => {
    await app.api.patch('/shop', { name: values.name.trim() });
    await app.session.loadMe();
    show(t('Saqlandi'));
    nav.back();
  };
  return (
    <Sheet title={t("Do'kon nomi")}>
      <Field label={t('Nomi')} value={values.name} onChange={set.name} maxLength={80} data-focus />
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save,
        () => (values.name.trim().length < 2 ? t("Do'kon nomini yozing.") : ''))}><text>{t('Saqlash')}</text></Tap>
    </Sheet>
  );
}

/** A branch and what it sells. */
export function BranchForm({ id }) {
  const { app, t, nav, tables, branches, show } = useShop();
  const old = tables.branches.get(id);
  const { values, set, change, error, isBusy, submit } = useForm({ name: old?.name ?? '', types: old?.trade_types ?? [] });
  const toggle = (key) => change({ types: values.types.includes(key)
    ? values.types.filter((one) => one !== key) : [...values.types, key] });
  const save = async () => {
    const data = { name: values.name.trim(), trade_types: values.types, layout: old?.layout ?? {} };
    if (id) await app.api.put(`/branches/${id}`, data);
    else await app.api.post('/branches', data);
    await app.syncNow();
    show(t('Saqlandi'));
    nav.back();
  };
  return (
    <Sheet title={id ? t("Do'konni tahrirlash") : t("Yana do'kon qo'shish")}>
      <Field label={t('Nomi')} value={values.name} onChange={set.name} maxLength={80} data-focus />
      <text className="p lbl">{t('Nima sotiladi?')}</text>
      <view className="tplist">
        {tradeTypes.map((type) => (
          <Tap key={type.key} className="chip" isOn={values.types.includes(type.key)}
            onTap={() => toggle(type.key)}><text>{t(type.name)}</text></Tap>
        ))}
      </view>
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save,
        () => (values.name.trim().length < 2 ? t("Do'kon nomini yozing.") : ''))}><text>{t('Saqlash')}</text></Tap>
      {id && branches.length > 1 && (
        <Tap className="btn danger" onTap={() => nav.replace('confirm', {
          question: t("Do'kon o'chirilsinmi?"), note: t("Eski yozuvlar va qarzlar saqlanib qoladi."),
          work: async () => { await app.api.remove(`/branches/${id}`); await app.syncNow(); } })}><text>{t("O'chirish")}</text></Tap>
      )}
    </Sheet>
  );
}

/** Groups of customers. */
export function GroupsSheet() {
  const { t, tables, act, newId, isOwner } = useShop();
  const [name, setName] = useState('');
  const groups = activeRows(tables, 'customer_groups');
  const people = activeRows(tables, 'customers');
  const add = async () => {
    await act('group.save', { id: newId(), happened_at: nowIso(), name: name.trim() });
    setName('');
  };
  return (
    <Sheet title={t('Mijoz guruhlari')}>
      {groups.map((group) => (
        <view className="lp" key={group.id}>
          <view><text className="b">{group.name}</text><text className="small">{people.filter((one) => one.group_id === group.id).length} {t('kishi')}</text></view>
          {isOwner && <Tap className="lnk" onTap={() => act('group.delete', { id: group.id })}><text>{t("O'chirish")}</text></Tap>}
        </view>
      ))}
      <view className="catrow">
        <Field value={name} onChange={setName} placeholder={t('Yangi guruh nomi')} maxLength={60} />
        <Tap className="btn sm" isOff={!name.trim()} onTap={add}><text>{t("Qo'shish")}</text></Tap>
      </view>
    </Sheet>
  );
}

/** Choosing the language later. */
export function LanguageSheet() {
  const { app, t, nav, state } = useShop();
  const choose = async (code) => {
    await app.choose('language', code);
    nav.back();
  };
  return <Sheet title={t('Tilni tanlang')}><LanguageList value={state.language} onChange={choose} /></Sheet>;
}
