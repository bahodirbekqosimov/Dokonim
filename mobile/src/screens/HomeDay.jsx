// Lower part of the home screen: today's sales, expenses and goods that are running out.
import { lowItems } from 'core/data/goods.js';
import { dayReport } from 'core/data/report.js';
import { money } from 'core/texts/format.js';
import { useShop } from '../ui/context.jsx';
import { Tap } from '../ui/Tap.jsx';

/** A wide button with a small title and a number. */
function DayButton({ title, value, more, onClick, tone = '' }) {
  return (
    <Tap className={`today ${tone}`} onTap={onClick}>
      <view><text className="mut sm">{title}</text>{'\n'}<text className="b">{value}</text></view>
      <text className="lnk">{more} →</text>
    </Tap>
  );
}

/** Sales and expenses of today in this branch. */
export function DayBlock() {
  const { t, nav, tables, day, branch, isOwner } = useShop();
  const report = dayReport(tables, { first: day, last: day, branchId: branch?.id });
  return (
    <>
      <DayButton title={t('Bugungi savdo')} value={money(report.revenue, t)} more={t('Savdo')}
        onClick={() => nav.goTo('sale')} />
      <DayButton title={t('Bugungi xarajat')} value={money(report.expenses, t)} more={t('Kassa')}
        onClick={() => nav.goTo('cash')} />
      {isOwner && (
        <DayButton title={t('Kun yakuni')} value={t('Bugungi hisobot')} more={t('Hisobot')}
          onClick={() => nav.goTo('report')} />
      )}
    </>
  );
}

/** A warning when some goods are running out. */
export function LowGoods() {
  const { t, nav, tables, branch } = useShop();
  const low = branch ? lowItems(tables, branch.id) : [];
  if (low.length === 0) return null;
  return (
    <DayButton tone="warnl" title={t('Mol tugayapti')} value={`${low.length} ${t('xil')}`}
      more={t("Ko'rish")} onClick={() => nav.open('lowGoods')} />
  );
}
