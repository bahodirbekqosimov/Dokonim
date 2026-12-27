// What is waiting on the phone, and records the server did not accept.
import { useEffect, useState } from '@lynx-js/react';
import { codeText, errorText } from 'core/texts/errors.js';
import { momentLabel, number } from 'core/texts/format.js';
import { mark } from 'core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { BackLink, Empty } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
      <text className="h1">{t('Sinxronlash')}</text>
      <text className={sync.error ? 'note' : 'ok-line'}>
        {sync.error ? codeText(sync.error, t) : `✓ ${t("Ma'lumotlar serverda saqlangan")}`}
      </text>
      {sync.lastTime && <text className="p mut mt">{t('Oxirgi marta')}: {momentLabel(sync.lastTime, t)}</text>}
      <Tap className="btn mt" isOff={sync.isRunning} onTap={() => app.syncNow()}>
        <text>{sync.isRunning ? t('Kutib turing…') : t('Hozir yuborish')}</text>
      </Tap>
      <text className="h2 mt">{t('Kutayotgan yozuvlar')}: {queue.length}</text>
      <text className="p mut sm">{t("Internet bo'lmasa ham ishlayvering: yozuvlar telefonda saqlanadi va internet kelganda o'zi yuboriladi.")}</text>
      {queue.length > 0 && (
        <view className="box2">
          {queue.map((action) => (
            <view className="irow" key={action.op}>
              <view><text className="b">{actionText(action, t)}</text><text className="small">{momentLabel(action.made_at, t)}</text></view>
            </view>
          ))}
        </view>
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
      <text className="h1">{t('Qabul qilinmagan yozuvlar')}</text>
      <text className="p mut">{t("Bu yozuvlarni server saqlay olmadi. Ko'rib chiqing va kerak bo'lsa qaytadan yozing.")}</text>
      {error && <text className="p err">{error}</text>}
      {rows?.length === 0 && <Empty title={t("Bunday yozuv yo'q")} />}
      {rows?.map((row) => {
        const data = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
        return (
          <view className="h" key={row.id}>
            <text className="hh"><text className="mut sm">{momentLabel(row.created_at, t)} · {personName(row.created_by)}</text></text>
            <text className="b">{actionText({ action: row.action, data }, t)}</text>
            <text className="coral sm">{codeText(row.error, t)}</text>
            <Tap className="lnk" onTap={() => resolve(row.id)}><text>{t("Ko'rib chiqdim")}</text></Tap>
          </view>
        );
      })}
    </>
  );
}
