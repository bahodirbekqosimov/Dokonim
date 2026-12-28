// The administrator's panel: login, menu and the open page. Only /admin loads this part of the website.
import { useEffect, useRef, useState } from 'react';
import { Icon, Logo } from '../ui/icons.jsx';
import { useLook } from '../ui/look.js';
import { AdminsPage } from './AdminsPage.jsx';
import { InvitesPage } from './InvitesPage.jsx';
import { LoginPage } from './LoginPage.jsx';
import { OpenShopPage } from './OpenShopPage.jsx';
import { OverviewPage } from './OverviewPage.jsx';
import { PanelProvider, useAddress, useLoad, useLogin, usePanel } from './panel.jsx';
import { Link, Wait } from './parts.jsx';
import { PaymentsPage } from './PaymentsPage.jsx';
import { ShopPage } from './ShopPage.jsx';
import { ShopsPage } from './ShopsPage.jsx';
import { t } from './texts.js';
import './admin.css';

/** The menu. `short` is for the narrow bar of a phone. */
const MENU = [
  { part: undefined, to: '/admin', icon: 'home', text: 'Bosh sahifa', short: 'Bosh sahifa' },
  { part: 'shops', to: '/admin/shops', icon: 'shop', text: "Do'konlar", short: "Do'konlar" },
  { part: 'payments', to: '/admin/payments', icon: 'cash', text: "To'lovlar", short: "To'lovlar" },
  { part: 'invites', to: '/admin/invites', icon: 'ticket', text: 'Taklif kodlari', short: 'Kodlar' },
  { part: 'admins', to: '/admin/admins', icon: 'people', text: 'Administratorlar', short: 'Adminlar' },
];

/** Links to the pages: a column on a computer, a bar at the bottom on a phone. */
function Menu() {
  const { parts, admin, leave } = usePanel();
  return (
    <aside className="a-menu">
      <div className="a-brand"><Logo /><div><b>Dökonim</b><span>{t('Boshqaruv')}</span></div></div>
      <nav aria-label={t("Bo'limlar")}>
        {MENU.map(({ part, to, icon, text, short }) => (
          <Link key={to} to={to} aria-current={parts[0] === part ? 'page' : undefined}>
            <Icon name={icon} /><span className="long">{t(text)}</span><span className="short">{t(short)}</span>
          </Link>
        ))}
      </nav>
      <div className="a-me">
        <span>{admin.name || admin.login}</span>
        <button onClick={leave} aria-label={t('Chiqish')} title={t('Chiqish')}><Icon name="leave" /></button>
      </div>
    </aside>
  );
}

/** The page of the address. */
function Page() {
  const { parts: [part, id] } = usePanel();
  if (part === 'shops' && id === 'new') return <OpenShopPage />;
  if (part === 'shops' && id) return <ShopPage key={id} id={id} />;
  if (part === 'shops') return <ShopsPage />;
  if (part === 'payments') return <PaymentsPage />;
  if (part === 'invites') return <InvitesPage />;
  if (part === 'admins') return <AdminsPage />;
  return <OverviewPage />;
}

/** The frame after the login. First it asks the server who this is. */
function Frame() {
  const panel = usePanel();
  const me = useLoad('/admin/me');
  if (!me.data) return <Wait load={me} />;
  return (
    <PanelProvider value={{ ...panel, admin: me.data }}>
      <div className="a-frame">
        <Menu />
        <main><Page /></main>
      </div>
    </PanelProvider>
  );
}

/** The whole panel. `show(text)` puts a short message on the screen for some seconds. */
export function AdminApp({ apiUrl }) {
  const { api, token, enter, leave } = useLogin(apiUrl);
  const { parts, go } = useAddress();
  const [message, setMessage] = useState('');
  // Last answers of the server and chosen filters. Another person must not see them after a logout.
  const memory = useRef(new Map());
  useLook({ theme: 'auto', isBig: false });
  useEffect(() => { document.title = `Dökonim · ${t('Boshqaruv')}`; }, []);
  useEffect(() => { if (!token) memory.current.clear(); }, [token]);
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!token) return <LoginPage api={api} onEnter={enter} />;
  return (
    <PanelProvider value={{ api, parts, go, enter, leave, show: setMessage, memory: memory.current }}>
      <Frame />
      <div className={message ? 'a-message on' : 'a-message'} role="status" aria-live="polite">{message}</div>
    </PanelProvider>
  );
}
