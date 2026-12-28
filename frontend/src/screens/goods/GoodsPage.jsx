// List of goods with prices, stock and categories.
import { useState } from 'react';
import tradeTypes from '../../core/catalog/trade_types.json';
import { categoriesOf, listItems, namesWithSizes, sizesOf } from '../../core/data/goods.js';
import { activeRows } from '../../core/data/tables.js';
import { money, number, quantity } from '../../core/texts/format.js';
import { findByName } from '../../core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { SearchField } from '../../ui/fields.jsx';
import { Empty, PageHead } from '../../ui/rows.jsx';

/** One product: category, sizes, stock and price. */
function GoodsRow({ item, sizes, onClick }) {
  const { t } = useShop();
  const parts = sizes.length > 0 ? sizes : [item];
  const isLow = parts.some((one) => one.tracks_stock && one.min_stock > 0 && one.stock <= one.min_stock);
  const stock = parts.filter((one) => one.tracks_stock).reduce((sum, one) => sum + one.stock, 0);
  const about = [
    item.category, sizes.map((size) => size.name).join(', '),
    parts.some((one) => one.tracks_stock) && `${t('qoldiq')} ${quantity(stock)} ${t(item.unit)}`,
    item.units.map((unit) => `1 ${t(unit.name)} = ${quantity(Number(unit.size))} ${t(item.unit)}`).join(', '),
  ].filter(Boolean).join(' · ');
  const price = sizes.length > 0
    ? `${number(Math.min(...sizes.map((size) => size.price)))}+` : money(item.price, t);
  return (
    <button className="irow" onClick={onClick}>
      <span>
        <b>{item.name} {isLow && <span className="tag lowt">{t('kam qoldi')}</span>}</b>
        <small>{about}{item.is_waiting && <span className="waiting"> · {t('yuborilmagan')}</span>}</small>
      </span>
      <b className="right">{price}<small>/ {t(item.unit)}</small></b>
    </button>
  );
}

/** Deliveries of sellers that still have no price. */
function NeedsPrice() {
  const { t, nav, tables, branch, seesCost } = useShop();
  const rows = seesCost ? activeRows(tables, 'stock_ins')
    .filter((row) => row.needs_price && row.branch_id === branch.id) : [];
  if (rows.length === 0) return null;
  return (
    <div className="qnote">
      <h2>{t('Narxi yozilmagan kirimlar')}</h2>
      {rows.map((row) => (
        <button className="lp" key={row.id} onClick={() => nav.open('stockInPrices', { id: row.id })}>
          <span><b>{row.lines.map((line) => line.name).join(', ')}</b><small>№ {row.number ?? '—'}</small></span>
          <span className="lnk">{t('Narxini yozish')} →</span>
        </button>
      ))}
    </div>
  );
}

/** Adds the usual goods of the shop's trade, so the owner does not start from an empty list. */
function SampleGoods() {
  const { t, branch, act, newId, show } = useShop();
  const types = tradeTypes.filter((type) => branch.trade_types.includes(type.key) && type.goods.length > 0);
  if (types.length === 0) return null;
  const add = async (type) => {
    for (const { name, price, unit, category } of type.goods) {
      await act('item.save', { id: newId(), branch_id: branch.id, name: t(name), price, unit,
        category: t(category), tracks_stock: false });
    }
    show(`${t("Qo'shildi")}: ${type.goods.length}`);
  };
  return types.map((type) => (
    <button key={type.key} className="btn ghost mt" onClick={() => add(type)}>
      + {t(type.name)}: {t('tayyor ro\'yxat')} ({type.goods.length})
    </button>
  ));
}

/** The page. */
export function GoodsPage() {
  const { t, nav, tables, branch, isOwner } = useShop();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(null);
  const items = listItems(tables, branch.id);
  const main = items.filter((item) => !item.parent_id);
  const categories = categoriesOf(main);
  const inCategory = main.filter((item) => !category || item.category === category);
  const names = search.trim() ? namesWithSizes(items) : null;
  const shown = names ? findByName(inCategory, search, (item) => names.get(item.id)) : inCategory;
  const open = (item) => nav.open(isOwner ? 'itemForm' : 'quantity',
    isOwner ? { id: item.id } : { itemId: item.id });
  return (
    <>
      <PageHead title={t('Mollar')}>
        <button className="btn sm ghost" onClick={() => nav.open('lowGoods')}>{t('Kam qolgan')}</button>
        <button className="btn sm ghost" onClick={() => nav.open('stockIn')}>{t('Mol keldi')}</button>
        {isOwner && <button className="btn sm" onClick={() => nav.open('itemForm')}>+ {t('Mol')}</button>}
      </PageHead>
      <NeedsPrice />
      <div className="mt"><SearchField value={search} onChange={setSearch} label={t('Mol qidirish')} /></div>
      {categories.length > 0 && (
        <div className="chips">
          <button className="chip" aria-pressed={!category} onClick={() => setCategory(null)}>{t('Hammasi')}</button>
          {categories.map((name) => (
            <button key={name} className="chip" aria-pressed={category === name}
              onClick={() => setCategory(name)}>{name}</button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <div className="mt">
          <Empty title={main.length === 0 ? t("Hali mol yo'q") : t('Topilmadi')}>
            {isOwner && t("«+ Mol» tugmasi bilan qo'shing.")}
          </Empty>
          {main.length === 0 && isOwner && <SampleGoods />}
        </div>
      ) : (
        <div className="box2 mt">
          {shown.map((item) => (
            <GoodsRow key={item.id} item={item} sizes={sizesOf(items, item.id)} onClick={() => open(item)} />
          ))}
        </div>
      )}
    </>
  );
}
