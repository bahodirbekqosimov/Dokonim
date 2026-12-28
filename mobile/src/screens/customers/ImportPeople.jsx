// Moving a paper notebook, an Excel list or the phone book into the app: many customers at once.
import { useState } from '@lynx-js/react';
import { activeRows } from 'core/data/tables.js';
import { nowIso } from 'core/dates.js';
import { errorText } from 'core/texts/errors.js';
import { number, phoneText, readPhone } from 'core/texts/format.js';
import { pickTable, readContacts } from '../../platform/device.js';
import { useShop } from '../../ui/context.jsx';
import { Toggle } from '../../ui/fields.jsx';
import { LongList } from '../../ui/LongList.jsx';
import { BackLink } from '../../ui/rows.jsx';
import { ErrorText } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** People of the phone book in the same form as those from a file. */
const fromContacts = (contacts) => contacts
  .map(({ name, phone }) => ({ name: name ?? '', phone: readPhone(phone), debt: 0, note: '' }))
  .filter((person, index, all) => person.name.length >= 2
    && all.findIndex((other) => other.name === person.name && other.phone === person.phone) === index);

/** Text about a found person: "Ali · +998 90 ... · 50 000". */
const personText = ({ name, phone, note, debt }) =>
  [name, phoneText(phone), note, debt > 0 && number(debt)].filter(Boolean).join(' · ');

/** The page: choose a source, check the list, save. */
export function ImportPeople() {
  const { app, t, nav, tables, branch, act, newId, show } = useShop();
  const [people, setPeople] = useState([]);
  const [chosen, setChosen] = useState(new Set());
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);

  /** Shows the found people. From a file all new ones are chosen, from the phone book nobody is. */
  const check = (found, isAllChosen) => {
    const phones = new Set(activeRows(tables, 'customers').map(({ phone }) => phone).filter(Boolean));
    setPeople(found);
    setChosen(new Set(isAllChosen
      ? found.flatMap((person, index) => (phones.has(person.phone) ? [] : [index])) : []));
    setError(found.length === 0 ? t('Hech kim topilmadi.') : '');
  };
  const run = async (work) => {
    setBusy(true);
    try {
      await work();
    } catch (failure) {
      setError(errorText(failure, t));
    }
    setBusy(false);
  };
  const readFile = () => run(async () => {
    const form = await pickTable();
    if (form) check(await app.api.request('POST', '/customers/read-file', { form, timeout: 60000 }), true);
  });
  const readBook = () => run(async () => {
    const contacts = await readContacts();
    if (contacts) check(fromContacts(contacts), false);
  });
  const toggle = (index) => {
    const next = new Set(chosen);
    if (!next.delete(index)) next.add(index);
    setChosen(next);
  };
  const save = () => run(async () => {
    for (const { name, phone, debt, note } of people.filter((_, index) => chosen.has(index))) {
      const id = newId();
      await act('customer.save', { id, happened_at: nowIso(), name, phone, note });
      if (debt > 0) {
        await act('sale.add', { id: newId(), happened_at: nowIso(), branch_id: branch.id, customer_id: id,
          lines: [{ id: newId(), name: t('Eski qarz'), qty: 1, price: debt }] });
      }
    }
    show(`${t("Qo'shildi")}: ${chosen.size}`);
    nav.goTo('customers');
  });

  return (
    <>
      <BackLink />
      <text className="h1">{t("Mijozlarni ko'chirish")}</text>
      <text className="p mut">{t('Excel yoki CSV fayl ustunlari: ism, telefon, qarz, izoh.')}</text>
      <Tap className="btn" isOff={isBusy} onTap={readFile}><text>{t('Fayl tanlash')}</text></Tap>
      <Tap className="btn ghost" isOff={isBusy} onTap={readBook}><text>{t('Telefon kontaktlaridan')}</text></Tap>
      {isBusy && <text className="p mut">{t('Kutib turing…')}</text>}
      <ErrorText>{error}</ErrorText>
      {people.length > 0 && (
        <>
          <Tap className="btn" isOff={isBusy || chosen.size === 0} onTap={save}>
            <text>{t("Ro'yxatga qo'shish")} ({chosen.size})</text>
          </Tap>
          <LongList className="mt" rows={people} draw={(person, index) => (
            <Toggle key={index} label={personText(person)} value={chosen.has(index)} onChange={() => toggle(index)} />
          )} />
        </>
      )}
    </>
  );
}
