// How much of a product: quick quantities, by sum, or exactly. Also changes a line of the basket.
import { useState } from 'react';
import { addLine, lineForSum, productLine, quantityForSum, replaceLine, sumOf } from '../../core/basket.js';
import { isPartUnit, quickQuantities, stepOf, unitsOf } from '../../core/catalog/units.js';
import { fullName, listItems, sizesOf } from '../../core/data/goods.js';
import { roundQuantity, whole } from '../../core/rules/money.js';
import { money, number, quantity, readNumber } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, MoneyField, StepField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Empty } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { useBasket } from './use_basket.js';

const QUICK_SUMS = [2000, 5000, 10000, 20000];

/** Big buttons: 0,5 kg, 1 kg, 1 qop. One tap adds the goods. */
function QuickButtons({ units, onChoose }) {
  const { t } = useShop();
  const [base, ...bigger] = units;
  return (
    <div className="wq">
      {quickQuantities(base.name).map((amount) => (
        <button key={amount} className="btn ghost" onClick={() => onChoose(base, amount)}>
          {quantity(amount)} {t(base.name)}<small>{number(whole(base.price * amount))}</small>
        </button>
      ))}
      {bigger.map((unit) => (
        <button key={unit.name} className="btn ghost" onClick={() => onChoose(unit, 1)}>
          1 {t(unit.name)}<small>{quantity(unit.size)} {t(base.name)} · {number(unit.price)}</small>
        </button>
      ))}
    </div>
  );
}

/** Quick window for a product that is not in the basket yet. */
export function QuantitySheet({ itemId = null, lineId = null }) {
  const { t, nav, tables, newId, show } = useShop();
  const basket = useBasket();
  const [sum, setSum] = useState('');
  const [isExact, setExact] = useState(Boolean(lineId));
  const line = basket.lines.find((one) => one.id === lineId);
  const item = tables.items.get(itemId ?? line?.item_id);
  if (isExact || !item) return <ExactQuantity line={line} item={item} />;

  const product = { item, name: fullName(item, tables) };
  const units = unitsOf(item);
  const add = (newLine) => {
    basket.save(addLine(basket.lines, newLine));
    show(`${t("Savatga qo'shildi")}: ${newLine.name} ${quantity(newLine.qty)} ${t(newLine.unit)}`);
    nav.back();
  };
  const forSum = sum ? quantityForSum(sum, item.price, item.unit) : 0;
  return (
    <Sheet title={product.name}>
      <p className="mut">
        {money(item.price, t)} / {t(item.unit)}
        {item.tracks_stock && ` · ${t('qoldiq')} ${quantity(item.stock)} ${t(item.unit)}`}
      </p>
      <QuickButtons units={units} onChoose={(unit, amount) => add(productLine(product, unit, amount, newId()))} />
      <MoneyField big label={`${t('Summa bilan')}, ${t("so'm")}`} value={sum} onChange={setSum} placeholder="0" />
      <div className="chips">
        {QUICK_SUMS.map((amount) => (
          <button key={amount} className="chip" onClick={() => setSum(amount)}>{number(amount)}</button>
        ))}
      </div>
      {forSum > 0 && <p className="change">= {quantity(forSum)} {t(item.unit)}</p>}
      <button className="btn" disabled={!sum || !item.price}
        onClick={() => add(lineForSum(product, units[0], sum, newId()))}>{t("Qo'shish")}</button>
      <button className="lnk" onClick={() => setExact(true)}>{t('Boshqa miqdor yoki narx')}</button>
    </Sheet>
  );
}

/** Exact quantity, unit and price. Used for a new line and for a line of the basket. */
function ExactQuantity({ line, item }) {
  const { t, nav, tables, newId } = useShop();
  const basket = useBasket();
  const units = item ? unitsOf(item) : [{ name: line.unit, size: 1, price: line.price }];
  const { values, set, change, error, submit } = useForm({
    unit: line?.unit ?? units[0].name, price: line?.price ?? units[0].price,
    amount: quantity(line?.qty ?? 1),
  });
  const unit = units.find((one) => one.name === values.unit) ?? units[0];
  const amount = roundQuantity(readNumber(values.amount));
  // An untouched line keeps its written sum, for example "sugar for 5000".
  const isSame = line && amount === line.qty && values.price === line.price && unit.name === line.unit;
  const newLine = { id: line?.id, item_id: item?.id ?? null, name: line?.name ?? fullName(item, tables),
    unit: unit.name, unit_size: unit.size, price: values.price || 0, qty: amount,
    ...(isSame && line.total !== undefined ? { total: line.total } : {}) };
  const check = () => {
    if (amount <= 0) return t('Miqdorini yozing.');
    return values.price ? '' : t('Narxini yozing.');
  };
  const save = async () => {
    await basket.save(line ? replaceLine(basket.lines, line.id, newLine)
      : addLine(basket.lines, { ...newLine, id: newId() }));
    nav.back();
  };
  const remove = async () => {
    nav.setUnsaved(false);
    await basket.save(replaceLine(basket.lines, line.id, null));
    nav.back();
  };
  const chooseUnit = (name) =>
    change({ unit: name, price: units.find((one) => one.name === name).price });
  return (
    <Sheet title={line?.name ?? fullName(item, tables)}>
      {units.length > 1 && (
        <Choice label={t("O'lchov")} value={unit.name} onChange={chooseUnit}
          options={units.map((one) => ({ value: one.name, label: t(one.name) }))} />
      )}
      <StepField label={t('Miqdori')} value={values.amount} onChange={set.amount} step={stepOf(unit.name)} />
      <div className="chips">
        {quickQuantities(unit.name).map((one) => (
          <button key={one} type="button" className="chip" onClick={() => set.amount(quantity(one))}>
            {quantity(one)} {t(unit.name)}
          </button>
        ))}
      </div>
      <MoneyField label={`${t('Narxi')}, ${t("so'm")}`} value={values.price} onChange={set.price} />
      <div className="tot"><span>{t('Jami')}</span><b>{money(sumOf(newLine), t)}</b></div>
      <p className="mut sm">{t('Yangi narx faqat shu savdo uchun yoziladi.')}</p>
      <ErrorText>{error}</ErrorText>
      <button className="btn" onClick={() => submit(save, check)}>
        {line ? t('Saqlash') : t("Savatga qo'shish")}
      </button>
      {line && <button className="btn danger" onClick={remove}>{t('Savatdan olish')}</button>}
    </Sheet>
  );
}

/** Choosing the size of a product, for example of shoes. */
export function SizesSheet({ itemId }) {
  const { t, nav, tables, branch, newId } = useShop();
  const basket = useBasket();
  const item = tables.items.get(itemId);
  const sizes = sizesOf(listItems(tables, branch.id), itemId);
  const choose = (size) => {
    if (isPartUnit(size.unit) || size.units.length > 0) {
      nav.replace('quantity', { itemId: size.id });
      return;
    }
    const product = { item: size, name: fullName(size, tables) };
    basket.save(addLine(basket.lines, productLine(product, unitsOf(size)[0], 1, newId())));
    nav.back();
  };
  return (
    <Sheet title={item.name}>
      <p className="mut sm">{t("O'lchamini tanlang")}</p>
      {sizes.length === 0 && <Empty title={t('Topilmadi')} />}
      <div className="clist">
        {sizes.map((size) => (
          <button key={size.id} className="copt" onClick={() => choose(size)}>
            <span className="av">{size.name.slice(0, 4)}</span>
            <span>
              <b>{item.name} {size.name}</b>
              {size.tracks_stock && <small>{t('qoldiq')} {quantity(size.stock)} {t(size.unit)}</small>}
            </span>
            <b>{number(size.price)}</b>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
