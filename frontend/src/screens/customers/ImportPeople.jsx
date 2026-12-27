// Moving a paper notebook or Excel list into the app: many customers at once.
import { useState } from 'react';
import { activeRows } from '../../core/data/tables.js';
import { nowIso } from '../../core/dates.js';
import { errorText } from '../../core/texts/errors.js';
import { number, phoneText, readPhone } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { BackLink } from '../../ui/rows.jsx';
import { ErrorText } from '../../ui/Sheet.jsx';

/** Reads people from the phone's contacts (Chrome on Android). */
async function pickContacts() {
  const contacts = await navigator.contacts.select(['name', 'tel'], { multiple: true });
  return contacts.map((contact) => ({ name: contact.name?.[0] ?? '', phone: readPhone(contact.tel?.[0]), debt: 0, note: '' }))
    .filter((person) => person.name.length >= 2);
}

/** The page: choose a source, check the list, save. */
export function ImportPeople() {
  const { app, t, nav, tables, branch, act, newId, show } = useShop();
  const [people, setPeople] = useState(null);
  const [skipped, setSkipped] = useState(new Set());
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);
  const known = activeRows(tables, 'customers');

  /** Shows the found people. Someone with a known phone number is not chosen. */
  const check = (found) => {
    const phones = new Set(known.map((customer) => customer.phone).filter(Boolean));
    setPeople(found);
    setSkipped(new Set(found.flatMap((person, index) => (phones.has(person.phone) ? [index] : []))));
    setError(found.length === 0 ? t('Hech kim topilmadi.') : '');
  };
  const run = async (work) => {
    setBusy(true);
    try {
      check(await work());
    } catch (failure) {
      setError(errorText(failure, t));
    }
    setBusy(false);
  };
  const readFile = (event) => {
    const [file] = event.target.files;
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    run(() => app.api.request('POST', '/customers/read-file', { form, timeout: 60000 }));
  };
  const toggle = (index) => {
    const next = new Set(skipped);
    if (!next.delete(index)) next.add(index);
    setSkipped(next);
  };
  const save = async () => {
    setBusy(true);
    const chosen = people.filter((_, index) => !skipped.has(index));
    for (const { name, phone, debt, note } of chosen) {
      const id = newId();
      await act('customer.save', { id, happened_at: nowIso(), name, phone, note });
      if (debt > 0) {
        await act('sale.add', { id: newId(), happened_at: nowIso(), branch_id: branch.id, customer_id: id,
          lines: [{ id: newId(), name: t('Eski qarz'), qty: 1, price: debt }] });
      }
    }
    show(`${t("Qo'shildi")}: ${chosen.length}`);
    nav.goTo('customers');
  };

  return (
    <>
      <BackLink />
      <h1>{t("Mijozlarni ko'chirish")}</h1>
      <p className="mut">{t('Excel yoki CSV fayl ustunlari: ism, telefon, qarz, izoh.')}</p>
      <label className="btn filel">
        {t('Fayl tanlash')}
        <input type="file" accept=".xlsx,.csv" hidden onChange={readFile} />
      </label>
      {navigator.contacts?.select && (
        <button className="btn ghost mt" onClick={() => run(pickContacts)}>{t('Telefon kontaktlaridan')}</button>
      )}
      {isBusy && <p className="mut">{t('Kutib turing…')}</p>}
      <ErrorText>{error}</ErrorText>
      {people?.length > 0 && (
        <>
          <div className="box2 mt">
            {people.map((person, index) => (
              <label className="irow ck" key={index}>
                <span className="inline">
                  <input type="checkbox" checked={!skipped.has(index)} onChange={() => toggle(index)} />
                  <span><b>{person.name}</b><small>{[phoneText(person.phone), person.note].filter(Boolean).join(' · ')}</small></span>
                </span>
                <b className="coral">{person.debt > 0 ? number(person.debt) : ''}</b>
              </label>
            ))}
          </div>
          <button className="btn mt" disabled={isBusy || skipped.size === people.length} onClick={save}>
            {t("Ro'yxatga qo'shish")} ({people.length - skipped.size})
          </button>
        </>
      )}
    </>
  );
}
