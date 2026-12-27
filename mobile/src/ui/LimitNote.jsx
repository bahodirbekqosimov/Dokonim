// Warning when a customer goes over the credit limit.
import { money } from 'core/texts/format.js';
import { useShop } from './context.jsx';

/** Tells about the limit. `problem` comes from checkLimit() in core/data/customers.js. */
export function LimitNote({ problem }) {
  const { t } = useShop();
  if (!problem) return null;
  return (
    <view className="lossw in">
      <text className="b">{problem.isBlocked ? t("Nasiya chegarasidan oshib ketdi.") : t('Qarz chegarasidan oshadi!')}</text>
      <text className="p sm">
        {t('Qarz chegarasi')}: {money(problem.limit, t)}. {t('Yangi qarzi')}: {money(problem.newDebt, t)}.
      </text>
      {!problem.isBlocked && <text className="p sm">{t("Baribir yozish uchun tugmani yana bir marta bosing.")}</text>}
    </view>
  );
}
