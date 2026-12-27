// The frame around every page: green top bar, notices, the page itself and the menu.
import { mark } from 'core/texts/translate.js';
import { useShop } from './context.jsx';
import { Icon, Logo } from './icons.jsx';
import { Notices } from './Notices.jsx';
import { Tap } from './Tap.jsx';

const MENU = [
  { name: 'home', icon: 'home', label: mark('Bosh sahifa') },
  { name: 'customers', icon: 'book', label: mark('Mijozlar') },
  { name: 'sale', icon: 'sale', label: mark('Savdo') },
  { name: 'suppliers', icon: 'supplier', label: mark("Ta'minot"), isOwner: true },
  { name: 'more', icon: 'more', label: mark('Yana') },
];
// These pages are opened from "Yana".
const INSIDE_MORE = ['goods', 'cash', 'report', 'settings'];

/** Logo, name of the shop, branch buttons and the lock. */
function TopBar() {
  const { app, t, state, user, branches, branch } = useShop();
  return (
    <view className="top" style={{ paddingTop: `${lynx.__globalProps.top + 10}px` }}>
      <view className="brand">
        <Logo className="small-logo" />
        <view className="fill">
          <text className="brand-name" text-maxline="1">{state.session.account.name}</text>
          <text className="brand-user" text-maxline="1">{t("do'kon daftari")} · {user.name}</text>
        </view>
        <Tap className="lockb" onTap={app.lock}><Icon name="lock" /></Tap>
      </view>
      {branches.length > 1 && (
        <scroll-view className="shops" scroll-x>
          {branches.map((one) => (
            <Tap key={one.id} className="shop" isOn={one.id === branch.id}
              onTap={() => app.choose('branchId', one.id)}><text>{one.name}</text></Tap>
          ))}
        </scroll-view>
      )}
    </view>
  );
}

/** Menu at the bottom of the screen. */
function Menu({ current }) {
  const { nav, t, isOwner } = useShop();
  const isCurrent = ({ name }) => name === current || (name === 'more' && INSIDE_MORE.includes(current));
  return (
    <view className="menu" style={{ paddingBottom: `${lynx.__globalProps.bottom}px` }}>
      {MENU.filter((item) => isOwner || !item.isOwner).map((item) => (
        <Tap key={item.name} className="menu-item" isOn={isCurrent(item)} onTap={() => nav.goTo(item.name)}>
          <view className="menu-icon"><Icon name={item.icon} /></view>
          <text>{t(item.label)}</text>
        </Tap>
      ))}
    </view>
  );
}

/**
 * Puts a page between the top bar and the menu. `bar` stands above the menu and does not scroll.
 * Both are hidden while somebody types, so more of the page is seen above the keyboard.
 * Every page has its own `pageKey`, so a new page always starts from its top.
 */
export function Frame({ current, pageKey, bar, children }) {
  return (
    <view className="frame">
      <TopBar />
      <Notices />
      <scroll-view key={pageKey} className="page" scroll-y>
        {children}
        <view className="page-end" />
      </scroll-view>
      {!lynx.__globalProps.hasKeyboard && <>{bar}<Menu current={current} /></>}
    </view>
  );
}
