// The basket: its lines, saved baskets and the buttons that close the sale.
import { lossLines, stepLine, sumOf } from '../../core/basket.js';
import { activeRows } from '../../core/data/tables.js';
import { canUndo } from '../../core/data/rights.js';
import { money, number, quantity } from '../../core/texts/format.js';
import { paymentOfSale } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { Empty } from '../../ui/rows.jsx';
import { useBasket } from './use_basket.js';
import { useCheckout } from './use_checkout.js';

/** Everything that can be done with a full basket: three big ways of payment and small buttons for the rest. */
function PayButtons() {
  const { t, nav } = useShop();
  const { sellNow } = useCheckout();
  return (
    <>
      <div className="pay3">
        <button className="btn" onClick={() => sellNow('cash')}>{t('Naqd')}</button>
        <button className="btn kart" onClick={() => sellNow('card')}>{t('Karta')}</button>
        <button className="btn nasiya" onClick={() => nav.open('creditCheckout')}>{t('Nasiya')}</button>
      </div>
      <div className="cact">
        <button className="btn sm ghost" onClick={() => nav.open('splitCheckout')}>{t("Aralash to'lov")}</button>
        <button className="btn sm ghost" onClick={() => nav.open('change')}>{t('Qaytim')}</button>
        <button className="btn sm ghost" onClick={() => nav.open('saveBasket', { kind: 'cart' })}>
          {t('Kutib turish')}
        </button>
        <button className="btn sm ghost" onClick={() => nav.open('saveBasket', { kind: 'quote' })}>
          {t('Smeta')}
        </button>
      </div>
    </>
  );
}

/** One line of the basket. Tapping it opens quantity and price. */
function BasketLine({ line, isLoss }) {
  const { t, nav } = useShop();
  const basket = useBasket();
  return (
    <div className="line">
      <button className="ln" onClick={() => nav.open('quantity', { lineId: line.id })}>
        <b>{line.name}</b>
        <span>
          {quantity(line.qty)} {t(line.unit)} × {number(line.price)}
          {isLoss && <em className="losst">{t('Olish narxidan arzon')}</em>}
        </span>
      </button>
      <div className="stp">
        <button aria-label={t('Kamaytirish')} onClick={() => basket.save(stepLine(basket.lines, line.id, -1))}>−</button>
        <button aria-label={t("Ko'paytirish")} onClick={() => basket.save(stepLine(basket.lines, line.id, 1))}>+</button>
      </div>
      <b className="lt">{number(sumOf(line))}</b>
    </div>
  );
}

/** The last sale of this person today with a quick way to cancel it. */
function LastSale() {
  const { t, nav, tables, user, branch, settings } = useShop();
  const last = activeRows(tables, 'sales')
    .filter((sale) => sale.created_by === user.id && sale.branch_id === branch.id
      && Date.now() - Date.parse(sale.happened_at) < 15 * 60 * 1000)
    .sort((one, two) => two.happened_at.localeCompare(one.happened_at))[0];
  if (!last || !canUndo(last, user, settings.sellers_can_edit_sales)) return null;
  return (
    <div className="done">
      <span>✓ {t('Sotildi')} · <b>{money(last.total, t)}</b> · {paymentOfSale(last, t)}</span>
      <button className="lnk" onClick={() => nav.open('saleView', { id: last.id })}>{t("Ko'rish")}</button>
    </div>
  );
}

/** Baskets put aside while other customers are served. */
export function SavedBaskets() {
  const { t, tables, branch, act, newId } = useShop();
  const basket = useBasket();
  const saved = activeRows(tables, 'baskets')
    .filter((row) => row.kind === 'cart' && row.branch_id === branch.id);
  if (saved.length === 0) return null;
  const take = async (row) => {
    if (basket.lines.length > 0) return; // the open basket must be closed or put aside first
    await basket.save(row.lines.map((line) => ({ ...line, id: newId() })));
    await act('basket.delete', { id: row.id });
  };
  return (
    <div className="parks">
      {saved.map((row) => (
        <button className="chip pk" key={row.id} onClick={() => take(row)} disabled={basket.lines.length > 0}>
          {row.title || t('Savat')}<span>{money(row.total, t)}</span>
        </button>
      ))}
    </div>
  );
}

/** The panel with the lines. */
export function BasketPanel() {
  const { t, tables, seesCost } = useShop();
  const { lines, total, clear } = useBasket();
  if (lines.length === 0) {
    return (
      <>
        <LastSale />
        <Empty title={t("Savat bo'sh")}>{t('Tugmani bosing yoki mol nomini yozing. Kalkulyator kerak emas.')}</Empty>
      </>
    );
  }
  const lossNames = seesCost ? lossLines(lines, tables.items).map((line) => line.name) : [];
  return (
    <div className="panel">
      <div className="ph">
        <h2>{t('Savat')} · {lines.length} {t('xil')}</h2>
        <button className="lnk" onClick={clear}>{t('Tozalash')}</button>
      </div>
      {lines.map((line) => <BasketLine key={line.id} line={line} isLoss={lossNames.includes(line.name)} />)}
      <div className="tot"><span>{t('Jami')}</span><b>{money(total, t)}</b></div>
      <div className="pay"><PayButtons /></div>
    </div>
  );
}

/** The same buttons fixed at the bottom of a phone. */
export function PayBar() {
  const { t } = useShop();
  const { lines, total } = useBasket();
  if (lines.length === 0) return null;
  return (
    <div className="paybar on">
      <div className="s"><small>{t('Jami')} · {lines.length} {t('xil')}</small><b>{money(total, t)}</b></div>
      <PayButtons />
    </div>
  );
}
