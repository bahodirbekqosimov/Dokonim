// "To'lov olish": a customer pays the debt, fully or partly. Then the receipt can be sent.
import { listCustomers } from '../../core/data/customers.js';
import { debtOf } from '../../core/data/ledger.js';
import { nowIso } from '../../core/dates.js';
import { useState } from 'react';
import { money, number } from '../../core/texts/format.js';
import { paymentReceipt, shopTitle } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, MoneyField, SearchField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { CustomerRow, Empty } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** Everything this customer can pay for: ordinary debt in each branch, and each plan. */
function payableDebts(debts, customerId, branchName, t) {
  const found = [];
  for (const [branchId, debt] of debtOf(debts, customerId).branches) {
    if (debt.ordinary.debt > 0) {
      found.push({ key: branchId, branchId, planId: null, left: debt.ordinary.debt, now: 0,
        label: debt.plans.length > 0 ? `${branchName(branchId)}: ${t('oddiy nasiya')}` : branchName(branchId) });
    }
    for (const { plan, state } of debt.plans) {
      if (state.left > 0) {
        found.push({ key: plan.id, branchId, planId: plan.id, left: state.left,
          now: state.late + state.today, label: `${plan.number ?? ''} ${plan.title}`.trim() });
      }
    }
  }
  return found;
}

/** Step 1 when it is opened from the home screen: who is paying. */
export function PaymentPicker() {
  const { t, nav, tables, debts, day, settings } = useShop();
  const [search, setSearch] = useState('');
  const rows = listCustomers(tables, debts,
    { search, day, reminderDays: settings.reminder_days }).filter((row) => row.debt > 0);
  return (
    <Sheet title={t("Kim to'layapti?")}>
      <div className="mt"><SearchField value={search} onChange={setSearch} label={t('Ism yoki telefon')} /></div>
      {rows.length === 0 ? <div className="mt"><Empty title={t("Qarzdor yo'q")} /></div> : (
        <div className="box2 mt">
          {rows.slice(0, 30).map((row) => (
            <CustomerRow key={row.customer.id} row={row}
              onClick={() => nav.replace('payment', { id: row.customer.id })} />
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** Step 2: how much and how. */
export function PaymentForm({ id, planId = null }) {
  const { t, nav, tables, debts, branch, branchName, act, newId } = useShop();
  const customer = tables.customers.get(id);
  const options = payableDebts(debts, id, branchName, t);
  const first = options.find((option) => option.planId === planId && planId)
    ?? options.find((option) => option.branchId === branch.id) ?? options[0];
  const { values, set, change, error, isBusy, submit } = useForm({
    key: first?.key, sum: '', method: 'cash',
  });
  const chosen = options.find((option) => option.key === values.key);
  if (!chosen) return <Sheet title={t("To'lov olish")}><Empty title={t("Qarzi yo'q")} /></Sheet>;

  const check = () => {
    if (!values.sum) return t('Summani yozing.');
    return values.sum > chosen.left
      ? `${t('Qarzi')} ${money(chosen.left, t)}. ${t("Undan ko'p yozib bo'lmaydi.")}` : '';
  };
  const save = async () => {
    const time = nowIso();
    await act('payment.add', { id: newId(), happened_at: time, branch_id: chosen.branchId,
      customer_id: id, plan_id: chosen.planId, amount: values.sum, method: values.method });
    nav.replace('paymentDone', { id, amount: values.sum, time });
  };

  return (
    <Sheet title={t("To'lov olish")}>
      <p className="mt"><b>{customer.name}</b></p>
      {options.length > 1 && (
        <Choice label={t('Qaysi qarzga')} value={values.key} onChange={(key) => change({ key, sum: '' })}
          options={options.map((option) => ({ value: option.key, label: option.label }))} />
      )}
      <p className="mut mt">
        {t('Bu qarz')}: {money(chosen.left, t)}
        {chosen.now > 0 && ` · ${t("hozir to'lashi kerak")}: ${money(chosen.now, t)}`}
      </p>
      <MoneyField big label={`${t('Summa')}, ${t("so'm")}`} value={values.sum} onChange={set.sum} data-focus />
      <div className="chips">
        {chosen.now > 0 && chosen.now < chosen.left && (
          <button type="button" className="chip" onClick={() => set.sum(chosen.now)}>
            {t('Shu oylik')} {number(chosen.now)}
          </button>
        )}
        <button type="button" className="chip" onClick={() => set.sum(chosen.left)}>
          {t("Hammasini to'ladi")}
        </button>
      </div>
      <Choice label={t("To'lov turi")} value={values.method} onChange={set.method}
        options={[{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }]} />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy} onClick={() => submit(save, check)}>
        {t("To'lovni yozish")}
      </button>
    </Sheet>
  );
}

/** Step 3: what is left, and the receipt. */
export function PaymentDone({ id, amount, time }) {
  const { t, nav, tables, debts, state, branch, branches } = useShop();
  const customer = tables.customers.get(id);
  const { debt } = debtOf(debts, id);
  const text = paymentReceipt({ amount, time, debt,
    shop: shopTitle(state.session.account, branch, branches) }, t);
  return (
    <Sheet title={t("To'lov yozildi")}>
      <p className="mt"><b>{customer.name}</b> · {money(amount, t)}</p>
      <p className="mut">{t('Qolgan qarzi')}</p>
      <div className={debt > 0 ? 'bigsum' : 'bigsum green'}>{money(debt, t)}</div>
      <h3 className="lbl">{t('Kvitansiya yuborish')}</h3>
      <SendButtons phone={customer.phone} text={text} />
      <button className="btn ghost" onClick={() => nav.back()}>{t('Yopish')}</button>
    </Sheet>
  );
}
