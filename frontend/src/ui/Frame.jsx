// The frame around every page: green top bar, notices and the menu.
import { mark } from '../core/texts/translate.js';
import { useShop } from './context.jsx';
import { Icon, Logo } from './icons.jsx';
import { Notices } from './Notices.jsx';

// `wide` items are in the menu only on a computer. On a phone they are inside "Yana".
const MENU = [
  { name: 'home', icon: 'home', label: mark('Bosh sahifa') },
  { name: 'customers', icon: 'book', label: mark('Mijozlar') },
  { name: 'sale', icon: 'sale', label: mark('Savdo') },
  { name: 'suppliers', icon: 'supplier', label: mark("Ta'minot"), isOwner: true },
  { name: 'goods', icon: 'goods', label: mark('Mollar'), isWide: true },
  { name: 'cash', icon: 'cash', label: mark('Kassa'), isWide: true },
  { name: 'report', icon: 'report', label: mark('Hisobot'), isWide: true, isOwner: true },
  { name: 'settings', icon: 'settings', label: mark('Sozlamalar'), isWide: true },
  { name: 'more', icon: 'more', label: mark('Yana'), isPhone: true },
];

/** Logo, name of the shop, branch buttons and the lock. */
function TopBar() {
  const { app, t, state, user, branches, branch } = useShop();
  return (
    <header id="top">
      <div className="tb">
        <div className="brand">
          <span className="mk"><Logo /></span>
          <span>
            <b>{state.session.account.name}</b>
            <small>{t("do'kon daftari")} · {user.name}</small>
          </span>
        </div>
        {branches.length > 1 && (
          <div className={branches.length > 3 ? 'shops many' : 'shops'} role="group" aria-label={t("Do'kon")}>
            {branches.map((one) => (
              <button key={one.id} aria-pressed={one.id === branch.id}
                onClick={() => app.choose('branchId', one.id)}>{one.name}</button>
            ))}
          </div>
        )}
        <button className="lockb" title={t('Qulflash')} aria-label={t('Qulflash')}
          onClick={() => app.store.change({ isLocked: true })}><Icon name="lock" /></button>
      </div>
    </header>
  );
}

/** Menu at the bottom of a phone or on the left side of a computer. */
function Menu({ current }) {
  const { nav, t, isOwner } = useShop();
  const items = MENU.filter((item) => isOwner || !item.isOwner);
  const isCurrent = (item) => item.name === current
    || (item.name === 'more' && items.some((other) => other.isWide && other.name === current));
  const columns = items.filter((item) => !item.isWide).length;
  return (
    <nav id="nav" aria-label={t("Bo'limlar")} style={{ '--cols': columns }}>
      {items.map((item) => (
        <button key={item.name} className={item.isWide ? 'dk' : item.isPhone ? 'mb' : ''}
          aria-current={isCurrent(item) ? 'page' : undefined} onClick={() => nav.goTo(item.name)}>
          <Icon name={item.icon} /><span>{t(item.label)}</span>
        </button>
      ))}
    </nav>
  );
}

/** Puts a page between the top bar and the menu. */
export function Frame({ current, children }) {
  return (
    <>
      <TopBar />
      <Notices />
      <div id="wrap">
        <Menu current={current} />
        <main>{children}</main>
      </div>
    </>
  );
}
