// Instalment plans of a customer with their monthly schedule.
import { debtOf } from 'core/data/ledger.js';
import { dayName, money, number } from 'core/texts/format.js';
import { mark } from 'core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Tap } from '../../ui/Tap.jsx';

const STATUS = { paid: mark("To'landi"), late: mark('Kechikdi'), today: mark('Bugun'), waiting: mark('Kutilmoqda') };

/** The table of months. Late and today's months are coloured. */
export function MonthTable({ rows }) {
  const { t } = useShop();
  return (
    <view className="ovx">
      <view className="table tbl">
        <view className="thead">
          <view className="tr"><text className="th">№</text><text className="th">{t('Sana')}</text><text className="th r">{t('Summa')}</text><text className="th">{t('Holati')}</text></view>
        </view>
        <view className="tbody">
          {rows.map((row, index) => (
            <view key={row.due} className={`tr ${['late', 'today'].includes(row.status) ? 'hot' : ''}`}>
              <text className="td">{index + 1}</text><text className="td">{dayName(row.due, t)}</text>
              <text className="td r">{number(row.amount)}</text>
              <text className="td">{t(STATUS[row.status])}{row.paid > 0 && row.paid < row.amount && ` (${number(row.paid)})`}</text>
            </view>
          ))}
        </view>
      </view>
    </view>
  );
}

/** One plan: price, what is left, progress and a payment button. */
function PlanCard({ plan, state, customerId }) {
  const { t, nav, tables, branches, branchName } = useShop();
  const sale = tables.sales.get(plan.sale_id);
  const price = sale?.total ?? state.left;
  const percent = Math.round(((price - state.left) / price) * 100);
  const due = state.late + state.today;
  return (
    <view className="plan">
      <view className="hh">
        <text className="b">{plan.number ?? t('Yangi')}</text>
        {branches.length > 1 && <text className="tag">{branchName(plan.branch_id)}</text>}
        <text className="mut sm">{plan.title}</text>
      </view>
      <view className="split">
        <view><text>{t('Narxi')}</text><text className="b">{money(price, t)}</text></view>
        <view><text>{t('Qoldi')}</text><text className={`b ${state.left > 0 ? 'coral' : 'green'}`}>{money(state.left, t)}</text></view>
      </view>
      <view className="bars">
        <view className="br">
          <text className="mut sm">{t("To'langan")} {percent}% · {plan.schedule.length} {t('oy')}</text><view />
          <text className="tr"><text className="i" style={{ width: `${percent}%` }} /></text>
        </view>
      </view>
      <MonthTable rows={state.rows} />
      {state.left > 0 ? (
        <Tap className="btn mt" onTap={() => nav.open('payment', { id: customerId, planId: plan.id })}>
          <text>{t("To'lov oldim")}{due > 0 && ` · ${money(due, t)}`}</text>
        </Tap>
      ) : <text className="ok-line">✓ {t("Shartnoma bo'yicha hammasi to'landi")}</text>}
    </view>
  );
}

/** All plans of a customer, or nothing. */
export function PlanCards({ customerId }) {
  const { t, debts } = useShop();
  const plans = [...debtOf(debts, customerId).branches.values()].flatMap((branch) => branch.plans);
  if (plans.length === 0) return null;
  return (
    <>
      <text className="h2 mt">{t("Muddatli to'lov")}</text>
      {plans.map(({ plan, state }) => (
        <PlanCard key={plan.id} plan={plan} state={state} customerId={customerId} />
      ))}
    </>
  );
}
