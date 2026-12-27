// Goods that are running out, with a ready order for the supplier.
import { lowItems } from '../../core/data/goods.js';
import { quantity } from '../../core/texts/format.js';
import { orderText, shopTitle } from '../../core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Sheet } from '../../ui/Sheet.jsx';

/** The window. */
export function LowGoodsSheet() {
  const { t, tables, state, branch, branches } = useShop();
  const low = lowItems(tables, branch.id);
  if (low.length === 0) {
    return (
      <Sheet title={t('Kam qolgan tovar')}>
        <div className="ok-line">✓ {t('Hamma tovar yetarli. Kam qolsa shu yerda chiqadi.')}</div>
        <p className="mut sm">{t("Har bir mol uchun «Kam qolsa ogohlantirish» sonini Mollar bo'limida yozasiz.")}</p>
      </Sheet>
    );
  }
  const text = orderText({ shop: shopTitle(state.session.account, branch, branches),
    rows: low.map(({ item, name, order }) => ({ name, amount: order, unit: item.unit })) }, t);
  return (
    <Sheet title={`${t('Kam qolgan tovar')} · ${low.length}`}>
      {low.map(({ item, name, order }) => (
        <div className="lp" key={item.id}>
          <span>
            <b>{name}</b>
            <small>{t('qoldiq')} {quantity(item.stock)} · {t('eng kami')} {quantity(item.min_stock)}</small>
          </span>
          <b>{quantity(order)} {t(item.unit)}</b>
        </div>
      ))}
      <h3 className="lbl">{t("Ta'minotchiga buyurtma")}</h3>
      <pre className="share">{text}</pre>
      <SendButtons text={text} />
    </Sheet>
  );
}
