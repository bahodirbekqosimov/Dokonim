// List of goods with prices, stock and categories.
import { useState } from '@lynx-js/react';
import tradeTypes from 'core/catalog/trade_types.json';
import { categoriesOf, listItems, namesWithSizes, sizesOf } from 'core/data/goods.js';
import { activeRows } from 'core/data/tables.js';
import { money, number, quantity } from 'core/texts/format.js';
import { findByName } from 'core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { SearchField } from '../../ui/fields.jsx';
import { LongList } from '../../ui/LongList.jsx';
import { Empty, PageHead } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
    <Tap className="irow" onTap={onClick}>
      <view>
        <view className="b"><text>{item.name}</text> {isLow && <text className="tag lowt">{t('kam qoldi')}</text>}</view>
        <view className="small"><text>{about}</text>{item.is_waiting && <text className="waiting"> · {t('yuborilmagan')}</text>}</view>
      </view>
      <view className="b right"><text>{price}</text><text className="small">/ {t(item.unit)}</text></view>
    </Tap>
  );
}

/** Deliveries of sellers that still have no price. */
function NeedsPrice() {
  const { t, nav, tables, branch, seesCost } = useShop();
  const rows = seesCost ? activeRows(tables, 'stock_ins')
    .filter((row) => row.needs_price && row.branch_id === branch.id) : [];
  if (rows.length === 0) return null;
  return (
    <view className="qnote">
      <text className="h2">{t('Narxi yozilmagan kirimlar')}</text>
      {rows.map((row) => (
        <Tap className="lp" key={row.id} onTap={() => nav.open('stockInPrices', { id: row.id })}>
          <view><text className="b">{row.lines.map((line) => line.name).join(', ')}</text><text className="small">№ {row.number ?? '—'}</text></view>
          <text className="lnk">{t('Narxini yozish')} →</text>
        </Tap>
      ))}
    </view>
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
    <Tap key={type.key} className="btn ghost mt" onTap={() => add(type)}>
      <text>+ {t(type.name)}: {t('tayyor ro\'yxat')} ({type.goods.length})</text>
    </Tap>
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
        <Tap className="btn sm ghost" onTap={() => nav.open('lowGoods')}><text>{t('Kam qolgan')}</text></Tap>
        <Tap className="btn sm ghost" onTap={() => nav.open('stockIn')}><text>{t('Mol keldi')}</text></Tap>
        {isOwner && <Tap className="btn sm" onTap={() => nav.open('itemForm')}><text>+ {t('Mol')}</text></Tap>}
      </PageHead>
      <NeedsPrice />
      <view className="mt"><SearchField value={search} onChange={setSearch} label={t('Mol qidirish')} /></view>
      {categories.length > 0 && (
        <view className="chips">
          <Tap className="chip" isOn={!category} onTap={() => setCategory(null)}><text>{t('Hammasi')}</text></Tap>
          {categories.map((name) => (
            <Tap key={name} className="chip" isOn={category === name}
              onTap={() => setCategory(name)}><text>{name}</text></Tap>
          ))}
        </view>
      )}
      {shown.length === 0 ? (
        <view className="mt">
          <Empty title={main.length === 0 ? t("Hali mol yo'q") : t('Topilmadi')}>
            {isOwner && t("«+ Mol» tugmasi bilan qo'shing.")}
          </Empty>
          {main.length === 0 && isOwner && <SampleGoods />}
        </view>
      ) : (
        <LongList className="box2 mt" rows={shown} draw={(item) => (
          <GoodsRow key={item.id} item={item} sizes={sizesOf(items, item.id)} onClick={() => open(item)} />
        )} />
      )}
    </>
  );
}
