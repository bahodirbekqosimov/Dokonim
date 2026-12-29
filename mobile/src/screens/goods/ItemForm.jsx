// Adding and changing a product: price, unit, stock, sizes, bigger units and barcode.
import { useState } from '@lynx-js/react';
import { UNITS } from 'core/catalog/units.js';
import tradeTypes from 'core/catalog/trade_types.json';
import { belowCost, categoriesOf, listItems, sizesOf } from 'core/data/goods.js';
import { nowIso } from 'core/dates.js';
import { number, quantity, readNumber } from 'core/texts/format.js';
import { mark } from 'core/texts/translate.js';
import { uniqueNames } from 'core/texts/search.js';
import { scanCode } from '../../platform/device.js';
import { useShop } from '../../ui/context.jsx';
import { Field, MoneyField, QuantityField, Select, Toggle } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Icon } from '../../ui/icons.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { SizeRows, UnitRows } from './ItemRows.jsx';
import { saveItem } from './save_item.js';
import { StockFixes } from './StockFixes.jsx';
import { Tap } from '../../ui/Tap.jsx';

export const NO_CATEGORY = mark("Bo'limsiz");

/** Units of the branch's trade first, then all others. */
function unitChoices(branch, current) {
  const ofTrade = tradeTypes.filter((type) => branch.trade_types.includes(type.key))
    .flatMap((type) => type.units);
  return [...new Set([...ofTrade, ...UNITS, current])].filter(Boolean);
}

/** First values of the form. */
function startValues(item, sizes, name, units) {
  return {
    name: item?.name ?? name, price: item?.price ?? '', unit: item?.unit ?? units[0],
    category: item?.category ?? '', stock: item ? quantity(item.stock) : '',
    minimum: item?.min_stock ? quantity(item.min_stock) : '', isCounted: item?.tracks_stock ?? true,
    cost: item?.cost ? Math.round(item.cost) : '', barcode: item?.barcode ?? '',
    priceUsd: item?.price_usd ? String(item.price_usd) : '',
    units: (item?.units ?? []).map((unit) => ({ name: unit.name, size: quantity(Number(unit.size)), price: unit.price ?? '' })),
    sizes: sizes.map((size) => ({ id: size.id, name: size.name, price: size.price, stock: quantity(size.stock) })),
  };
}

/** Prices that are below the cost, so a mistake is seen before the goods are sold. */
function LossNote({ rows }) {
  const { t } = useShop();
  return (
    <view className="lossw">
      <text className="b">{t('Olish narxidan arzon')}</text>
      {rows.map((row) => (
        <view className="p" key={row.name}>
          <text className="b">{row.name}</text>
          <text className="sm">{t('Narxi')}: {number(row.price)} · {t('Olish narxi')}: {number(row.cost)}</text>
        </view>
      ))}
      <text className="p sm">{t("Baribir yozish uchun tugmani yana bir marta bosing.")}</text>
    </view>
  );
}

/** The form. Only the owner opens it. */
export function ItemForm({ id, name = '' }) {
  const shop = useShop();
  const { t, nav, tables, branch, settings, show } = shop;
  const items = listItems(tables, branch.id);
  const item = tables.items.get(id);
  const oldSizes = id ? sizesOf(items, id) : [];
  const units = unitChoices(branch, item?.unit);
  const { values, set, change, error, isBusy, submit } = useForm(startValues(item, oldSizes, name, units));
  const categories = uniqueNames([...categoriesOf(items), ...tradeTypes
    .filter((type) => branch.trade_types.includes(type.key)).flatMap((type) => type.categories.map(t))]);
  const hasSizes = values.sizes.length > 0;
  const loss = belowCost(values, (sizeId) => tables.items.get(sizeId)?.cost);
  const [isWarned, setWarned] = useState(false);

  const check = () => {
    if (!values.name.trim()) return t('Nomini yozing.');
    if (values.price === '' && !hasSizes) return t('Narxini yozing.');
    if (values.sizes.some((size) => !size.name.trim() || size.price === '')) {
      return t("Har bir o'lchamning nomi va narxini yozing.");
    }
    if (values.units.some((unit) => readNumber(unit.size) <= 0)) return t("Birlikda nechta borligini yozing.");
    return '';
  };
  const save = async () => {
    // The first press shows the warning, the second one saves.
    if (loss.length > 0 && !isWarned) {
      setWarned(true);
      nav.setUnsaved(true);
      return;
    }
    await saveItem(shop, { id, item, oldSizes, values, time: nowIso() });
    show(t('Saqlandi'));
    nav.back();
  };
  const changeUsd = (text) => {
    const usd = readNumber(text);
    change({ priceUsd: text.replace(/[^\d.,]/g, ''), ...(usd && settings.usd_rate
      ? { price: Math.round((usd * settings.usd_rate) / 100) * 100 } : {}) });
  };

  const scan = async () => {
    const barcode = await scanCode(t('Kodni ramka ichiga keltiring.'));
    if (barcode) change({ barcode });
  };

  return (
    <Sheet title={id ? t('Molni tahrirlash') : t('Yangi mol')}>
      <Field label={t('Nomi')} value={values.name} onChange={set.name} maxLength={120} isFocused />
      <view className="g2">
        <MoneyField label={`${t('Narxi')}, ${t("so'm")}`} value={values.price} onChange={set.price} />
        <Select label={t("O'lchov")} value={values.unit} onChange={set.unit}
          options={units.map((unit) => ({ value: unit, label: t(unit) }))} />
      </view>
      {settings.usd_rate > 0 && (
        <Field label={`${t('Narxi')}, $`} value={values.priceUsd} onChange={changeUsd} />
      )}
      <MoneyField label={`${t('Olish narxi (ixtiyoriy)')}, ${t("so'm")}`} value={values.cost} onChange={set.cost} />
      <Field label={t("Bo'lim")} value={values.category} onChange={set.category} maxLength={60}
        placeholder={t(NO_CATEGORY)} />
      <view className="chips">
        {categories.map((one) => (
          <Tap key={one} className="chip" isOn={one === values.category} onTap={() => set.category(one)}><text>{one}</text></Tap>
        ))}
      </view>
      <Toggle label={t('Qoldig\'i hisoblansin')} value={values.isCounted} onChange={set.isCounted} />
      {values.isCounted && (
        <view className="g2">
          {!hasSizes && <QuantityField label={t('Qoldiq')} value={values.stock} onChange={set.stock} placeholder="0" />}
          <QuantityField label={t('Kam qolsa ogohlantirish')} value={values.minimum} onChange={set.minimum}
            placeholder="0" />
        </view>
      )}
      {id && <StockFixes item={item} />}
      <view className="sumrow">
        <Field label={t('Shtrix-kod')} value={values.barcode} onChange={set.barcode} maxLength={40} />
        <Tap className="btn ghost scan" onTap={scan}><Icon name="scan" /></Tap>
      </view>
      <SizeRows sizes={values.sizes} price={values.price} isCounted={values.isCounted} onChange={set.sizes} />
      <UnitRows rows={values.units} base={values.unit} choices={units} onChange={set.units} />
      {isWarned && loss.length > 0 && <LossNote rows={loss} />}
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}>
        <text>{isWarned && loss.length > 0 ? t('Baribir yozish') : t('Saqlash')}</text>
      </Tap>
      {id && (
        <Tap className="btn danger" onTap={() => nav.replace('confirm', {
          question: t("Mol o'chirilsinmi?"), note: t('Eski savdolarda u saqlanib qoladi.'),
          action: 'item.delete', data: { id } })}><text>{t("O'chirish")}</text></Tap>
      )}
    </Sheet>
  );
}
