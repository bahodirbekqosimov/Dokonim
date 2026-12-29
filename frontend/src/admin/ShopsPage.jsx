// List of all shops with search and filters by state.
import { today } from '../core/dates.js';
import { phoneText } from '../core/texts/format.js';
import { searchKey } from '../core/texts/search.js';
import { SearchField } from '../ui/fields.jsx';
import { Icon } from '../ui/icons.jsx';
import { useKept, useLoad } from './panel.jsx';
import { Head, Link, StateTag, Wait } from './parts.jsx';
import { existingShops, sortShops, STATES, stateOf } from './states.js';
import { agoText, t, untilText } from './texts.js';

/** True if the shop's name, the owner or the phone number has the searched text. */
function matches(shop, text) {
  const digits = text.replace(/\D/g, '');
  return searchKey(`${shop.name} ${shop.owner_name}`).includes(searchKey(text))
    || (digits.length >= 2 && shop.owner_phone.includes(digits));
}

/** Buttons with the number of shops in every state. States without shops are hidden. Deleted shops have only their own button. */
function Filters({ shops, value, onChange }) {
  const count = (state) => shops.filter((shop) => stateOf(shop) === state).length;
  const options = [['all', t('Hammasi'), existingShops(shops).length],
    ...Object.entries(STATES).map(([state, { label }]) => [state, t(label), count(state)])];
  return (
    <div className="a-filters" role="group" aria-label={t('Holati')}>
      {options.filter(([state, , number]) => number > 0 || state === 'all' || state === value).map(([state, label, number]) => (
        <button key={state} aria-pressed={state === value} onClick={() => onChange(state)}>{label} <span>{number}</span></button>
      ))}
    </div>
  );
}

/** The page. The search and the filter stay when the person comes back from a shop. */
export function ShopsPage() {
  const load = useLoad('/admin/shops');
  const [search, setSearch] = useKept('shops.search', '');
  const [state, setState] = useKept('shops.state', 'all');
  if (!load.data) return <Wait load={load} />;
  const day = today();
  const chosen = state === 'all' ? existingShops(load.data) : load.data.filter((shop) => stateOf(shop) === state);
  const shown = sortShops(chosen).filter((shop) => matches(shop, search));
  return (
    <>
      <Head title={t("Do'konlar")}>
        <Link to="/admin/shops/new" className="btn"><Icon name="plus" />{t("Do'kon ochish")}</Link>
      </Head>
      <SearchField value={search} onChange={setSearch} label={t("Do'kon nomi, egasi yoki telefoni")} />
      <Filters shops={load.data} value={state} onChange={setState} />
      {shown.length === 0 && <p className="a-empty">{t("Bunday do'kon yo'q.")}</p>}
      {shown.length > 0 && (
        <div className="a-list">
          <div className="a-row shop title" aria-hidden="true">
            <span>{t("Do'kon")}</span><span>{t('Telefon')}</span><span>{t('Holati')}</span><span>{t('Muddati')}</span><span>{t('Oxirgi yozuv')}</span>
          </div>
          {shown.map((shop) => (
            <Link key={shop.id} to={`/admin/shops/${shop.id}`} className="a-row shop">
              <span className="who"><b>{shop.name}</b><small>{shop.owner_name}</small></span>
              <span className="phone">{phoneText(shop.owner_phone)}</span>
              <span className="state"><StateTag shop={shop} /></span>
              <span className="until">{untilText(shop.subscription)}</span>
              <span className="seen">{agoText(shop.last_change_at, day)}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
