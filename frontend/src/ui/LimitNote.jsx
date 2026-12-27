// Warning when a customer goes over the credit limit.
import { money } from '../core/texts/format.js';
import { useShop } from './context.jsx';

/** Tells about the limit. `problem` comes from checkLimit() in core/data/customers.js. */
export function LimitNote({ problem }) {
  const { t } = useShop();
  if (!problem) return null;
  return (
    <div className="lossw in" role="alert">
      <b>{problem.isBlocked ? t("Nasiya chegarasidan oshib ketdi.") : t('Qarz chegarasidan oshadi!')}</b>
      <p className="sm">
        {t('Qarz chegarasi')}: {money(problem.limit, t)}. {t('Yangi qarzi')}: {money(problem.newDebt, t)}.
      </p>
      {!problem.isBlocked && <p className="sm">{t("Baribir yozish uchun tugmani yana bir marta bosing.")}</p>}
    </div>
  );
}
