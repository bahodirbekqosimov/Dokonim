// Windows that close a basket: on credit, in a mix of ways, change for cash, and the loss warning.
import { useState } from '@lynx-js/react';
import { checkLimit } from 'core/data/customers.js';
import { debtOf } from 'core/data/ledger.js';
import { errorText } from 'core/texts/errors.js';
import { money, number } from 'core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { CustomerPicker, pickerProblem, savePicked } from '../../ui/CustomerPicker.jsx';
import { DueField } from '../../ui/DueField.jsx';
import { Field, MoneyField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { LimitNote } from '../../ui/LimitNote.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { useBasket } from './use_basket.js';
import { useCheckout } from './use_checkout.js';
import { Tap } from '../../ui/Tap.jsx';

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
      <text className="bigsum coral">{money(Math.max(0, credit), t)}</text>
      {(cash > 0 || card > 0) && (
        <text className="p mut sm">
          {t('Jami')} {money(total, t)} · {t("To'landi")}: {number((values.paid || 0) + card)}
        </text>
      )}
      <CustomerPicker value={values.person} onChange={choosePerson} />
      {customer && (
        <text className="p mut sm mt">
          {t('Hozirgi qarzi')}: {money(debtOf(debts, customer.id).debt, t)} →{' '}
          {money(debtOf(debts, customer.id).debt + Math.max(0, credit), t)}
        </text>
      )}
      {cash === 0 && card === 0 && (isPaidOpen ? (
        <MoneyField label={t("Hozir to'ladi (ixtiyoriy)")} value={values.paid} onChange={set.paid} />
      ) : (
        <Tap className="lnk" onTap={() => setPaidOpen(true)}>
          <text>+ {t("Hozir bir qismini to'ladi")}</text>
        </Tap>
      ))}
      <DueField value={values.due} onChange={set.due} isDateOpen={isDateOpen} onDateOpen={setDateOpen} />
      <Field label={t('Obyekt yoki izoh')} value={values.note} onChange={set.note} maxLength={300}
        placeholder={t('Masalan: Karimovlar uyi')} />
      <LimitNote problem={limitProblem} />
      <ErrorText>{error}</ErrorText>
      <Tap className="btn nasiya" isOff={isBusy || limitProblem?.isBlocked} onTap={() => submit(save, check)}>
        <text>{limitProblem ? t('Baribir yozish') : t('Nasiyaga yozish')}</text>
      </Tap>
      <Tap className="btn ghost" onTap={() => nav.replace('planCheckout', { lines, total })}>
        <text>{t("Oyma-oy bo'lib to'lash (jadval bilan)")}</text>
      </Tap>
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
      <text className="p mut sm">{t('Naqd va karta yozing, qolgani nasiyaga tushadi.')}</text>
      <text className="bigsum">{money(total, t)}</text>
      <MoneyField label={`${t('Naqd')}, ${t("so'm")}`} value={values.cash} onChange={set.cash} placeholder="0" isFocused />
      <MoneyField label={`${t('Karta')}, ${t("so'm")}`} value={values.card} onChange={set.card} placeholder="0" />
      <view className="chips">
        <Tap className="chip" onTap={() => set.cash(Math.max(0, total - card))}><text>{t('Qolgani naqd')}</text></Tap>
        <Tap className="chip" onTap={() => set.card(Math.max(0, total - cash))}><text>{t('Qolgani kartada')}</text></Tap>
      </view>
      <view className="tot"><text>{t('Qolgani nasiyaga')}</text><text className={rest > 0 ? 'b coral' : 'b'}>{money(Math.max(0, rest), t)}</text></view>
      <ErrorText>{error}</ErrorText>
      <Tap className={rest > 0 ? 'btn nasiya' : 'btn'} isOff={isBusy} onTap={() => submit(save, check)}>
        <text>{rest > 0 ? `${t('Qolganini nasiyaga yozish')} · ${money(rest, t)}` : `${t('Sotildi')} · ${money(total, t)}`}</text>
      </Tap>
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
      <text className="bigsum">{money(total, t)}</text>
      <MoneyField label={t('Mijoz berdi')} value={values.given} onChange={set.given} isFocused />
      <view className="chips">
        {notes.map((note) => (
          <Tap key={note} className="chip" onTap={() => set.given(note)}><text>{number(note)}</text></Tap>
        ))}
      </view>
      {given >= total && <text className="p change">{t('Qaytim')}: {money(given - total, t)}</text>}
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(
        () => close({ cash: total }, { onDone: () => nav.back() }),
        () => (given && given < total ? t('Berilgan pul summadan kam.') : ''))}>
        <text>{t('Sotildi')} · {money(total, t)}</text>
      </Tap>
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
      <view className="lossw"><text className="h2">{t('Olish narxidan arzon sotilyapti')}</text></view>
      <view className="ul lossl">
        {lines.map((line) => (
          <view className="li" key={line.name}>
            <text className="b">{line.name}</text>
            <text>
              {t('Sotuv')}: {number(line.total)}
              {hasCost && ` · ${t('Olish narxi')}: ${number(line.cost_total)}`}
            </text>
          </view>
        ))}
      </view>
      {hasCost && <text className="p lossz">{t('Zarar')}: <text className="b">{money(loss, t)}</text></text>}
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" onTap={() => nav.back()}><text>{t("Narxni to'g'rilash")}</text></Tap>
      <Tap className="btn warnb" isOff={isBusy} onTap={agree}><text>{t('Baribir sotish')}</text></Tap>
    </Sheet>
  );
}
