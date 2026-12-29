// Choosing who takes on credit: search in the list or add a new person without leaving the form.
import { useState } from '@lynx-js/react';
import { listCustomers } from 'core/data/customers.js';
import { nowIso } from 'core/dates.js';
import { initials, number, phoneText, readPhone } from 'core/texts/format.js';
import { useShop } from './context.jsx';
import { Field, PhoneField } from './fields.jsx';
import { Tap } from './Tap.jsx';

const SHOWN = 6;

/** The chosen customer in one row, so the rest of the form stays near. A tap opens the list again. */
function Chosen({ customer, onTap }) {
  const { t } = useShop();
  return (
    <>
      <text className="label">{t('Mijoz')}</text>
      <Tap className="copt" isOn onTap={onTap}>
        <text className="av">{initials(customer.name)}</text>
        <view><text className="b">{customer.name}</text><text className="small">{phoneText(customer.phone) || customer.note}</text></view>
        <text className="mut sm">{t("O'zgartirish")}</text>
      </Tap>
    </>
  );
}

/**
 * The picker. The value is null, {id} for a known customer or {isNew, name, phone} for a new one.
 */
export function CustomerPicker({ value, onChange }) {
  const { t, tables, debts, day, settings } = useShop();
  const [search, setSearch] = useState('');
  const shown = listCustomers(tables, debts, { search, day, reminderDays: settings.reminder_days })
    .filter((row) => !row.customer.is_archived || search).slice(0, SHOWN);

  const chosen = value?.id && tables.customers.get(value.id);
  if (chosen) return <Chosen customer={chosen} onTap={() => onChange(null)} />;
  if (value?.isNew) {
    return (
      <view className="newc">
        <Field label={t('Yangi mijoz ismi')} value={value.name} maxLength={80}
          onChange={(name) => onChange({ ...value, name })} />
        <PhoneField label={t('Telefon (ixtiyoriy)')} value={value.phone}
          onChange={(phone) => onChange({ ...value, phone })} />
        <Tap className="lnk" onTap={() => onChange(null)}>
          <text>{t("Ro'yxatdan tanlash")}</text>
        </Tap>
      </view>
    );
  }
  return (
    <>
      <Field label={t('Mijoz')} value={search} onChange={setSearch}
        placeholder={t('Ism yoki telefon')} />
      <view className="clist">
        {shown.map(({ customer, debt }) => (
          <Tap key={customer.id} className="copt" onTap={() => onChange({ id: customer.id })}>
            <text className="av">{initials(customer.name)}</text>
            <view><text className="b">{customer.name}</text><text className="small">{phoneText(customer.phone) || customer.note}</text></view>
            <text className={debt > 0 ? 'coral' : 'mut'}>{number(debt)}</text>
          </Tap>
        ))}
        <Tap className="copt add"
          onTap={() => onChange({ isNew: true, name: search, phone: '' })}>
          <text>+ {t('Yangi mijoz')}{search && shown.length === 0 ? `: «${search}»` : ''}</text>
        </Tap>
      </view>
    </>
  );
}

/** Text of the problem with the chosen customer, or ''. */
export function pickerProblem(value, t) {
  if (!value) return t('Mijozni tanlang.');
  if (value.isNew && value.name.trim().length < 2) return t('Ismini yozing.');
  if (value.isNew && value.phone.trim() && !readPhone(value.phone)) {
    return t("Telefon raqami noto'g'ri.");
  }
  return '';
}

/** Id of the chosen customer. A new one is saved first. */
export async function savePicked(value, { act, newId }) {
  if (!value.isNew) return value.id;
  const id = newId();
  await act('customer.save', { id, happened_at: nowIso(), name: value.name.trim(),
    phone: readPhone(value.phone) });
  return id;
}
