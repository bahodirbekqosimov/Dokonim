// "Qarzga yozish": a debt written as one sum, without choosing goods. As in a paper notebook: first who, then how much.
import { useState } from 'react';
import { checkLimit } from '../../core/data/customers.js';
import { debtOf } from '../../core/data/ledger.js';
import { nowIso } from '../../core/dates.js';
import { money } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { CustomerPicker, pickerProblem, savePicked } from '../../ui/CustomerPicker.jsx';
import { DueField } from '../../ui/DueField.jsx';
import { Field, MoneyField } from '../../ui/fields.jsx';
import { useFocusWhen, useForm } from '../../ui/form.js';
import { LimitNote } from '../../ui/LimitNote.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** The form. `customerId` is given when it is opened from a customer's page. */
export function CreditForm({ customerId = null }) {
  const shop = useShop();
  const { t, nav, tables, debts, settings, branch, act, newId, show } = shop;
  const { values, set, change, error, isBusy, submit } = useForm({
    sum: '', what: '', paid: '', due: null, person: customerId ? { id: customerId } : null,
  });
  const [isPaidOpen, setPaidOpen] = useState(false);
  const [isDateOpen, setDateOpen] = useState(false);
  const [limitProblem, setLimitProblem] = useState(null);

  const credit = Math.max(0, (values.sum || 0) - (values.paid || 0));
  const customer = values.person?.id ? tables.customers.get(values.person.id) : null;
  const oldDebt = customer ? debtOf(debts, customer.id).debt : 0;
  const sumField = useFocusWhen(Boolean(customer) && !values.sum);

  const check = () => {
    const problem = pickerProblem(values.person, t);
    if (problem) return problem;
    if (!values.sum) return t('Summani yozing.');
    return credit <= 0 ? t("Hozir to'lagani summadan kam bo'lsin.") : '';
  };

  const save = async () => {
    const problem = customer && checkLimit(customer, debts, credit, settings);
    // The first press shows the warning, the second one saves (if the owner allows it).
    if (problem && (problem.isBlocked || !limitProblem)) {
      setLimitProblem(problem);
      nav.setUnsaved(true);
      return;
    }
    const id = await savePicked(values.person, shop);
    await act('sale.add', {
      id: newId(), happened_at: nowIso(), branch_id: branch.id, customer_id: id,
      lines: [{ id: newId(), name: values.what.trim() || t('Nasiya'), qty: 1, price: values.sum }],
      paid_cash: values.paid || 0, due_date: values.due, allow_over_limit: Boolean(problem),
    });
    show(`${t('Qarzga yozildi')}: ${money(credit, t)}`);
    if (customerId) nav.back();
    else nav.replace('customer', { id });
  };

  const choosePerson = (person) => {
    setLimitProblem(null);
    change({ person });
  };

  return (
    <Sheet title={t('Qarzga yozish')}>
      {customerId ? <p className="mt"><b>{customer.name}</b></p>
        : <CustomerPicker value={values.person} onChange={choosePerson} />}
      {customer && (
        <p className="mut sm mt">
          {t('Hozirgi qarzi')}: {money(oldDebt, t)}{credit > 0 && ` → ${money(oldDebt + credit, t)}`}
        </p>
      )}
      <MoneyField big label={`${t('Summa')}, ${t("so'm")}`} value={values.sum} onChange={set.sum}
        placeholder="0" ref={sumField} />
      <Field label={t('Nima oldi (ixtiyoriy)')} value={values.what} onChange={set.what} maxLength={120}
        placeholder={t("Masalan: 2 qop un, 1 yog'")} />
      {isPaidOpen ? (
        <MoneyField label={t("Hozir to'ladi (ixtiyoriy)")} value={values.paid} onChange={set.paid}
          placeholder="0" autoFocus />
      ) : (
        <button type="button" className="lnk" onClick={() => setPaidOpen(true)}>
          + {t("Hozir bir qismini to'ladi")}
        </button>
      )}
      <DueField value={values.due} onChange={set.due} isDateOpen={isDateOpen} onDateOpen={setDateOpen} />
      <LimitNote problem={limitProblem} />
      <ErrorText>{error}</ErrorText>
      <button className="btn nasiya" disabled={isBusy || limitProblem?.isBlocked}
        onClick={() => submit(save, check)}>
        {limitProblem ? t('Baribir yozish') : t('Qarzga yozish')}
      </button>
    </Sheet>
  );
}
