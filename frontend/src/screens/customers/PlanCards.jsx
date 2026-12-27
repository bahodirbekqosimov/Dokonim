// Instalment plans of a customer with their monthly schedule.
import { debtOf } from '../../core/data/ledger.js';
import { dayName, money, number } from '../../core/texts/format.js';
import { mark } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';

const STATUS = { paid: mark("To'landi"), late: mark('Kechikdi'), today: mark('Bugun'), waiting: mark('Kutilmoqda') };

/** The table of months. Late and today's months are coloured. */
export function MonthTable({ rows }) {
  const { t } = useShop();
  return (
    <div className="ovx">
      <table className="tbl">
        <thead>
          <tr><th>№</th><th>{t('Sana')}</th><th className="r">{t('Summa')}</th><th>{t('Holati')}</th></tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.due} className={['late', 'today'].includes(row.status) ? 'hot' : ''}>
              <td>{index + 1}</td><td>{dayName(row.due, t)}</td>
              <td className="r">{number(row.amount)}</td>
              <td>{t(STATUS[row.status])}{row.paid > 0 && row.paid < row.amount && ` (${number(row.paid)})`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
    <div className="plan">
      <div className="hh">
        <b>{plan.number ?? t('Yangi')}</b>
        {branches.length > 1 && <span className="tag">{branchName(plan.branch_id)}</span>}
        <span className="mut sm">{plan.title}</span>
      </div>
      <div className="split">
        <div><span>{t('Narxi')}</span><b>{money(price, t)}</b></div>
        <div><span>{t('Qoldi')}</span><b className={state.left > 0 ? 'coral' : 'green'}>{money(state.left, t)}</b></div>
      </div>
      <div className="bars">
        <div className="br">
          <span className="mut sm">{t("To'langan")} {percent}% · {plan.schedule.length} {t('oy')}</span><span />
          <div className="tr"><i style={{ width: `${percent}%` }} /></div>
        </div>
      </div>
      <MonthTable rows={state.rows} />
      {state.left > 0 ? (
        <button className="btn mt" onClick={() => nav.open('payment', { id: customerId, planId: plan.id })}>
          {t("To'lov oldim")}{due > 0 && ` · ${money(due, t)}`}
        </button>
      ) : <div className="ok-line">✓ {t("Shartnoma bo'yicha hammasi to'landi")}</div>}
    </div>
  );
}

/** All plans of a customer, or nothing. */
export function PlanCards({ customerId }) {
  const { t, debts } = useShop();
  const plans = [...debtOf(debts, customerId).branches.values()].flatMap((branch) => branch.plans);
  if (plans.length === 0) return null;
  return (
    <>
      <h2 className="mt">{t("Muddatli to'lov")}</h2>
      {plans.map(({ plan, state }) => (
        <PlanCard key={plan.id} plan={plan} state={state} customerId={customerId} />
      ))}
    </>
  );
}
