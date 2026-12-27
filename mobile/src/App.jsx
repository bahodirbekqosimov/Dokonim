// Chooses what to show: language, login, lock, or the open page with its windows.
import { LanguageScreen } from './screens/gate/LanguageScreen.jsx';
import { LockScreen } from './screens/gate/LockScreen.jsx';
import { LoginScreen } from './screens/gate/LoginScreen.jsx';
import { SCREENS } from './screens/index.js';
import { useShop } from './ui/context.jsx';
import { Frame } from './ui/Frame.jsx';
import { Toast, UnsavedQuestion } from './ui/Sheet.jsx';

/** The last page of the pile and the window above it. */
function OpenCards() {
  const { cards } = useShop();
  const pageAt = cards.findLastIndex((card) => !SCREENS[card.name].isWindow);
  const { name, params } = cards[pageAt];
  const Page = SCREENS[name].screen;
  const top = cards.at(-1);
  const Window = cards.length - 1 > pageAt ? SCREENS[top.name].screen : null;
  return (
    <>
      <Frame current={cards[0].name}><Page key={`${name}:${params.id ?? ''}`} {...params} /></Frame>
      {Window && <Window key={`${top.name}:${cards.length}`} {...top.params} />}
      <UnsavedQuestion />
    </>
  );
}

/** Dark or light colours. "auto" follows the phone's own setting. */
function lookClass({ theme }) {
  const isDark = theme === 'auto' ? lynx.__globalProps.isDark : theme === 'dark';
  return isDark ? 'app dark' : 'app';
}

/** The whole app. */
export function App() {
  const { state } = useShop();
  let screen = <OpenCards />;
  if (!state.language) screen = <LanguageScreen />;
  else if (!state.session) screen = <LoginScreen />;
  else if (state.isLocked) screen = <LockScreen />;
  return <view className={lookClass(state.look)}>{screen}<Toast /></view>;
}
