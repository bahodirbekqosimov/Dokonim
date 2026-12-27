// Rows inside the product form: sizes (M6, M8) and bigger units (1 qop = 50 kg).
import { useShop } from '../../ui/context.jsx';
import { MoneyField, QuantityField } from '../../ui/fields.jsx';

/** Changes one row of a list. */
const changeRow = (rows, index, fields) =>
  rows.map((row, place) => (place === index ? { ...row, ...fields } : row));

/** Removes one row of a list. */
const removeRow = (rows, index) => rows.filter((_, place) => place !== index);

/** Sizes of a product. Each has its own price and stock. */
export function SizeRows({ sizes, price, isCounted, onChange }) {
  const { t } = useShop();
  return (
    <>
      <h3 className="lbl">{t("O'lchamlar (masalan M6, M8, M10)")}</h3>
      {sizes.map((size, index) => (
        <div className="vrow" key={size.id ?? index}>
          <input className="fld" placeholder="M8" value={size.name} maxLength={60} aria-label={t("O'lcham")}
            onChange={(event) => onChange(changeRow(sizes, index, { name: event.target.value }))} />
          <MoneyField value={size.price} placeholder={t('Narxi')} aria-label={t('Narxi')}
            onChange={(value) => onChange(changeRow(sizes, index, { price: value }))} />
          {isCounted ? (
            <QuantityField value={size.stock} placeholder={t('Qoldiq')} aria-label={t('Qoldiq')}
              onChange={(value) => onChange(changeRow(sizes, index, { stock: value }))} />
          ) : <span />}
          <button type="button" className="lnk" aria-label={t("O'chirish")}
            onClick={() => onChange(removeRow(sizes, index))}>×</button>
        </div>
      ))}
      <button type="button" className="lnk"
        onClick={() => onChange([...sizes, { name: '', price, stock: '' }])}>+ {t("O'lcham qo'shish")}</button>
    </>
  );
}

/** Bigger units of a product with their size and price. */
export function UnitRows({ rows, base, choices, onChange }) {
  const { t } = useShop();
  const free = choices.filter((unit) => unit !== base);
  return (
    <>
      <h3 className="lbl">{t('Boshqa birlikda sotish (qop, quti, tonna)')}</h3>
      {rows.map((row, index) => (
        <div className="vrow a" key={index}>
          <span>1</span>
          <select className="fld" value={row.name} aria-label={t("O'lchov")}
            onChange={(event) => onChange(changeRow(rows, index, { name: event.target.value }))}>
            {free.map((unit) => <option key={unit} value={unit}>{t(unit)}</option>)}
          </select>
          <span>=</span>
          <QuantityField value={row.size} aria-label={t('Nechta')}
            onChange={(value) => onChange(changeRow(rows, index, { size: value }))} />
          <span>{t(base)}</span>
          <button type="button" className="lnk" aria-label={t("O'chirish")}
            onClick={() => onChange(removeRow(rows, index))}>×</button>
          <div className="wide">
            <MoneyField value={row.price} placeholder={t('Shu birlikning narxi (ixtiyoriy)')}
              aria-label={t('Narxi')} onChange={(value) => onChange(changeRow(rows, index, { price: value }))} />
          </div>
        </div>
      ))}
      <button type="button" className="lnk" onClick={() => onChange([...rows,
        { name: free.includes('qop') ? 'qop' : free[0], size: '', price: '' }])}>+ {t("Birlik qo'shish")}</button>
    </>
  );
}
