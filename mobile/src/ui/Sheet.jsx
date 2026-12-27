// A window that comes from the bottom of the screen, with "Back" and "×".
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';
import { Tap, Words } from './Tap.jsx';

/** Wraps the content of a window. A tap outside closes it. */
export function Sheet({ title, children }) {
  const { nav, t, state } = useShop();
  return (
    <view className="sheet" bindtap={() => nav.back()}>
      <view className="box" catchtap={() => {}}>
        <view className="grip" />
        <view className="sheet-top">
          <Tap className="round wide" onTap={() => nav.back()}>
            <text>{state.language === 'ar' ? '→' : '←'} {t('Orqaga')}</text>
          </Tap>
          <Tap className="round" onTap={() => nav.back()}><text className="cross">×</text></Tap>
        </view>
        <scroll-view className="sheet-in" scroll-y>
          {title && <text className="h2">{title}</text>}
          {children}
          <view className="sheet-end" />
        </scroll-view>
      </view>
    </view>
  );
}

/** Asks before closing a window with typed but not saved text. */
export function UnsavedQuestion() {
  const { nav, t, isAsking } = useShop();
  if (!isAsking) return null;
  return (
    <view className="question" catchtap={() => {}}>
      <view className="question-box">
        <text className="h2">{t('Yozganingiz saqlanmagan. Baribir yopaymi?')}</text>
        <view className="twobtn">
          <Tap className="btn ghost" onTap={nav.stay}><text>{t('Qolish')}</text></Tap>
          <Tap className="btn nasiya" onTap={() => nav.leave()}><text>{t('Ha, yopish')}</text></Tap>
        </view>
      </view>
    </view>
  );
}

/** Error text under a form. */
export function ErrorText({ children }) {
  return children ? <Words className="err">{children}</Words> : null;
}

/** The short message at the bottom: "✓ Saqlandi". Taps go through it to the buttons below. */
export function Toast() {
  const { message } = useShop();
  if (!message) return null;
  return (
    <view className="toast-line" user-interaction-enabled={false}>
      <view className="toast" user-interaction-enabled={false}>
        <view className="toast-ok"><Icon name="check" /></view>
        <text>{message.text}</text>
      </view>
    </view>
  );
}
