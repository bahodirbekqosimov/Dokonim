// What is waiting on the phone, and records the server did not accept.
import { useEffect, useState } from 'react';
import { codeText, errorText } from '../../core/texts/errors.js';
import { momentLabel, number } from '../../core/texts/format.js';
import { mark } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { BackLink, Empty } from '../../ui/rows.jsx';

const NAMES = {
  sale: mark('Savdo'), plan: mark("Bo'lib sotish"), payment: mark("Qarz to'lovi"), return: mark('Qaytarish'),
  customer: mark('Mijoz'), group: mark('Guruh'), item: mark('Mol'), stock: mark("Qoldiqni to'g'rilash"),
  stock_in: mark('Mol keldi'), supplier: mark("Ta'minotchi"), supplier_payment: mark("Ta'minotchiga to'lov"),
  cash: mark('Kassa'), cash_category: mark("Kassa bo'limi"), basket: mark('Savat'),
};

/** Short description of a record: its kind and name or sum. */
function actionText({ action, data }, t) {
  const kind = t(NAMES[action.split('.')[0]] ?? action);
  const lines = data.lines ?? data.sale?.lines ?? [];
  const about = data.name ?? (data.amount ? number(data.amount) : lines.map((line) => line.name).filter(Boolean).join(', '));
  return about ? `${kind}: ${about}` : kind;
}

/** State of the sync and the records that wait. */
export function SyncPage() {
  const { t, app, state } = useShop();
  const { sync, queue } = state;
  return (
    <>
      <BackLink />
      <h1>{t('Sinxronlash')}</h1>
      <div className={sync.error ? 'note' : 'ok-line'}>
        {sync.error ? codeText(sync.error, t) : `✓ ${t("Ma'lumotlar serverda saqlangan")}`}
      </div>
      {sync.lastTime && <p className="mut mt">{t('Oxirgi marta')}: {momentLabel(sync.lastTime, t)}</p>}
      <button className="btn mt" disabled={sync.isRunning} onClick={() => app.syncNow()}>
        {sync.isRunning ? t('Kutib turing…') : t('Hozir yuborish')}
      </button>
      <h2 className="mt">{t('Kutayotgan yozuvlar')}: {queue.length}</h2>
      <p className="mut sm">{t("Internet bo'lmasa ham ishlayvering: yozuvlar telefonda saqlanadi va internet kelganda o'zi yuboriladi.")}</p>
      {queue.length > 0 && (
        <div className="box2">
          {queue.map((action) => (
            <div className="irow" key={action.op}>
              <span><b>{actionText(action, t)}</b><small>{momentLabel(action.made_at, t)}</small></span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** Refused records. A person looks at each one and writes it again if it is needed. */
export function RejectsPage() {
  const { t, app, show, personName } = useShop();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = () => app.api.get('/sync/rejects')
    .then((all) => {
      const open = all.filter((row) => !row.resolved_at);
      setRows(open);
      app.store.change({ rejected: open.length });
    })
    .catch((failure) => setError(errorText(failure, t)));
  useEffect(() => { load(); }, []);
  const resolve = async (id) => {
    try {
      await app.api.post(`/sync/rejects/${id}/resolve`);
      await load();
      show(t('Bajarildi'));
    } catch (failure) {
      setError(errorText(failure, t));
    }
  };
  return (
    <>
      <BackLink />
      <h1>{t('Qabul qilinmagan yozuvlar')}</h1>
      <p className="mut">{t("Bu yozuvlarni server saqlay olmadi. Ko'rib chiqing va kerak bo'lsa qaytadan yozing.")}</p>
      {error && <p className="err">{error}</p>}
      {rows?.length === 0 && <Empty title={t("Bunday yozuv yo'q")} />}
      {rows?.map((row) => {
        const data = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
        return (
          <div className="h" key={row.id}>
            <div className="hh"><span className="mut sm">{momentLabel(row.created_at, t)} · {personName(row.created_by)}</span></div>
            <b>{actionText({ action: row.action, data }, t)}</b>
            <div className="coral sm">{codeText(row.error, t)}</div>
            <button className="lnk" onClick={() => resolve(row.id)}>{t("Ko'rib chiqdim")}</button>
          </div>
        );
      })}
    </>
  );
}
