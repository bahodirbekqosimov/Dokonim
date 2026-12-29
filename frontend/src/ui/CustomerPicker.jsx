// Choosing who takes on credit: search in the list or add a new person without leaving the form.
import { useState } from 'react';
import { listCustomers } from '../core/data/customers.js';
import { nowIso } from '../core/dates.js';
import { initials, number, phoneText, readPhone } from '../core/texts/format.js';
import { useShop } from './context.jsx';
import { Field, PhoneField } from './fields.jsx';

const SHOWN = 6;

/** The chosen customer in one row, so the rest of the form stays near. A tap opens the list again. */
function Chosen({ customer, onClick }) {
  const { t } = useShop();
  return (
    <>
      <p className="lbl">{t('Mijoz')}</p>
      <button type="button" className="copt" aria-pressed onClick={onClick}>
        <span className="av">{initials(customer.name)}</span>
        <span><b>{customer.name}</b><small>{phoneText(customer.phone) || customer.note}</small></span>
        <span className="mut sm">{t("O'zgartirish")}</span>
      </button>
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
  if (chosen) return <Chosen customer={chosen} onClick={() => onChange(null)} />;
  if (value?.isNew) {
    return (
      <div className="newc">
        <Field label={t('Yangi mijoz ismi')} value={value.name} maxLength={80} autoFocus
          onChange={(name) => onChange({ ...value, name })} />
        <PhoneField label={t('Telefon (ixtiyoriy)')} value={value.phone}
          onChange={(phone) => onChange({ ...value, phone })} />
        <button type="button" className="lnk" onClick={() => onChange(null)}>
          {t("Ro'yxatdan tanlash")}
        </button>
      </div>
    );
  }
  return (
    <>
      <Field label={t('Mijoz')} type="search" value={search} onChange={setSearch}
        placeholder={t('Ism yoki telefon')} />
      <div className="clist">
        {shown.map(({ customer, debt }) => (
          <button key={customer.id} type="button" className="copt" onClick={() => onChange({ id: customer.id })}>
            <span className="av">{initials(customer.name)}</span>
            <span><b>{customer.name}</b><small>{phoneText(customer.phone) || customer.note}</small></span>
            <span className={debt > 0 ? 'coral' : 'mut'}>{number(debt)}</span>
          </button>
        ))}
        <button type="button" className="copt add"
          onClick={() => onChange({ isNew: true, name: search, phone: '' })}>
          + {t('Yangi mijoz')}{search && shown.length === 0 ? `: «${search}»` : ''}
        </button>
      </div>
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
