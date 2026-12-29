// Chooses what to show: language, login, lock, or the open page with its windows.
import { Suspense } from 'react';
import { sectionOf } from './core/sections.js';
import { LanguageScreen } from './screens/gate/LanguageScreen.jsx';
import { LockScreen } from './screens/gate/LockScreen.jsx';
import { LoginScreen } from './screens/gate/LoginScreen.jsx';
import { SCREENS } from './screens/index.js';
import { useShop } from './ui/context.jsx';
import { Frame } from './ui/Frame.jsx';
import { useLook } from './ui/look.js';
import { Toast, UnsavedQuestion } from './ui/Sheet.jsx';

/** The last page of the pile and the windows above it. */
function OpenCards() {
  const { cards } = useShop();
  const pageAt = cards.findLastIndex((card) => !SCREENS[card.name].isWindow);
  const { name, params } = cards[pageAt];
  const Page = SCREENS[name].screen;
  const top = cards.at(-1);
  const Window = cards.length - 1 > pageAt ? SCREENS[top.name].screen : null;
  return (
    <Suspense fallback={null}>
      <Frame current={sectionOf(name)}><Page key={`${name}:${params.id ?? ''}`} {...params} /></Frame>
      {Window && <Window key={cards.length} {...top.params} />}
      <UnsavedQuestion />
    </Suspense>
  );
}

/** The whole website. */
export function App() {
  const { state } = useShop();
  useLook(state.look);
  if (!state.language) return <LanguageScreen />;
  if (!state.session) return <LoginScreen />;
  if (state.isLocked) return <><LockScreen /><Toast /></>;
  return <><OpenCards /><Toast /></>;
}
