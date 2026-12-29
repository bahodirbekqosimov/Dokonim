// Cash desk: expenses and other income. Sales and debts get here by themselves.
import { useState } from '@lynx-js/react';
import { canUndo } from 'core/data/rights.js';
import { activeRows } from 'core/data/tables.js';
import { localDay, nowIso } from 'core/dates.js';
import { localTimeOf, money, number } from 'core/texts/format.js';
import { mark } from 'core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, Field, MoneyField, Toggle } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Empty, Kpi, PageHead } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { DayChooser } from '../sales/SalesPage.jsx';
import { Tap } from '../../ui/Tap.jsx';

// The first kinds of expenses of a new shop. The owner can add others.
const FIRST_KINDS = [
  { name: mark('Uy uchun'), kind: 'out', isPersonal: true }, { name: mark("Do'kon uchun"), kind: 'out' },
  { name: mark('Ishchilar uchun'), kind: 'out' }, { name: mark("Kommunal to'lovlar"), kind: 'out' },
  { name: mark('Transport'), kind: 'out' }, { name: mark('Boshqa kirim'), kind: 'in' },
];

/** Income and expenses of a day. */
export function CashPage() {
  const { t, nav, tables, day, branch, user, personName } = useShop();
  const [chosen, setChosen] = useState(day);
  const rows = activeRows(tables, 'cash_records')
    .filter((row) => localDay(row.happened_at) === chosen && row.branch_id === branch.id)
    .sort((one, two) => Date.parse(two.happened_at) - Date.parse(one.happened_at));
  const sum = (kind) => rows.filter((row) => row.kind === kind).reduce((all, row) => all + row.amount, 0);
  return (
    <>
      <PageHead title={t('Kassa')}><DayChooser value={chosen} onChange={setChosen} /></PageHead>
      <text className="p mut sm">{t("Uy, do'kon va ishchilar uchun xarajatlar. Savdo va qarz to'lovlari hisobotga o'zi tushadi.")}</text>
      <view className="twobtn">
        <Tap className="btn nasiya" onTap={() => nav.open('cashForm', { kind: 'out' })}><text>− {t('Xarajat')}</text></Tap>
        <Tap className="btn" onTap={() => nav.open('cashForm', { kind: 'in' })}><text>+ {t('Kirim')}</text></Tap>
      </view>
      <view className="kpis">
        <Kpi tone={sum('out') > 0 ? 'hl' : ''} label={t('Xarajat')} value={money(sum('out'), t)} />
        <Kpi tone="gr" label={t('Kirim')} value={money(sum('in'), t)} />
      </view>
      {rows.length === 0 ? <Empty title={t("Bu kunda yozuv yo'q")} /> : (
        <view className="box2">
          {rows.map((row) => (
            <Tap key={row.id} className="irow" isOff={!canUndo(row, user)}
              onTap={() => nav.open('confirm', { question: t("Yozuv o'chirilsinmi?"),
                note: `${tables.cash_categories.get(row.category_id)?.name ?? ''} ${money(row.amount, t)}`,
                action: 'cash.cancel', data: { id: row.id } })}>
              <view>
                <text className="b">{tables.cash_categories.get(row.category_id)?.name ?? t("Bo'limsiz")}</text>
                <text className="small">
                  {localTimeOf(row.happened_at)} · {row.method === 'card' ? t('Karta') : t('Naqd')}
                  {row.note && ` · ${row.note}`}{personName(row.created_by) && ` · ${personName(row.created_by)}`}
                </text>
              </view>
              <text className={`b ${row.kind === 'in' ? 'amt-in' : 'amt-out'}`}>{row.kind === 'in' ? '+' : '−'}{number(row.amount)}</text>
            </Tap>
          ))}
        </view>
      )}
    </>
  );
}

/** Writing an expense or income. */
export function CashForm({ kind }) {
  const { t, nav, tables, branch, isOwner, act, newId, show } = useShop();
  const saved = activeRows(tables, 'cash_categories').filter((row) => row.kind === kind);
  const [isAdding, setAdding] = useState(false);
  const { values, set, change, error, isBusy, submit } = useForm({
    sum: '', categoryId: null, method: 'cash', note: '', newName: '', isPersonal: false,
  });
  const isOut = kind === 'out';
  // Before the owner has any kinds, the usual ones are offered and saved when they are used.
  const offered = saved.length > 0 || !isOwner ? [] : FIRST_KINDS.filter((one) => one.kind === kind);

  const addKind = async (name, isPersonal = false) => {
    const id = newId();
    await act('cash_category.save', { id, happened_at: nowIso(), name, kind, is_personal: isPersonal });
    change({ categoryId: id, newName: '', isPersonal: false });
    setAdding(false);
  };
  const addOffered = async (one) => {
    const ids = {};
    for (const each of offered) {
      ids[each.name] = newId();
      await act('cash_category.save', { id: ids[each.name], happened_at: nowIso(), name: t(each.name), kind,
        is_personal: Boolean(each.isPersonal) });
    }
    change({ categoryId: ids[one.name] });
  };
  const save = async () => {
    await act('cash.add', { id: newId(), happened_at: nowIso(), branch_id: branch.id, kind,
      category_id: values.categoryId, amount: values.sum, method: values.method, note: values.note.trim() });
    show(`${isOut ? t('Xarajat yozildi') : t('Kirim yozildi')}: ${money(values.sum, t)}`);
    nav.back();
  };
  return (
    <Sheet title={isOut ? t('Xarajat yozish') : t('Kirim yozish')}>
      <MoneyField big label={`${t('Summa')}, ${t("so'm")}`} value={values.sum} onChange={set.sum} isFocused />
      <text className="p lbl">{t("Bo'lim")}</text>
      <view className="chips">
        {saved.map((row) => (
          <Tap key={row.id} className="chip" isOn={row.id === values.categoryId}
            onTap={() => set.categoryId(row.id)}><text>{row.name}</text></Tap>
        ))}
        {offered.map((one) => (
          <Tap key={one.name} className="chip" onTap={() => addOffered(one)}><text>{t(one.name)}</text></Tap>
        ))}
        {isOwner && <Tap className="chip" onTap={() => setAdding(true)}><text>+ {t("Bo'lim")}</text></Tap>}
      </view>
      {isAdding && (
        <>
          <view className="catrow">
            <Field value={values.newName} onChange={set.newName} placeholder={t("Yangi bo'lim nomi")} maxLength={60} />
            <Tap className="btn sm" isOff={values.newName.trim().length < 2}
              onTap={() => addKind(values.newName.trim(), values.isPersonal)}><text>{t("Qo'shish")}</text></Tap>
          </view>
          {isOut && (
            <Toggle label={t("Uyga olingan pul (foydani kamaytirmaydi)")} value={values.isPersonal} onChange={set.isPersonal} />
          )}
        </>
      )}
      <Choice label={t("To'lov turi")} value={values.method} onChange={set.method}
        options={[{ value: 'cash', label: t('Naqd') }, { value: 'card', label: t('Karta') }]} />
      <Field label={t('Izoh')} value={values.note} onChange={set.note} maxLength={300}
        placeholder={isOut ? t('Masalan: svet puli') : t("Masalan: uydan qo'shildi")} />
      <ErrorText>{error}</ErrorText>
      <Tap className={isOut ? 'btn nasiya' : 'btn'} isOff={isBusy}
        onTap={() => submit(save, () => (values.sum ? '' : t('Summani yozing.')))}><text>{t('Saqlash')}</text></Tap>
    </Sheet>
  );
}
