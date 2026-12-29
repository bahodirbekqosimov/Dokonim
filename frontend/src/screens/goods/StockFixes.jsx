// Corrections of the stock made by hand: from what, to what, by whom and when.
import { useEffect, useState } from 'react';
import { momentLabel, quantity } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';

const SHOWN = 3;

/** One correction. A size is shown with its name. */
function FixRow({ row, item }) {
  const { t, tables, personName } = useShop();
  const size = row.item_id === item.id ? null : tables.items.get(row.item_id);
  const about = [personName(row.created_by), momentLabel(row.happened_at, t), row.note];
  return (
    <div>
      {size && `${size.name}: `}
      <b>{quantity(row.before)} → {quantity(row.after)}</b> {t(item.unit)} · {about.filter(Boolean).join(' · ')}
    </div>
  );
}

/** The last corrections of a product and its sizes. The server keeps them, so internet is needed. */
export function StockFixes({ item }) {
  const { app, t } = useShop();
  const [{ rows, error }, setAnswer] = useState({ rows: [] });
  const [isWhole, setWhole] = useState(false);
  useEffect(() => {
    app.api.get(`/items/${item.id}/corrections`)
      .then((all) => setAnswer({ rows: all }))
      .catch((failure) => setAnswer({ rows: [], error: failure.code }));
  }, [app, item.id]);
  if (error === 'offline') {
    return <p className="mut sm">{t("Qoldiq tuzatishlarini ko'rish uchun internet kerak.")}</p>;
  }
  if (rows.length === 0) return null;
  return (
    <div className="note ehist">
      <b>✎ {t('Qoldiq tuzatildi')}</b>
      {(isWhole ? rows : rows.slice(0, SHOWN)).map((row) => <FixRow key={row.id} row={row} item={item} />)}
      {rows.length > SHOWN && !isWhole && (
        <button type="button" className="lnk" onClick={() => setWhole(true)}>{t('Hammasi')} ({rows.length})</button>
      )}
    </div>
  );
}
