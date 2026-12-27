// Putting a basket aside, estimates for customers, and choosing the quick buttons.
import { useState } from 'react';
import { listItems } from '../../core/data/goods.js';
import { activeRows } from '../../core/data/tables.js';
import { localDay, nowIso } from '../../core/dates.js';
import { errorText } from '../../core/texts/errors.js';
import { momentLabel, money, number, quantity } from '../../core/texts/format.js';
import { quoteText, shopTitle } from '../../core/texts/messages.js';
import { findByName } from '../../core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { Field, SearchField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { BackLink, Empty, MenuRow } from '../../ui/rows.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { useBasket } from './use_basket.js';

const TILE_LIMIT = 12;

/** Saves the open basket with a name: `cart` waits for the customer, `quote` is an estimate. */
export function SaveBasket({ kind }) {
  const { t, nav, act, newId, branch, show } = useShop();
  const basket = useBasket();
  const { values, set, submit } = useForm({ title: '' });
  const isQuote = kind === 'quote';
  const save = async () => {
    const id = newId();
    await act('basket.save', { id, happened_at: nowIso(), branch_id: branch.id, kind, title: values.title.trim(),
      lines: basket.lines.map(({ item_id: itemId, name, unit, unit_size: size, qty, price }) =>
        ({ item_id: itemId, name, unit, unit_size: size, qty, price })) });
    await basket.clear();
    show(t('Saqlandi'));
    if (isQuote) nav.replace('quote', { id });
    else nav.back();
  };
  return (
    <Sheet title={isQuote ? t('Smeta') : t('Savatni kutib turish')}>
      <p className="mut sm">
        {isQuote ? t('Narxlar mijozga yuboriladi. Sotuv ham, qarz ham yozilmaydi.')
          : t("Bu savat saqlanib turadi, boshqa mijozga sotishingiz mumkin.")}
      </p>
      <Field label={isQuote ? t('Kim uchun') : t('Kimniki (ixtiyoriy)')} value={values.title} onChange={set.title}
        maxLength={80} placeholder={t('Masalan: Akmal usta')} data-focus />
      <button className="btn" onClick={() => submit(save)}>{t('Saqlash')} · {money(basket.total, t)}</button>
    </Sheet>
  );
}

/** List of estimates. */
export function QuotesPage() {
  const { t, nav, tables, branch } = useShop();
  const quotes = activeRows(tables, 'baskets')
    .filter((row) => row.kind === 'quote' && row.branch_id === branch.id)
    .sort((one, two) => two.created_at.localeCompare(one.created_at));
  return (
    <>
      <BackLink label={t('Savdo')} />
      <h1>{t('Smetalar')}</h1>
      <p className="mut">{t("Savatga mol yig'ib, «Smeta» tugmasini bosing.")}</p>
      {quotes.length === 0 ? <Empty>{t("Hali yozuv yo'q.")}</Empty> : (
        <div className="box2">
          {quotes.map((quote) => (
            <MenuRow key={quote.id} title={quote.title || t('Smeta')} end={money(quote.total, t)}
              text={`${momentLabel(quote.created_at, t)} · ${quote.lines.length} ${t('xil')}`}
              onClick={() => nav.open('quote', { id: quote.id })} />
          ))}
        </div>
      )}
    </>
  );
}

/** One estimate: send it, or turn it into a sale. */
export function QuoteSheet({ id }) {
  const { t, nav, tables, state, branch, branches, newId } = useShop();
  const basket = useBasket();
  const quote = tables.baskets.get(id);
  const text = quoteText({ shop: shopTitle(state.session.account, branch, branches), title: quote.title,
    day: localDay(quote.created_at), lines: quote.lines, total: quote.total }, t);
  const sell = async () => {
    await basket.save(quote.lines.map((line) => ({ ...line, id: newId() })));
    nav.goTo('sale');
  };
  return (
    <Sheet title={quote.title || t('Smeta')}>
      {quote.lines.map((line, index) => (
        <div className="lp" key={index}>
          <span><b>{line.name}</b><small>{quantity(line.qty)} {t(line.unit)} × {number(line.price)}</small></span>
          <b>{number(line.qty * line.price)}</b>
        </div>
      ))}
      <div className="tot"><span>{t('Jami')}</span><b>{money(quote.total, t)}</b></div>
      <SendButtons text={text} />
      <button className="btn" onClick={sell}>{t("Savatga o'tkazish")}</button>
      <button className="btn danger" onClick={() => nav.replace('confirm', {
        question: t("Smeta o'chirilsinmi?"), action: 'basket.delete', data: { id } })}>{t("O'chirish")}</button>
    </Sheet>
  );
}

/** The owner chooses which goods are on the quick buttons of this branch. */
export function TilePicker() {
  const { t, nav, app, tables, branch, show } = useShop();
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(branch.layout?.tiles ?? []);
  const [error, setError] = useState('');
  const items = listItems(tables, branch.id).filter((item) => !item.parent_id);
  const shown = search.trim() ? findByName(items, search) : items;
  const toggle = (id) => setChosen(chosen.includes(id) ? chosen.filter((one) => one !== id)
    : [...chosen, id].slice(0, TILE_LIMIT));
  const save = async (tiles) => {
    try {
      await app.api.put(`/branches/${branch.id}`, { name: branch.name, trade_types: branch.trade_types,
        layout: { ...branch.layout, tiles } });
      app.syncNow();
      show(t('Saqlandi'));
      nav.back();
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure, t));
    }
  };
  return (
    <Sheet title={t('Tez tugmalar')}>
      <p className="mut sm">{t('Savdo oynasida chiqadigan mollarni tanlang, 12 tagacha.')}</p>
      <SearchField value={search} onChange={setSearch} label={t('Mol qidirish')} />
      <div className="tplist">
        {shown.map((item) => (
          <button key={item.id} className="chip" aria-pressed={chosen.includes(item.id)}
            onClick={() => toggle(item.id)}>{item.name}</button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="twobtn">
        <button className="btn ghost" onClick={() => save([])}>{t("Avtomatik: ko'p sotilgani")}</button>
        <button className="btn" onClick={() => save(chosen)}>{t('Saqlash')} ({chosen.length})</button>
      </div>
    </Sheet>
  );
}
