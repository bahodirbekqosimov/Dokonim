// Putting a basket aside, estimates for customers, and choosing the quick buttons.
import { useState } from '@lynx-js/react';
import { listItems } from 'core/data/goods.js';
import { activeRows } from 'core/data/tables.js';
import { localDay, nowIso } from 'core/dates.js';
import { errorText } from 'core/texts/errors.js';
import { momentLabel, money, number, quantity } from 'core/texts/format.js';
import { quoteText, shopTitle } from 'core/texts/messages.js';
import { findByName } from 'core/texts/search.js';
import { useShop } from '../../ui/context.jsx';
import { Field, SearchField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { BackLink, Empty, MenuRow } from '../../ui/rows.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { useBasket } from './use_basket.js';
import { Tap } from '../../ui/Tap.jsx';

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
      <text className="p mut sm">
        {isQuote ? t('Narxlar mijozga yuboriladi. Sotuv ham, qarz ham yozilmaydi.')
          : t("Bu savat saqlanib turadi, boshqa mijozga sotishingiz mumkin.")}
      </text>
      <Field label={isQuote ? t('Kim uchun') : t('Kimniki (ixtiyoriy)')} value={values.title} onChange={set.title}
        maxLength={80} placeholder={t('Masalan: Akmal usta')} data-focus />
      <Tap className="btn" onTap={() => submit(save)}><text>{t('Saqlash')} · {money(basket.total, t)}</text></Tap>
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
      <text className="h1">{t('Smetalar')}</text>
      <text className="p mut">{t("Savatga mol yig'ib, «Smeta» tugmasini bosing.")}</text>
      {quotes.length === 0 ? <Empty>{t("Hali yozuv yo'q.")}</Empty> : (
        <view className="box2">
          {quotes.map((quote) => (
            <MenuRow key={quote.id} title={quote.title || t('Smeta')} end={money(quote.total, t)}
              text={`${momentLabel(quote.created_at, t)} · ${quote.lines.length} ${t('xil')}`}
              onClick={() => nav.open('quote', { id: quote.id })} />
          ))}
        </view>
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
        <view className="lp" key={index}>
          <view><text className="b">{line.name}</text><text className="small">{quantity(line.qty)} {t(line.unit)} × {number(line.price)}</text></view>
          <text className="b">{number(line.qty * line.price)}</text>
        </view>
      ))}
      <view className="tot"><text>{t('Jami')}</text><text className="b">{money(quote.total, t)}</text></view>
      <SendButtons text={text} />
      <Tap className="btn" onTap={sell}><text>{t("Savatga o'tkazish")}</text></Tap>
      <Tap className="btn danger" onTap={() => nav.replace('confirm', {
        question: t("Smeta o'chirilsinmi?"), action: 'basket.delete', data: { id } })}><text>{t("O'chirish")}</text></Tap>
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
      <text className="p mut sm">{t('Savdo oynasida chiqadigan mollarni tanlang, 12 tagacha.')}</text>
      <SearchField value={search} onChange={setSearch} label={t('Mol qidirish')} />
      <view className="tplist">
        {shown.map((item) => (
          <Tap key={item.id} className="chip" isOn={chosen.includes(item.id)}
            onTap={() => toggle(item.id)}><text>{item.name}</text></Tap>
        ))}
      </view>
      <ErrorText>{error}</ErrorText>
      <view className="twobtn">
        <Tap className="btn ghost" onTap={() => save([])}><text>{t("Avtomatik: ko'p sotilgani")}</text></Tap>
        <Tap className="btn" onTap={() => save(chosen)}><text>{t('Saqlash')} ({chosen.length})</text></Tap>
      </view>
    </Sheet>
  );
}
