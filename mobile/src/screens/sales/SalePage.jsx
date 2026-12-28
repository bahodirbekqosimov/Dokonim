// Selling: find goods, collect a basket and close it with cash, card or credit.
import { useState } from '@lynx-js/react';
import { basketTotal } from 'core/basket.js';
import { addLine } from 'core/basket.js';
import { findByBarcode, sellableItems } from 'core/data/goods.js';
import { readPurchase } from 'core/typing.js';
import { money, number, quantity } from 'core/texts/format.js';
import { findByName } from 'core/texts/search.js';
import { scanCode } from '../../platform/device.js';
import { useShop } from '../../ui/context.jsx';
import { SearchField } from '../../ui/fields.jsx';
import { Icon } from '../../ui/icons.jsx';
import { BasketPanel, SavedBaskets } from './BasketPanel.jsx';
import { Tiles } from './Tiles.jsx';
import { useBasket } from './use_basket.js';
import { Tap } from '../../ui/Tap.jsx';

/** What was understood from the typed line, with a button that puts it into the basket. */
function TypedPurchase({ parts, onAdd }) {
  const { t } = useShop();
  const known = parts.filter((part) => part.line);
  const unknown = parts.filter((part) => !part.line);
  return (
    <view className="panel lprev">
      <text className="h3 lbl">{t('Bir qatorda xarid')}</text>
      {known.map(({ line }) => (
        <view className="lp" key={line.id}>
          <view>
            <text className="b">{line.name}</text>
            <text className="small">
              {line.item_id ? `${quantity(line.qty)} ${t(line.unit)} × ${number(line.price)}`
                : t("ro'yxatda yo'q")}
            </text>
          </view>
          <text className="b">{number(basketTotal([line]))}</text>
        </view>
      ))}
      {unknown.map((part) => (
        <view className="lp bad" key={part.text}><text className="b">«{part.text}»</text><text className="small">{t('topilmadi')}</text></view>
      ))}
      {known.length > 0 && (
        <Tap className="btn" onTap={() => onAdd(known, unknown)}>
          <text>{t("Savatga qo'shish")} · {money(basketTotal(known.map(({ line }) => line)), t)}</text>
        </Tap>
      )}
      <text className="p mut sm">
        {t("Vergul yoki + bilan ajrating. «shakar 4000s» degani 4 000 so'mlik, «bolt 8 x20» degani 20 dona.")}
      </text>
    </view>
  );
}

/** Goods found by name. */
function Found({ products, search, onChoose }) {
  const { t, nav, isOwner } = useShop();
  return (
    <view className="list">
      {products.slice(0, 12).map((product, index) => (
        <Tap key={product.item.id} className={index === 0 ? 'row first' : 'row'}
          onTap={() => onChoose(product)}>
          <view className="nm">
            <text>{product.name}</text>
            {product.item.tracks_stock && (
              <text className={`small ${product.item.stock <= product.item.min_stock ? 'stk low' : 'stk'}`}>
                {t('qoldiq')} {quantity(product.item.stock)} {t(product.item.unit)}
              </text>
            )}
          </view>
          <view className="pr"><text>{money(product.item.price, t)}</text><text className="small">/ {t(product.item.unit)}</text></view>
        </Tap>
      ))}
      {isOwner && (
        <Tap className="row new" onTap={() => nav.open('itemForm', { name: search.trim() })}>
          <text className="nm">+ {t('Yangi mol')}: «{search.trim()}»</text>
        </Tap>
      )}
      {!isOwner && products.length === 0 && (
        <text className="p row mut">{t("Topilmadi. Shoshilganda «boshqa 12000» deb yozib soting.")}</text>
      )}
    </view>
  );
}

/** The page. */
export function SalePage() {
  const { t, nav, tables, branch, newId, show } = useShop();
  const basket = useBasket();
  const [search, setSearch] = useState('');
  const products = sellableItems(tables, branch.id);
  const { isPurchase, parts } = readPurchase(search, products, newId);

  const addTyped = (known, unknown) => {
    basket.save(known.reduce((lines, { line }) => addLine(lines, line), basket.lines));
    setSearch(unknown.map((part) => part.text).join(', '));
    show(`${t("Savatga qo'shildi")}: ${known.length} ${t('xil')}`);
  };
  const choose = (product) => {
    setSearch('');
    nav.open('quantity', { itemId: product.item.id });
  };
  const onEnter = () => {
    const byCode = findByBarcode(products, search);
    const found = findByName(products, search);
    if (byCode) choose(byCode);
    else if (isPurchase) addTyped(parts.filter((part) => part.line), parts.filter((part) => !part.line));
    else if (found.length > 0) choose(found[0]);
  };

  const scan = async () => {
    const code = await scanCode(t('Kodni ramka ichiga keltiring.'));
    if (!code) return;
    const product = findByBarcode(products, code);
    if (product) nav.open('quantity', { itemId: product.item.id });
    else show(t('Bu kodli mol topilmadi'));
  };

  return (
    <>
      <view className="head">
        <text className="h1">{t('Savdo')}</text>
        <view className="hbtns">
          <Tap className="btn sm ghost" onTap={() => nav.open('sales')}><text>{t('Savdolar')}</text></Tap>
          <Tap className="btn sm ghost" onTap={() => nav.open('quotes')}><text>{t('Smetalar')}</text></Tap>
        </view>
      </view>
      <view className="pos">
        <view>
          <view className="sumrow">
            <SearchField value={search} onChange={setSearch} onDone={onEnter}
              label={t('Mol nomi yoki: shakar 2, non 2')} />
            <Tap className="btn ghost scan" onTap={scan}><Icon name="scan" /></Tap>
          </view>
          {!search.trim() && <Tiles />}
          {search.trim() && isPurchase && <TypedPurchase parts={parts} onAdd={addTyped} />}
          {search.trim() && !isPurchase && (
            <Found products={findByName(products, search)} search={search} onChoose={choose} />
          )}
          <Tap className="lnk mt" onTap={() => nav.open('credit')}>
            <text>+ {t('Faqat summa bilan qarzga yozish')}</text>
          </Tap>
        </view>
        <view className="cartcol">
          <SavedBaskets />
          <BasketPanel />
        </view>
      </view>
    </>
  );
}
