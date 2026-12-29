// "Bo'lib sotish": an expensive thing is sold in monthly parts, without interest.
import { useState } from 'react';
import { checkLimit } from '../../core/data/customers.js';
import { addMonths, nowIso } from '../../core/dates.js';
import { planState, makeSchedule } from '../../core/rules/plan.js';
import { useShop } from '../../ui/context.jsx';
import { CustomerPicker, pickerProblem, savePicked } from '../../ui/CustomerPicker.jsx';
import { Choice, Field, MoneyField } from '../../ui/fields.jsx';
import { useFocusWhen, useForm } from '../../ui/form.js';
import { LimitNote } from '../../ui/LimitNote.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { MonthTable } from './PlanCards.jsx';

const MONTH_CHOICES = [3, 4, 6, 9, 12];

/** The form. `lines` and `total` are given when a basket is sold in parts. */
export function PlanForm({ customerId = null, lines = null, total = 0, onSaved }) {
  const shop = useShop();
  const { t, nav, tables, debts, settings, branch, act, newId, show, day } = shop;
  const { values, set, change, error, isBusy, submit } = useForm({
    title: '', price: total || '', paid: '', months: 6, first: addMonths(day, 1),
    person: customerId ? { id: customerId } : null,
  });
  const [limitProblem, setLimitProblem] = useState(null);
  const rest = Math.max(0, (values.price || 0) - (values.paid || 0));
  const customer = values.person?.id ? tables.customers.get(values.person.id) : null;
  const titleField = useFocusWhen(Boolean(customer) && !values.title);

  const check = () => {
    const problem = pickerProblem(values.person, t);
    if (problem) return problem;
    if (!lines && values.title.trim().length < 2) return t('Mol nomini yozing.');
    if (!values.price) return t('Narxini yozing.');
    if (rest <= 0) return t("Boshlang'ich to'lov narxdan kam bo'lsin.");
    return values.first ? '' : t("Birinchi to'lov kunini tanlang.");
  };

  const save = async () => {
    const problem = customer && checkLimit(customer, debts, rest, settings);
    if (problem && (problem.isBlocked || !limitProblem)) {
      setLimitProblem(problem);
      nav.setUnsaved(true);
      return;
    }
    const id = await savePicked(values.person, shop);
    const time = nowIso();
    await act('plan.add', {
      id: newId(), happened_at: time, title: values.title.trim(), months: values.months,
      first_due: values.first, sale: {
        id: newId(), happened_at: time, branch_id: branch.id, customer_id: id,
        paid_cash: values.paid || 0, allow_over_limit: Boolean(problem), allow_loss: true,
        lines: lines ?? [{ id: newId(), name: values.title.trim(), qty: 1, price: values.price }],
      },
    });
    onSaved?.();
    show(t('Shartnoma yozildi'));
    if (customerId) nav.back();
    else nav.replace('customer', { id });
  };

  return (
    <Sheet title={t("Bo'lib sotish")}>
      {customerId ? <p className="mt"><b>{customer.name}</b></p>
        : <CustomerPicker value={values.person} onChange={(person) => change({ person })} />}
      {!lines && (
        <>
          <Field label={t('Nima sotildi')} value={values.title} onChange={set.title} maxLength={200}
            placeholder={t('Masalan: muzlatgich')} ref={titleField} />
          <MoneyField label={`${t('Narxi')}, ${t("so'm")}`} value={values.price} onChange={set.price} />
        </>
      )}
      <MoneyField label={`${t("Boshlang'ich to'lov")}, ${t("so'm")}`} value={values.paid}
        onChange={set.paid} placeholder="0" />
      <Choice label={t('Necha oyga')} value={values.months} onChange={set.months}
        options={MONTH_CHOICES.map((months) => ({ value: months, label: `${months} ${t('oy')}` }))} />
      <Field label={t("Birinchi to'lov kuni")} type="date" value={values.first} onChange={set.first} min={day} />
      {rest > 0 && values.first && (
        <MonthTable rows={planState(makeSchedule(rest, values.months, values.first), 0, day).rows} />
      )}
      <LimitNote problem={limitProblem} />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy || limitProblem?.isBlocked} onClick={() => submit(save, check)}>
        {limitProblem ? t('Baribir yozish') : t('Shartnomani yozish')}
      </button>
    </Sheet>
  );
}
