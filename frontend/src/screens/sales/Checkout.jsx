// Windows that close a basket: on credit, in a mix of ways, change for cash, and the loss warning.
import { useState } from 'react';
import { checkLimit } from '../../core/data/customers.js';
import { debtOf } from '../../core/data/ledger.js';
import { errorText } from '../../core/texts/errors.js';
import { money, number } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { CustomerPicker, pickerProblem, savePicked } from '../../ui/CustomerPicker.jsx';
import { DueField } from '../../ui/DueField.jsx';
import { Field, MoneyField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { LimitNote } from '../../ui/LimitNote.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { useBasket } from './use_basket.js';
import { useCheckout } from './use_checkout.js';

/** The basket is taken on credit. `cash` and `card` are given after a mixed payment. */
export function CreditCheckout({ cash = 0, card = 0 }) {
  const shop = useShop();
  const { t, nav, tables, debts, settings } = shop;
  const { total, lines } = useBasket();
  const { close } = useCheckout();
  const { values, set, change, error, isBusy, submit } = useForm({
    person: null, due: null, paid: cash || '', note: '',
  });
  const [isPaidOpen, setPaidOpen] = useState(false);
  const [isDateOpen, setDateOpen] = useState(false);
  const [limitProblem, setLimitProblem] = useState(null);
  const credit = total - (values.paid || 0) - card;
  const customer = values.person?.id ? tables.customers.get(values.person.id) : null;

  const check = () => {
    if (credit <= 0) return t("Hozir to'lagani summadan kam bo'lsin.");
    return pickerProblem(values.person, t);
  };
  const save = async () => {
    const problem = customer && checkLimit(customer, debts, credit, settings);
    if (problem && (problem.isBlocked || !limitProblem)) {
      setLimitProblem(problem);
      nav.setUnsaved(true);
      return;
    }
    const customerId = await savePicked(values.person, shop);
    await close({ customerId, cash: values.paid || 0, card, due: values.due, note: values.note.trim() },
      { onDone: () => nav.back() });
  };
  const choosePerson = (person) => {
    setLimitProblem(null);
    change({ person });
  };
  return (
    <Sheet title={t('Nasiyaga yozish')}>
      <div className="bigsum coral">{money(Math.max(0, credit), t)}</div>
      {(cash > 0 || card > 0) && (
        <p className="mut sm">
          {t('Jami')} {money(total, t)} · {t("To'landi")}: {number((values.paid || 0) + card)}
        </p>
      )}
      <CustomerPicker value={values.person} onChange={choosePerson} />
      {customer && (
        <p className="mut sm mt">
          {t('Hozirgi qarzi')}: {money(debtOf(debts, customer.id).debt, t)} →{' '}
          {money(debtOf(debts, customer.id).debt + Math.max(0, credit), t)}
        </p>
      )}
      {cash === 0 && card === 0 && (isPaidOpen ? (
        <MoneyField label={t("Hozir to'ladi (ixtiyoriy)")} value={values.paid} onChange={set.paid} autoFocus />
      ) : (
        <button type="button" className="lnk" onClick={() => setPaidOpen(true)}>
          + {t("Hozir bir qismini to'ladi")}
        </button>
      ))}
      <DueField value={values.due} onChange={set.due} isDateOpen={isDateOpen} onDateOpen={setDateOpen} />
      <Field label={t('Obyekt yoki izoh')} value={values.note} onChange={set.note} maxLength={300}
        placeholder={t('Masalan: Karimovlar uyi')} />
      <LimitNote problem={limitProblem} />
      <ErrorText>{error}</ErrorText>
      <button className="btn nasiya" disabled={isBusy || limitProblem?.isBlocked} onClick={() => submit(save, check)}>
        {limitProblem ? t('Baribir yozish') : t('Nasiyaga yozish')}
      </button>
      <button className="btn ghost" onClick={() => nav.replace('planCheckout', { lines, total })}>
        {t("Oyma-oy bo'lib to'lash (jadval bilan)")}
      </button>
    </Sheet>
  );
}

/** Cash and card are written, the rest goes on credit. */
export function SplitCheckout() {
  const { t, nav } = useShop();
  const { total } = useBasket();
  const { close } = useCheckout();
  const { values, set, error, isBusy, submit } = useForm({ cash: '', card: '' });
  const [cash, card] = [values.cash || 0, values.card || 0];
  const rest = total - cash - card;
  const check = () => {
    if (rest < 0) return t("To'lov jami summadan ko'p bo'lmaydi.");
    return cash + card > 0 ? '' : t('Naqd yoki karta summasini yozing.');
  };
  const save = async () => {
    if (rest > 0) nav.replace('creditCheckout', { cash, card });
    else await close({ cash, card }, { onDone: () => nav.back() });
  };
  return (
    <Sheet title={t("Aralash to'lov")}>
      <p className="mut sm">{t('Naqd va karta yozing, qolgani nasiyaga tushadi.')}</p>
      <div className="bigsum">{money(total, t)}</div>
      <MoneyField label={`${t('Naqd')}, ${t("so'm")}`} value={values.cash} onChange={set.cash} placeholder="0" data-focus />
      <MoneyField label={`${t('Karta')}, ${t("so'm")}`} value={values.card} onChange={set.card} placeholder="0" />
      <div className="chips">
        <button className="chip" onClick={() => set.cash(Math.max(0, total - card))}>{t('Qolgani naqd')}</button>
        <button className="chip" onClick={() => set.card(Math.max(0, total - cash))}>{t('Qolgani kartada')}</button>
      </div>
      <div className="tot"><span>{t('Qolgani nasiyaga')}</span><b className={rest > 0 ? 'coral' : ''}>{money(Math.max(0, rest), t)}</b></div>
      <ErrorText>{error}</ErrorText>
      <button className={rest > 0 ? 'btn nasiya' : 'btn'} disabled={isBusy} onClick={() => submit(save, check)}>
        {rest > 0 ? `${t('Qolganini nasiyaga yozish')} · ${money(rest, t)}` : `${t('Sotildi')} · ${money(total, t)}`}
      </button>
    </Sheet>
  );
}

/** Counts how much change to give back. */
export function ChangeSheet() {
  const { t, nav } = useShop();
  const { total } = useBasket();
  const { close } = useCheckout();
  const { values, set, error, isBusy, submit } = useForm({ given: '' });
  const notes = [...new Set([5000, 10000, 50000, 100000].map((note) => Math.ceil(total / note) * note))];
  const given = values.given || 0;
  return (
    <Sheet title={t('Naqd sotuv')}>
      <div className="bigsum">{money(total, t)}</div>
      <MoneyField label={t('Mijoz berdi')} value={values.given} onChange={set.given} data-focus />
      <div className="chips">
        {notes.map((note) => (
          <button key={note} className="chip" onClick={() => set.given(note)}>{number(note)}</button>
        ))}
      </div>
      {given >= total && <p className="change">{t('Qaytim')}: {money(given - total, t)}</p>}
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy} onClick={() => submit(
        () => close({ cash: total }, { onDone: () => nav.back() }),
        () => (given && given < total ? t('Berilgan pul summadan kam.') : ''))}>
        {t('Sotildi')} · {money(total, t)}
      </button>
    </Sheet>
  );
}

/** Some goods are sold below their cost. A seller without the right to see cost gets no numbers. */
export function LossWarning({ lines, onAgree }) {
  const { t, nav } = useShop();
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);
  const agree = async () => {
    setBusy(true);
    try {
      await onAgree();
      nav.back();
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure, t));
      setBusy(false);
    }
  };
  const loss = lines.reduce((sum, line) => sum + (line.cost_total ?? 0) - line.total, 0);
  const hasCost = lines.every((line) => line.cost_total !== undefined);
  return (
    <Sheet>
      <div className="lossw"><h2>{t('Olish narxidan arzon sotilyapti')}</h2></div>
      <ul className="lossl">
        {lines.map((line) => (
          <li key={line.name}>
            <b>{line.name}</b>
            <span>
              {t('Sotuv')}: {number(line.total)}
              {hasCost && ` · ${t('Olish narxi')}: ${number(line.cost_total)}`}
            </span>
          </li>
        ))}
      </ul>
      {hasCost && <p className="lossz">{t('Zarar')}: <b>{money(loss, t)}</b></p>}
      <ErrorText>{error}</ErrorText>
      <button className="btn" onClick={() => nav.back()}>{t("Narxni to'g'rilash")}</button>
      <button className="btn warnb" disabled={isBusy} onClick={agree}>{t('Baribir sotish')}</button>
    </Sheet>
  );
}
