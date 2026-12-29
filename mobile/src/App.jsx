// Chooses what to show: language, login, lock, or the open page with its windows.
import { useEffect } from '@lynx-js/react';
import { sectionOf } from 'core/sections.js';
import { LanguageScreen } from './screens/gate/LanguageScreen.jsx';
import { LockScreen } from './screens/gate/LockScreen.jsx';
import { LoginScreen } from './screens/gate/LoginScreen.jsx';
import { BARS, SCREENS } from './screens/index.js';
import { useShop } from './ui/context.jsx';
import { Frame } from './ui/Frame.jsx';
import { Toast, UnsavedQuestion } from './ui/Sheet.jsx';

/** The last page of the pile and the window above it. */
function OpenCards() {
  const { cards } = useShop();
  const pageAt = cards.findLastIndex((card) => !SCREENS[card.name].isWindow);
  const { name, params } = cards[pageAt];
  const Page = SCREENS[name].screen;
  const Bar = BARS[name];
  const pageKey = `${name}:${params.id ?? ''}`;
  const top = cards.at(-1);
  const Window = cards.length - 1 > pageAt ? SCREENS[top.name].screen : null;
  return (
    <>
      <Frame current={sectionOf(name)} pageKey={pageKey} bar={Bar ? <Bar /> : null}>
        <Page key={pageKey} {...params} />
      </Frame>
      {Window && <Window key={`${top.name}:${cards.length}`} {...top.params} />}
      <UnsavedQuestion />
    </>
  );
}

/**
 * The whole app. Its colours are dark or light; "auto" follows the phone's own setting.
 * Arabic is read from right to left, so its pages are turned round.
 */
export function App() {
  const { state } = useShop();
  const { theme, isBig } = state.look;
  const isDark = theme === 'auto' ? lynx.__globalProps.isDark : theme === 'dark';
  // Language and login are white pages; everything else has a green top.
  const isWhite = (!state.language || !state.session) && !isDark;
  useEffect(() => { NativeModules.Phone.useDarkSigns(isWhite); }, [isWhite]);
  useEffect(() => { NativeModules.Phone.useBigText(isBig); }, [isBig]);
  let screen = <OpenCards />;
  if (!state.language) screen = <LanguageScreen />;
  else if (!state.session) screen = <LoginScreen />;
  else if (state.isLocked) screen = <LockScreen />;
  const isArabic = state.language === 'ar';
  // The key draws everything anew when the direction of the text changes.
  return (
    <page className={isArabic ? 'rtl' : ''}>
      <view key={isArabic ? 'rtl' : 'ltr'} className={isDark ? 'app dark' : 'app'}>{screen}<Toast /></view>
    </page>
  );
}
