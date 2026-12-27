// Page of the person who runs the service: shops, payments, invite codes. Opens at /admin.
import { useEffect, useMemo, useState } from 'react';
import { createApi } from '../../core/api.js';
import { localDay } from '../../core/dates.js';
import { errorText } from '../../core/texts/errors.js';
import { dayName, phoneText, readNumber } from '../../core/texts/format.js';
import { mark } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Field, SearchField } from '../../ui/fields.jsx';
import { searchKey } from '../../core/texts/search.js';

const STATES = { free: mark('Bepul'), active: mark("To'langan"), ending: mark('Tugayapti'), grace: mark('Muddati o\'tgan'), read_only: mark("Faqat o'qish") };

/** Requests with the administrator's own token. It is forgotten when the page is closed. */
function useAdminApi(apiUrl) {
  const [token, setToken] = useState(null);
  const api = useMemo(() => createApi({ baseUrl: apiUrl, fetch: (...all) => window.fetch(...all),
    tokens: { get: () => ({ access: token }) }, onLoggedOut: () => setToken(null) }), [apiUrl, token]);
  return { api, token, setToken };
}

/** Login form of the administrator. */
function AdminLogin({ api, onEnter }) {
  const { t } = useShop();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const enter = async (event) => {
    event.preventDefault();
    try {
      const answer = await api.post('/admin/login', { login, password });
      onEnter(answer.access_token);
    } catch (failure) {
      setError(errorText(failure, t));
    }
  };
  return (
    <form className="gate" onSubmit={enter}>
      <div className="card">
        <h1>{t('Administrator')}</h1>
        <Field label={t('Login')} value={login} onChange={setLogin} autoComplete="username" />
        <Field label={t('Parol')} type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && <div className="err">{error}</div>}
        <button className="btn">{t('Kirish')}</button>
      </div>
    </form>
  );
}

/** One shop: who, until when it is paid, and the two things the administrator does. */
function ShopRow({ shop, onPaid, onPin }) {
  const { t } = useShop();
  const [months, setMonths] = useState('1');
  const [pin, setPin] = useState('');
  const { state, paid_until: until, days } = shop.subscription;
  return (
    <div className="h">
      <div className="hh"><b>{shop.name}</b><span className={['grace', 'read_only', 'ending'].includes(state) ? 'tag late' : 'tag'}>{t(STATES[state])}</span></div>
      <div className="mut sm">
        {shop.owner_name} · {phoneText(shop.owner_phone)} · {t('ochilgan')} {dayName(localDay(shop.created_at), t)}
        {until && ` · ${t("to'langan")} ${dayName(until, t)} (${days} ${t('kun')})`}
        {shop.last_change_at && ` · ${t('oxirgi yozuv')} ${dayName(localDay(shop.last_change_at), t)}`}
      </div>
      <div className="catrow mt">
        <Field value={months} onChange={setMonths} inputMode="numeric" aria-label={t('oy')} />
        <button className="btn sm" onClick={() => onPaid(shop, readNumber(months))}>{t('Pul oldim (oy)')}</button>
      </div>
      <div className="catrow">
        <Field value={pin} onChange={(text) => setPin(text.replace(/\D/g, '').slice(0, 4))} placeholder={t('Yangi PIN')} inputMode="numeric" />
        <button className="btn sm ghost" disabled={pin.length < 4} onClick={() => { onPin(shop, pin); setPin(''); }}>{t('PIN berish')}</button>
      </div>
    </div>
  );
}

/** The page. */
export function AdminPage({ apiUrl }) {
  const { t } = useShop();
  const { api, token, setToken } = useAdminApi(apiUrl);
  const [shops, setShops] = useState([]);
  const [invites, setInvites] = useState([]);
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setShops(await api.get('/admin/shops'));
    setInvites(await api.get('/admin/invites'));
  };
  const run = async (work, text) => {
    try {
      await work();
      await load();
      setMessage(text);
    } catch (error) {
      setMessage(errorText(error, t));
    }
  };
  useEffect(() => { if (token) run(async () => {}, ''); }, [token]);
  if (!token) return <AdminLogin api={api} onEnter={setToken} />;

  const shown = shops.filter((shop) => searchKey(`${shop.name} ${shop.owner_name}`).includes(searchKey(search))
    || shop.owner_phone.includes(search.replace(/\D/g, '') || '—'));
  return (
    <main className="admin">
      <h1>{t('Do\'konlar')}: {shops.length}</h1>
      {message && <p className="note" role="status">{message}</p>}
      <div className="catrow mt">
        <Field value={note} onChange={setNote} placeholder={t('Kim uchun (izoh)')} maxLength={120} />
        <button className="btn sm" onClick={() => run(() => api.post('/admin/invites', { note }).then(() => setNote('')), t('Taklif kodi yaratildi'))}>
          + {t('Taklif kodi')}
        </button>
      </div>
      {invites.filter((invite) => !invite.used_at).slice(0, 10).map((invite) => (
        <div className="lp" key={invite.code}><b>{invite.code}</b><span className="mut">{invite.note}</span></div>
      ))}
      <div className="mt"><SearchField value={search} onChange={setSearch} label={t("Do'kon, egasi yoki telefon")} /></div>
      {shown.map((shop) => (
        <ShopRow key={shop.id} shop={shop}
          onPaid={(one, months) => run(() => api.post(`/admin/shops/${one.id}/paid`, { months }), `${one.name}: ${t("to'lov yozildi")}`)}
          onPin={(one, pin) => run(() => api.post(`/admin/shops/${one.id}/owner-pin`, { pin }), `${one.name}: ${t('yangi PIN berildi')}`)} />
      ))}
    </main>
  );
}
