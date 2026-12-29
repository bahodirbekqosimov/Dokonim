// The basket: its lines, saved baskets and the buttons that close the sale.
import { lossLines, stepLine, sumOf } from 'core/basket.js';
import { activeRows } from 'core/data/tables.js';
import { canUndo } from 'core/data/rights.js';
import { money, number, quantity } from 'core/texts/format.js';
import { paymentOfSale } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { Empty } from '../../ui/rows.jsx';
import { useBasket } from './use_basket.js';
import { useCheckout } from './use_checkout.js';
import { Tap } from '../../ui/Tap.jsx';

/** Everything that can be done with a full basket: three big ways of payment and small buttons for the rest. */
function PayButtons() {
  const { t, nav } = useShop();
  const { sellNow } = useCheckout();
  return (
    <>
      <view className="pay3">
        <Tap className="btn" onTap={() => sellNow('cash')}><text>{t('Naqd')}</text></Tap>
        <Tap className="btn kart" onTap={() => sellNow('card')}><text>{t('Karta')}</text></Tap>
        <Tap className="btn nasiya" onTap={() => nav.open('creditCheckout')}><text>{t('Nasiya')}</text></Tap>
      </view>
      <view className="cact">
        <Tap className="btn sm ghost" onTap={() => nav.open('splitCheckout')}><text>{t("Aralash to'lov")}</text></Tap>
        <Tap className="btn sm ghost" onTap={() => nav.open('change')}><text>{t('Qaytim')}</text></Tap>
        <Tap className="btn sm ghost" onTap={() => nav.open('saveBasket', { kind: 'cart' })}>
          <text>{t('Kutib turish')}</text>
        </Tap>
        <Tap className="btn sm ghost" onTap={() => nav.open('saveBasket', { kind: 'quote' })}>
          <text>{t('Smeta')}</text>
        </Tap>
      </view>
    </>
  );
}

/** One line of the basket. Tapping it opens quantity and price. */
function BasketLine({ line, isLoss }) {
  const { t, nav } = useShop();
  const basket = useBasket();
  return (
    <view className="line">
      <Tap className="ln" onTap={() => nav.open('quantity', { lineId: line.id })}>
        <text className="b">{line.name}</text>
        <view>
          <text>{quantity(line.qty)} {t(line.unit)} × {number(line.price)}</text>
          {isLoss && <text className="em losst">{t('Olish narxidan arzon')}</text>}
        </view>
      </Tap>
      <view className="stp">
        <Tap className="step" onTap={() => basket.save(stepLine(basket.lines, line.id, -1))}><text>−</text></Tap>
        <Tap className="step" onTap={() => basket.save(stepLine(basket.lines, line.id, 1))}><text>+</text></Tap>
      </view>
      <text className="b lt">{number(sumOf(line))}</text>
    </view>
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
    <view className="done">
      <text>✓ {t('Sotildi')} · <text className="b">{money(last.total, t)}</text> · {paymentOfSale(last, t)}</text>
      <Tap className="lnk" onTap={() => nav.open('saleView', { id: last.id })}><text>{t("Ko'rish")}</text></Tap>
    </view>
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
    <view className="parks">
      {saved.map((row) => (
        <Tap className="chip pk" key={row.id} onTap={() => take(row)} isOff={basket.lines.length > 0}>
          <text>{row.title || t('Savat')} · {money(row.total, t)}</text>
        </Tap>
      ))}
    </view>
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
    <view className="panel">
      <view className="ph">
        <text className="h2">{t('Savat')} · {lines.length} {t('xil')}</text>
        <Tap className="lnk" onTap={clear}><text>{t('Tozalash')}</text></Tap>
      </view>
      {lines.map((line) => <BasketLine key={line.id} line={line} isLoss={lossNames.includes(line.name)} />)}
      <view className="tot"><text>{t('Jami')}</text><text className="b">{money(total, t)}</text></view>
    </view>
  );
}

/** The sum and the pay buttons between the page and the menu. They do not move when the page is scrolled. */
export function PayBar() {
  const { t } = useShop();
  const { lines, total } = useBasket();
  if (lines.length === 0) return null;
  return (
    <view className="paybar">
      <view className="paybar-sum"><text className="mut">{t('Jami')} · {lines.length} {t('xil')}</text><text className="b">{money(total, t)}</text></view>
      <PayButtons />
    </view>
  );
}
