// Big buttons of the goods that are sold most often.
import { addLine, productLine, stepLine } from '../../core/basket.js';
import { isPartUnit, unitsOf } from '../../core/catalog/units.js';
import { listItems, saleCounts, sizesOf } from '../../core/data/goods.js';
import { remember } from '../../core/data/tables.js';
import { number, quantity } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Empty } from '../../ui/rows.jsx';
import { useBasket } from './use_basket.js';

const SHOWN = 12;
const countSales = remember(saleCounts);

/** Main products of the branch: the ones chosen by the owner, or the most sold. */
function chosenItems(items, branch, tables) {
  const main = items.filter((item) => !item.parent_id);
  const chosen = (branch.layout?.tiles ?? []).map((id) => main.find((item) => item.id === id))
    .filter(Boolean);
  if (chosen.length > 0) return chosen;
  const counts = countSales(tables);
  const soldOf = (item) => [item, ...sizesOf(items, item.id)]
    .reduce((sum, one) => sum + (counts.get(one.id) ?? 0), 0);
  return [...main].sort((one, two) => soldOf(two) - soldOf(one)).slice(0, SHOWN);
}

/** The buttons. One tap adds a piece; for kilograms and sizes a window opens. */
export function Tiles() {
  const { t, nav, tables, branch, newId, isOwner } = useShop();
  const basket = useBasket();
  const items = listItems(tables, branch.id);
  const shown = chosenItems(items, branch, tables);
  if (shown.length === 0) {
    return (
      <div className="mt">
        <Empty title={t("Hali mol yo'q")}>
          {isOwner ? t("Mol nomini yozing, narxini bir marta kiriting.") : t("Mollarni do'kon egasi qo'shadi.")}
        </Empty>
        {isOwner && <button className="btn mt" onClick={() => nav.open('itemForm')}>+ {t('Yangi mol')}</button>}
      </div>
    );
  }
  const tap = (item) => {
    if (sizesOf(items, item.id).length > 0) nav.open('sizes', { itemId: item.id });
    else if (isPartUnit(item.unit) || item.units.length > 0) nav.open('quantity', { itemId: item.id });
    else basket.save(addLine(basket.lines, productLine({ item, name: item.name }, unitsOf(item)[0], 1, newId())));
  };
  return (
    <>
      <div className="tlh">
        <h3 className="lbl">{t('Tez tugmalar')}</h3>
        {isOwner && <button className="lnk" onClick={() => nav.open('tilePicker')}>{t('Tanlash')}</button>}
      </div>
      <div className="tiles">
        {shown.map((item) => {
          const sizes = sizesOf(items, item.id);
          const ids = [item, ...sizes].map((one) => one.id);
          const lines = basket.lines.filter((line) => ids.includes(line.item_id));
          const amount = lines.reduce((sum, line) => sum + line.qty * line.unit_size, 0);
          const price = sizes.length > 0
            ? `${number(Math.min(...sizes.map((size) => size.price)))}+` : number(item.price);
          return (
            <div className="tw" key={item.id}>
              <button className={amount > 0 ? 'tile on' : 'tile'} onClick={() => tap(item)}>
                <b>{item.name}</b><span>{price} / {t(item.unit)}</span>
                {amount > 0 && <i>{quantity(amount)}</i>}
              </button>
              {amount > 0 && (
                <button className="tmin" aria-label={`${t('Kamaytirish')}: ${item.name}`}
                  onClick={() => basket.save(stepLine(basket.lines, lines.at(-1).id, -1))}>−</button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
