// "To'lov olish": a customer pays the debt, fully or partly. Then the receipt can be sent.
import { listCustomers } from 'core/data/customers.js';
import { debtOf } from 'core/data/ledger.js';
import { nowIso } from 'core/dates.js';
import { useState } from '@lynx-js/react';
import { money, number } from 'core/texts/format.js';
import { paymentReceipt, shopTitle } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, MoneyField, SearchField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { CustomerRow, Empty } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
      <view className="mt"><SearchField value={search} onChange={setSearch} label={t('Ism yoki telefon')} /></view>
      {rows.length === 0 ? <view className="mt"><Empty title={t("Qarzdor yo'q")} /></view> : (
        <view className="box2 mt">
          {rows.slice(0, 30).map((row) => (
            <CustomerRow key={row.customer.id} row={row}
              onClick={() => nav.replace('payment', { id: row.customer.id })} />
          ))}
        </view>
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
      <text className="p mt"><text className="b">{customer.name}</text></text>
      {options.length > 1 && (
        <Choice label={t('Qaysi qarzga')} value={values.key} onChange={(key) => change({ key, sum: '' })}
          options={options.map((option) => ({ value: option.key, label: option.label }))} />
      )}
      <text className="p mut mt">
        {t('Bu qarz')}: {money(chosen.left, t)}
        {chosen.now > 0 && ` · ${t("hozir to'lashi kerak")}: ${money(chosen.now, t)}`}
      </text>
      <MoneyField big label={`${t('Summa')}, ${t("so'm")}`} value={values.sum} onChange={set.sum} isFocused />
      <view className="chips">
        {chosen.now > 0 && chosen.now < chosen.left && (
          <Tap className="chip" onTap={() => set.sum(chosen.now)}>
            <text>{t('Shu oylik')} {number(chosen.now)}</text>
          </Tap>
        )}
        <Tap className="chip" onTap={() => set.sum(chosen.left)}>
          <text>{t("Hammasini to'ladi")}</text>
        </Tap>
      </view>
      <Choice label={t("To'lov turi")} value={values.method} onChange={set.method}
        options={[{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }]} />
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}>
        <text>{t("To'lovni yozish")}</text>
      </Tap>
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
      <text className="p mt"><text className="b">{customer.name}</text> · {money(amount, t)}</text>
      <text className="p mut">{t('Qolgan qarzi')}</text>
      <text className={debt > 0 ? 'bigsum' : 'bigsum green'}>{money(debt, t)}</text>
      <text className="h3 lbl">{t('Kvitansiya yuborish')}</text>
      <SendButtons name={customer.name} phone={customer.phone} text={text} />
      <Tap className="btn ghost" onTap={() => nav.back()}><text>{t('Yopish')}</text></Tap>
    </Sheet>
  );
}
