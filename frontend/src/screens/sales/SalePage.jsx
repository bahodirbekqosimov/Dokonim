// Selling: find goods, collect a basket and close it with cash, card or credit.
import { useState } from 'react';
import { basketTotal } from '../../core/basket.js';
import { addLine } from '../../core/basket.js';
import { findByBarcode, sellableItems } from '../../core/data/goods.js';
import { readPurchase } from '../../core/typing.js';
import { money, number, quantity } from '../../core/texts/format.js';
import { findByName } from '../../core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { Icon } from '../../ui/icons.jsx';
import { canScan } from '../../platform/scanner.js';
import { BasketPanel, PayBar, SavedBaskets } from './BasketPanel.jsx';
import { Tiles } from './Tiles.jsx';
import { useBasket } from './use_basket.js';

/** What was understood from the typed line, with a button that puts it into the basket. */
function TypedPurchase({ parts, onAdd }) {
  const { t } = useShop();
  const known = parts.filter((part) => part.line);
  const unknown = parts.filter((part) => !part.line);
  return (
    <div className="panel lprev">
      <h3 className="lbl">{t('Bir qatorda xarid')}</h3>
      {known.map(({ line }) => (
        <div className="lp" key={line.id}>
          <span>
            <b>{line.name}</b>
            <small>
              {line.item_id ? `${quantity(line.qty)} ${t(line.unit)} × ${number(line.price)}`
                : t("ro'yxatda yo'q")}
            </small>
          </span>
          <b>{number(basketTotal([line]))}</b>
        </div>
      ))}
      {unknown.map((part) => (
        <div className="lp bad" key={part.text}><b>«{part.text}»</b><small>{t('topilmadi')}</small></div>
      ))}
      {known.length > 0 && (
        <button className="btn" onClick={() => onAdd(known, unknown)}>
          {t("Savatga qo'shish")} · {money(basketTotal(known.map(({ line }) => line)), t)}
        </button>
      )}
      <p className="mut sm">
        {t("Vergul yoki + bilan ajrating. «shakar 4000s» degani 4 000 so'mlik, «bolt 8 x20» degani 20 dona.")}
      </p>
    </div>
  );
}

/** Goods found by name. */
function Found({ products, search, onChoose }) {
  const { t, nav, isOwner } = useShop();
  return (
    <div className="list">
      {products.slice(0, 12).map((product, index) => (
        <button key={product.item.id} className={index === 0 ? 'row first' : 'row'}
          onClick={() => onChoose(product)}>
          <span className="nm">
            {product.name}
            {product.item.tracks_stock && (
              <small className={product.item.stock <= product.item.min_stock ? 'stk low' : 'stk'}>
                {t('qoldiq')} {quantity(product.item.stock)} {t(product.item.unit)}
              </small>
            )}
          </span>
          <span className="pr">{money(product.item.price, t)}<small>/ {t(product.item.unit)}</small></span>
        </button>
      ))}
      {isOwner && (
        <button className="row new" onClick={() => nav.open('itemForm', { name: search.trim() })}>
          <span className="nm">+ {t('Yangi mol')}: «{search.trim()}»</span>
        </button>
      )}
      {!isOwner && products.length === 0 && (
        <p className="row mut">{t("Topilmadi. Shoshilganda «boshqa 12000» deb yozib soting.")}</p>
      )}
    </div>
  );
}

/** The page. */
export function SalePage() {
  const { t, nav, app, tables, branch, newId, show } = useShop();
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
  const onEnter = (event) => {
    event.preventDefault();
    const byCode = findByBarcode(products, search);
    const found = findByName(products, search);
    if (byCode) choose(byCode);
    else if (isPurchase) addTyped(parts.filter((part) => part.line), parts.filter((part) => !part.line));
    else if (found.length > 0) choose(found[0]);
  };

  return (
    <>
      <div className="head">
        <h1>{t('Savdo')}</h1>
        <div className="hbtns">
          <button className="btn sm ghost" onClick={() => nav.open('sales')}>{t('Savdolar')}</button>
          <button className="btn sm ghost" onClick={() => nav.open('quotes')}>{t('Smetalar')}</button>
        </div>
      </div>
      <div className="pos">
        <section aria-label={t('Mol tanlash')}>
          <form className="sbar" onSubmit={onEnter}>
            <input className="search" type="search" autoComplete="off" enterKeyHint="go" value={search}
              placeholder={t('Mol nomi yoki: shakar 2, non 2')} aria-label={t('Mol qidirish')}
              onChange={(event) => setSearch(event.target.value)} />
            {canScan() && (
              <button type="button" className="btn sm ghost scan" aria-label={t('Shtrix-kodni skanerlash')}
                onClick={() => nav.open('scanner', { onCode: (code) => {
                  const product = findByBarcode(products, code);
                  if (product) nav.replace('quantity', { itemId: product.item.id });
                  else show(t('Bu kodli mol topilmadi'));
                } })}><Icon name="scan" /></button>
            )}
          </form>
          {!search.trim() && <Tiles />}
          {search.trim() && isPurchase && <TypedPurchase parts={parts} onAdd={addTyped} />}
          {search.trim() && !isPurchase && (
            <Found products={findByName(products, search)} search={search} onChoose={choose} />
          )}
          <button className="lnk mt" onClick={() => nav.open('credit')}>
            + {t('Faqat summa bilan qarzga yozish')}
          </button>
        </section>
        <section className="cartcol" aria-label={t('Savat')}>
          <SavedBaskets />
          <BasketPanel />
        </section>
      </div>
      <PayBar />
      {app.store.get().queue.length > 0 && null}
    </>
  );
}
