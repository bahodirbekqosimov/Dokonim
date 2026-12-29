// Suppliers: what the shop owes them, deliveries and payments. Only for the owner.
import { useState } from 'react';
import { supplierHistory, supplierRows } from '../../core/data/suppliers.js';
import { nowIso } from '../../core/dates.js';
import { initials, momentLabel, money, number, phoneText, quantity, readPhone } from '../../core/texts/format.js';
import { searchKey } from '../../core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, Field, MoneyField, PhoneField, SearchField, Select } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { BackLink, ContactButtons, Empty, Kpi, PageHead } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { phoneProblem } from '../customers/CustomerForm.jsx';

/** List of suppliers. */
export function SuppliersPage() {
  const { t, nav, tables } = useShop();
  const [search, setSearch] = useState('');
  const rows = supplierRows(tables);
  const debt = rows.reduce((sum, row) => sum + Math.max(0, row.debt), 0);
  const shown = rows.filter(({ supplier }) =>
    searchKey(`${supplier.name} ${supplier.note}`).includes(searchKey(search)));
  return (
    <>
      <PageHead title={t("Ta'minotchilar daftari")}>
        <button className="btn sm ghost" onClick={() => nav.open('supplierForm')}>+ {t("Ta'minotchi")}</button>
        <button className="btn sm" onClick={() => nav.open('stockIn')}>+ {t('Mol keldi')}</button>
      </PageHead>
      <div className="kpis">
        <Kpi tone={debt > 0 ? 'hl' : 'gr'} label={t('Men qarzdorman')} value={money(debt, t)} />
        <Kpi label={t("Ta'minotchilar")} value={rows.length} />
      </div>
      <SearchField value={search} onChange={setSearch} label={t("Ta'minotchini qidirish")} />
      <div className="mt">
        {shown.length === 0 ? <Empty title={t("Hali ta'minotchi yo'q")}>{t("«+ Ta'minotchi» tugmasi bilan qo'shing.")}</Empty> : (
          <div className="box2">
            {shown.map(({ supplier, debt: own, needsPrice }) => (
              <button key={supplier.id} className="crow" onClick={() => nav.open('supplier', { id: supplier.id })}>
                <span className="av su">{initials(supplier.name)}</span>
                <span>
                  <b className="n">{supplier.name}</b>
                  <small>{[phoneText(supplier.phone), supplier.note].filter(Boolean).join(' · ')}</small>
                  {needsPrice && <span className="tag late">{t('narxi yozilmagan')}</span>}
                </span>
                {own > 0 ? <b className="debt">{number(own)}</b> : (
                  <span className="zero">{own < 0 ? `+${number(-own)}` : t("Qarzi yo'q")}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/** One row of the history: a delivery, goods sent back or a payment. */
function HistoryRow({ row }) {
  const { t, nav } = useShop();
  const { record, kind } = row;
  const titles = { delivery: t('Mol keldi'), return: t("Ta'minotchiga qaytarildi"), payment: t("To'ladim") };
  const open = () => (kind === 'payment'
    ? nav.open('confirm', { question: t("To'lov bekor qilinsinmi?"), note: money(record.amount, t),
      action: 'supplier_payment.cancel', data: { id: record.id } })
    : nav.open('stockInPrices', { id: record.id }));
  const change = row.total - row.paid;
  return (
    <button className={kind === 'delivery' ? 'h' : 'h p'} onClick={open}>
      <div className="hh">
        <span className="mut sm">{momentLabel(record.happened_at, t)}</span>
        <b className={change > 0 ? 'coral' : 'green'}>{change > 0 ? '+' : '−'}{number(Math.abs(change))}</b>
      </div>
      <div>{titles[kind]}{record.needs_price && <span className="losst">{t('narxi yozilmagan')}</span>}</div>
      {record.lines && (
        <ul>{record.lines.map((line) => <li key={line.id}>{line.name} — {quantity(line.qty)} {t(line.unit)}{line.price !== null && ` × ${number(line.price)}`}</li>)}</ul>
      )}
      <div className="mut sm">
        {kind !== 'payment' && `${t('jami')} ${money(row.total, t)} · ${t("to'landi")} ${number(row.paid)} · `}
        {t('Qarzim')}: {number(row.balance)}{record.note && ` · ${record.note}`}
      </div>
    </button>
  );
}

/** One supplier with the whole history. */
export function SupplierPage({ id }) {
  const { t, nav, tables } = useShop();
  const supplier = tables.suppliers.get(id);
  if (!supplier) return <BackLink />;
  const history = supplierHistory(tables, id);
  const debt = history.at(-1)?.balance ?? 0;
  return (
    <>
      <BackLink label={t("Ta'minotchilar daftari")} />
      <div className="chead">
        <span className="av su lg">{initials(supplier.name)}</span>
        <div>
          <h1>{supplier.name}</h1>
          <div className="mut">{[phoneText(supplier.phone), supplier.note].filter(Boolean).join(' · ')}</div>
        </div>
        <button className="lnk" onClick={() => nav.open('supplierForm', { id })}>{t('Tahrirlash')}</button>
      </div>
      <ContactButtons phone={supplier.phone} />
      <div className={debt > 0 ? 'debtbox' : 'debtbox clear'}>
        <span>{debt < 0 ? t("Ortiqcha to'laganman") : t('Qarzim')}</span><b>{money(Math.abs(debt), t)}</b>
      </div>
      <div className="threebtn">
        <button className="btn" onClick={() => nav.open('stockIn', { supplierId: id })}>+ {t('Mol keldi')}</button>
        <button className="btn nasiya" onClick={() => nav.open('supplierPayment', { supplierId: id })}>{t("To'ladim")}</button>
        <button className="btn ghost" onClick={() => nav.open('stockIn', { supplierId: id, isReturn: true })}>
          {t('Qaytarish')}
        </button>
      </div>
      <h2 className="mt">{t('Tarix')}</h2>
      {history.length === 0 ? <Empty>{t("Hali yozuv yo'q.")}</Empty>
        : [...history].reverse().map((row) => <HistoryRow key={row.record.id} row={row} />)}
      {debt === 0 && (
        <div className="archbar">
          <button className="lnk" onClick={() => nav.open('confirm', { question: t("Ta'minotchi o'chirilsinmi?"),
            note: history.length > 0 ? t("Uning tarixi ham ko'rinmay qoladi.") : t("Hali yozuv yo'q."),
            action: 'supplier.delete', data: { id }, steps: 2 })}>{t("O'chirish")}</button>
        </div>
      )}
    </>
  );
}

/** Adding and changing a supplier. */
export function SupplierForm({ id }) {
  const { t, nav, tables, act, newId, show } = useShop();
  const old = tables.suppliers.get(id);
  const { values, set, error, isBusy, submit } = useForm({
    name: old?.name ?? '', phone: phoneText(old?.phone), note: old?.note ?? '',
  });
  const check = () => (values.name.trim().length < 2 ? t('Ismini yozing.') : phoneProblem(values.phone, t));
  const save = async () => {
    await act('supplier.save', { id: id ?? newId(), happened_at: nowIso(), name: values.name.trim(),
      phone: readPhone(values.phone), note: values.note.trim() });
    show(t('Saqlandi'));
    nav.back();
  };
  return (
    <Sheet title={id ? t("Ta'minotchini tahrirlash") : t("Yangi ta'minotchi")}>
      <Field label={t('Ismi yoki firma nomi')} value={values.name} onChange={set.name} maxLength={80} data-focus />
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <Field label={t('Nima olib keladi')} value={values.note} onChange={set.note} maxLength={300}
        placeholder={t('Masalan: un, shakar, guruch')} />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy} onClick={() => submit(save, check)}>{t('Saqlash')}</button>
    </Sheet>
  );
}

/** Money given to a supplier. */
export function SupplierPaymentForm({ supplierId = '' }) {
  const { t, nav, tables, branch, act, newId, show } = useShop();
  const rows = supplierRows(tables);
  const { values, set, error, isBusy, submit } = useForm({
    supplierId: supplierId || rows[0]?.supplier.id || '', sum: '', method: 'cash', note: '',
  });
  const debt = rows.find((row) => row.supplier.id === values.supplierId)?.debt ?? 0;
  const check = () => {
    if (!values.supplierId) return t("Ta'minotchini tanlang.");
    return values.sum ? '' : t('Summani yozing.');
  };
  const save = async () => {
    await act('supplier_payment.add', { id: newId(), happened_at: nowIso(), supplier_id: values.supplierId,
      branch_id: branch.id, amount: values.sum, method: values.method, note: values.note.trim() });
    show(`${t("To'lov yozildi")}: ${money(values.sum, t)}`);
    nav.back();
  };
  return (
    <Sheet title={t("Ta'minotchiga to'ladim")}>
      <Select label={t("Ta'minotchi")} value={values.supplierId} onChange={set.supplierId}
        options={rows.map(({ supplier, debt: own }) => ({ value: supplier.id, label: `${supplier.name} (${number(own)})` }))} />
      <p className="mut mt">{t('Qarzim')}: {money(debt, t)}</p>
      <MoneyField big label={`${t('Summa')}, ${t("so'm")}`} value={values.sum} onChange={set.sum} data-focus />
      {debt > 0 && (
        <div className="chips"><button className="chip" onClick={() => set.sum(debt)}>{t("Hammasini to'ladim")}</button></div>
      )}
      <Choice label={t("To'lov turi")} value={values.method} onChange={set.method}
        options={[{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }]} />
      <Field label={t('Izoh (ixtiyoriy)')} value={values.note} onChange={set.note} maxLength={300} />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy} onClick={() => submit(save, check)}>{t("To'lovni yozish")}</button>
    </Sheet>
  );
}
