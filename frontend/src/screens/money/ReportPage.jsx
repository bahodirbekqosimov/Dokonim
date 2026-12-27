// Reports for the owner: end of the day, month, other days, sellers and the Excel file.
import { useEffect, useState } from 'react';
import { dayReport } from '../../core/data/report.js';
import { addDays, addMonths, dayParts, makeDay, monthLength } from '../../core/dates.js';
import { errorText } from '../../core/texts/errors.js';
import { dayLabel, MONTHS, money, number } from '../../core/texts/format.js';
import { shopTitle } from '../../core/texts/messages.js';
import { dayEndText } from '../../core/texts/day_end.js';
import { shareFile } from '../../platform/share.js';
import { useShop } from '../../ui/context.jsx';
import { Choice } from '../../ui/fields.jsx';
import { Icon } from '../../ui/icons.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Kpi, PageHead } from '../../ui/rows.jsx';
import { DayChooser } from '../sales/SalesPage.jsx';

const KEPT_DAYS = 90;

/** A number with a title in a list. Zero rows are hidden. */
function Row({ title, value, sign = '', tone = '' }) {
  if (!value) return null;
  return <div className="lp"><span>{title}</span><b className={tone}>{sign}{number(value)}</b></div>;
}

/** What should be in the cash desk at the end of the day. */
function CashDesk({ cash }) {
  const { t } = useShop();
  return (
    <div className="panel mt">
      <h2>{t("Kassada bo'lishi kerak")}</h2>
      <Row title={t('Naqd savdo')} value={cash.sales} sign="+" tone="green" />
      <Row title={t("Qarz to'lovlari")} value={cash.debt_payments} sign="+" tone="green" />
      <Row title={t('Boshqa kirim')} value={cash.income} sign="+" tone="green" />
      <Row title={t("Ta'minotchilarga to'landi")} value={cash.suppliers} sign="−" tone="coral" />
      <Row title={t('Xarajatlar')} value={cash.expenses} sign="−" tone="coral" />
      <Row title={t('Uyga olindi')} value={cash.taken_home} sign="−" tone="coral" />
      <Row title={t('Qaytarilgan mol uchun')} value={cash.returns} sign="−" tone="coral" />
      <div className="tot"><span>{t('Kassada')}</span><b>{money(cash.expected, t)}</b></div>
    </div>
  );
}

/** Sales, profit and expenses. */
function Numbers({ report }) {
  const { t } = useShop();
  return (
    <>
      <div className="kpis">
        <Kpi tone="gr" label={t('Savdo')} value={money(report.revenue, t)} note={`${report.sale_count} ${t('ta savdo')}`} />
        <Kpi label={t('Yalpi foyda')} value={money(report.gross_profit, t)} />
        <Kpi label={t('Sof foyda')} value={money(report.net_profit, t)} />
      </div>
      <div className="panel">
        <Row title={t('Naqd')} value={report.by_cash} />
        <Row title={t('Karta')} value={report.by_card} />
        <Row title={t('Nasiya')} value={report.by_credit} tone="coral" />
        <Row title={t('Qaytarildi')} value={report.returns} sign="−" />
        <Row title={t('Sotilgan mol tannarxi')} value={report.cost} />
        <Row title={t("Qarz to'lovlari")} value={report.debt_payments} tone="green" />
        <Row title={t('Kelgan mollar')} value={report.deliveries} />
        <Row title={t('Xarajatlar')} value={report.expenses} tone="coral" />
        {report.expenses_by_category.map((row) => (
          <Row key={row.name} title={`· ${row.name || t("Bo'limsiz")}`} value={row.amount} />
        ))}
        <Row title={t('Uyga olindi')} value={report.taken_home} />
      </div>
      {report.no_cost_total !== 0 && (
        <p className="note">
          {t("Olish narxi yozilmagan mollar foydaga qo'shilmadi")}: {number(report.no_cost_total)} (
          {report.no_cost_items.slice(0, 5).map((row) => row.name).join(', ')})
        </p>
      )}
    </>
  );
}

/** Report of a period: counted on the phone for one day, asked from the server for a month. */
function useReport(first, last, branchId) {
  const { app, tables, day } = useShop();
  const isLocal = first === last && first >= addDays(day, -KEPT_DAYS);
  const [answer, setAnswer] = useState({ report: null, error: null });
  useEffect(() => {
    if (isLocal) return undefined;
    let isActual = true;
    setAnswer({ report: null, error: null });
    app.api.get('/reports', { first, last, branch_id: branchId })
      .then((report) => isActual && setAnswer({ report, error: null }))
      .catch((error) => isActual && setAnswer({ report: null, error }));
    return () => { isActual = false; };
  }, [app, first, last, branchId, isLocal, tables]);
  if (isLocal) return { report: dayReport(tables, { first, last, branchId }), error: null };
  return answer;
}

/** Who sold how much. */
function Sellers({ first, last, branchId }) {
  const { app, t } = useShop();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    app.api.get('/reports/sellers', { first, last, branch_id: branchId }).then(setRows).catch(() => setRows([]));
  }, [app, first, last, branchId]);
  if (rows.length < 2) return null;
  return (
    <>
      <h2 className="mt">{t('Sotuvchilar')}</h2>
      <div className="box2 mt">
        {rows.map((row) => (
          <div className="irow" key={row.user_id}>
            <span>
              <b>{row.name}</b>
              <small>
                {row.sale_count} {t('ta savdo')} · {t('nasiya')} {number(row.credit)} · {t("to'lov oldi")} {number(row.payments)}
                {row.cancelled > 0 && ` · ${t('bekor qildi')}: ${row.cancelled}`}
              </small>
            </span>
            <b>{number(row.sales)}</b>
          </div>
        ))}
      </div>
    </>
  );
}

/** Downloads the Excel file of a month. */
function ExcelButton({ year, month, branchId }) {
  const { app, t, show } = useShop();
  const [isBusy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const file = await app.api.request('GET', '/reports/excel',
        { query: { year, month, branch_id: branchId }, asFile: true, timeout: 60000 });
      await shareFile(file, `hisobot-${year}-${String(month).padStart(2, '0')}.xlsx`);
    } catch (error) {
      if (!error.code) throw error;
      show(errorText(error, t));
    }
    setBusy(false);
  };
  return (
    <button className="btn ghost stbtn" disabled={isBusy} onClick={download}>
      <Icon name="report" /><span>{isBusy ? t('Tayyorlanmoqda…') : t('Oylik Excel hisobot')}</span>
    </button>
  );
}

/** The page. */
export function ReportPage() {
  const { t, tables, debts, day, state, branch, branches } = useShop();
  const [mode, setMode] = useState('day');
  const [chosen, setChosen] = useState(day);
  const [scope, setScope] = useState('branch');
  const branchId = scope === 'branch' ? branch.id : null;
  const { year, month } = dayParts(chosen);
  const isMonth = mode === 'month';
  const first = isMonth ? makeDay(year, month, 1) : chosen;
  const last = isMonth ? makeDay(year, month, monthLength(year, month)) : chosen;
  const { report, error } = useReport(first, last, branchId);
  const shop = shopTitle(state.session.account, scope === 'branch' ? branch : null, branches);
  return (
    <>
      <PageHead title={t('Hisobot')}>
        {isMonth ? (
          <div className="dnav">
            <button aria-label={t('Oldingi oy')} onClick={() => setChosen(addMonths(first, -1))}>‹</button>
            <b>{t(MONTHS[month - 1])} {year}</b>
            <button aria-label={t('Keyingi oy')} disabled={last >= day} onClick={() => setChosen(addMonths(first, 1))}>›</button>
          </div>
        ) : <DayChooser value={chosen} onChange={setChosen} />}
      </PageHead>
      <Choice value={mode} onChange={(next) => { setMode(next); setChosen(day); }}
        options={[{ value: 'day', label: t('Kun') }, { value: 'month', label: t('Oy') }]} />
      {branches.length > 1 && (
        <Choice value={scope} onChange={setScope}
          options={[{ value: 'branch', label: branch.name }, { value: 'all', label: t("Hamma do'konlar") }]} />
      )}
      {error && <p className="err">{errorText(error, t)}</p>}
      {!report && !error && <p className="mut">{t('Yuklanmoqda…')}</p>}
      {report && (
        <>
          <Numbers report={report} />
          <CashDesk cash={report.cash} />
          {!isMonth && (
            <>
              <h3 className="lbl">{t('Kun yakunini yuborish')} · {dayLabel(chosen, t)}</h3>
              <SendButtons text={dayEndText({ report, shop, day: chosen, tables, debts }, t)} />
            </>
          )}
          {isMonth && <ExcelButton year={year} month={month} branchId={branchId} />}
          <Sellers first={first} last={last} branchId={branchId} />
        </>
      )}
    </>
  );
}
