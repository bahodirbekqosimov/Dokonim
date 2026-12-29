// Suppliers: what the shop owes them, deliveries and payments. Only for the owner.
import { useState } from '@lynx-js/react';
import { supplierHistory, supplierRows } from 'core/data/suppliers.js';
import { nowIso } from 'core/dates.js';
import { initials, momentLabel, money, number, phoneText, quantity, readPhone } from 'core/texts/format.js';
import { searchKey } from 'core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, Field, MoneyField, PhoneField, SearchField, Select } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { BackLink, ContactButtons, Empty, Kpi, PageHead } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { phoneProblem } from '../customers/CustomerForm.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
        <Tap className="btn sm ghost" onTap={() => nav.open('supplierForm')}><text>+ {t("Ta'minotchi")}</text></Tap>
        <Tap className="btn sm" onTap={() => nav.open('stockIn')}><text>+ {t('Mol keldi')}</text></Tap>
      </PageHead>
      <view className="kpis">
        <Kpi tone={debt > 0 ? 'hl' : 'gr'} label={t('Men qarzdorman')} value={money(debt, t)} />
        <Kpi label={t("Ta'minotchilar")} value={rows.length} />
      </view>
      <SearchField value={search} onChange={setSearch} label={t("Ta'minotchini qidirish")} />
      <view className="mt">
        {shown.length === 0 ? <Empty title={t("Hali ta'minotchi yo'q")}>{t("«+ Ta'minotchi» tugmasi bilan qo'shing.")}</Empty> : (
          <view className="box2">
            {shown.map(({ supplier, debt: own, needsPrice }) => (
              <Tap key={supplier.id} className="crow" onTap={() => nav.open('supplier', { id: supplier.id })}>
                <text className="av su">{initials(supplier.name)}</text>
                <view>
                  <text className="b n">{supplier.name}</text>
                  <text className="small">{[phoneText(supplier.phone), supplier.note].filter(Boolean).join(' · ')}</text>
                  {needsPrice && <text className="tag late">{t('narxi yozilmagan')}</text>}
                </view>
                {own > 0 ? <text className="b debt">{number(own)}</text> : (
                  <text className="zero">{own < 0 ? `+${number(-own)}` : t("Qarzi yo'q")}</text>
                )}
              </Tap>
            ))}
          </view>
        )}
      </view>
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
    <Tap className={kind === 'delivery' ? 'h' : 'h p'} onTap={open}>
      <view className="hh">
        <text className="mut sm">{momentLabel(record.happened_at, t)}</text>
        <text className={`b ${change > 0 ? 'coral' : 'green'}`}>{change > 0 ? '+' : '−'}{number(Math.abs(change))}</text>
      </view>
      <view><text>{titles[kind]}</text>{record.needs_price && <text className="losst">{t('narxi yozilmagan')}</text>}</view>
      {record.lines && (
        <view className="ul">{record.lines.map((line) => <text className="li" key={line.id}>{line.name} — {quantity(line.qty)} {t(line.unit)}{line.price !== null && ` × ${number(line.price)}`}</text>)}</view>
      )}
      <text className="mut sm">
        {kind !== 'payment' && `${t('jami')} ${money(row.total, t)} · ${t("to'landi")} ${number(row.paid)} · `}
        {t('Qarzim')}: {number(row.balance)}{record.note && ` · ${record.note}`}
      </text>
    </Tap>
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
      <view className="chead">
        <text className="av su lg">{initials(supplier.name)}</text>
        <view>
          <text className="h1">{supplier.name}</text>
          <text className="mut">{[phoneText(supplier.phone), supplier.note].filter(Boolean).join(' · ')}</text>
        </view>
        <Tap className="lnk" onTap={() => nav.open('supplierForm', { id })}><text>{t('Tahrirlash')}</text></Tap>
      </view>
      <ContactButtons name={supplier.name} phone={supplier.phone} />
      <view className={debt > 0 ? 'debtbox' : 'debtbox clear'}>
        <text>{debt < 0 ? t("Ortiqcha to'laganman") : t('Qarzim')}</text><text className="b">{money(Math.abs(debt), t)}</text>
      </view>
      <view className="threebtn">
        <Tap className="btn" onTap={() => nav.open('stockIn', { supplierId: id })}><text>+ {t('Mol keldi')}</text></Tap>
        <Tap className="btn nasiya" onTap={() => nav.open('supplierPayment', { supplierId: id })}><text>{t("To'ladim")}</text></Tap>
        <Tap className="btn ghost" onTap={() => nav.open('stockIn', { supplierId: id, isReturn: true })}>
          <text>{t('Qaytarish')}</text>
        </Tap>
      </view>
      <text className="h2 mt">{t('Tarix')}</text>
      {history.length === 0 ? <Empty>{t("Hali yozuv yo'q.")}</Empty>
        : [...history].reverse().map((row) => <HistoryRow key={row.record.id} row={row} />)}
      {debt === 0 && (
        <view className="archbar">
          <Tap className="lnk" onTap={() => nav.open('confirm', { question: t("Ta'minotchi o'chirilsinmi?"),
            note: history.length > 0 ? t("Uning tarixi ham ko'rinmay qoladi.") : t("Hali yozuv yo'q."),
            action: 'supplier.delete', data: { id }, steps: 2 })}><text>{t("O'chirish")}</text></Tap>
        </view>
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
      <Field label={t('Ismi yoki firma nomi')} value={values.name} onChange={set.name} maxLength={80} isFocused />
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <Field label={t('Nima olib keladi')} value={values.note} onChange={set.note} maxLength={300}
        placeholder={t('Masalan: un, shakar, guruch')} />
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t('Saqlash')}</text></Tap>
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
      <text className="p mut mt">{t('Qarzim')}: {money(debt, t)}</text>
      <MoneyField big label={`${t('Summa')}, ${t("so'm")}`} value={values.sum} onChange={set.sum} isFocused />
      {debt > 0 && (
        <view className="chips"><Tap className="chip" onTap={() => set.sum(debt)}><text>{t("Hammasini to'ladim")}</text></Tap></view>
      )}
      <Choice label={t("To'lov turi")} value={values.method} onChange={set.method}
        options={[{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }]} />
      <Field label={t('Izoh (ixtiyoriy)')} value={values.note} onChange={set.note} maxLength={300} />
      <ErrorText>{error}</ErrorText>
      <Tap className="btn" isOff={isBusy} onTap={() => submit(save, check)}><text>{t("To'lovni yozish")}</text></Tap>
    </Sheet>
  );
}
