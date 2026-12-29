// A window that comes from the bottom of the screen, with "Back" and "×".
import { useEffect, useRef, useState } from 'react';
import { useShop } from './context.jsx';

// The message disappears slowly (see #toast in styles/09_look.css), its text goes away after that.
const FADE_TIME = 300;

/** Wraps the content of a window. */
export function Sheet({ title, children }) {
  const { nav, t, state } = useShop();
  const box = useRef(null);
  useEffect(() => {
    // The page under the window must not move.
    document.body.style.overflow = 'hidden';
    // Without a marked field the window itself gets the cursor: a screen reader reads its title, and Escape closes it.
    (box.current.querySelector('[data-focus]') ?? box.current).focus();
    return () => { document.body.style.overflow = ''; };
  }, []);
  const closeByEscape = (event) => {
    if (event.key === 'Escape') nav.back();
  };
  const closeOutside = (event) => {
    if (event.target === event.currentTarget) nav.back();
  };
  return (
    <div className="sheet on" onClick={closeOutside} onKeyDown={closeByEscape}>
      <div className="box" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <button className="bkb" onClick={() => nav.back()}>
          {state.language === 'ar' ? '→' : '←'} {t('Orqaga')}
        </button>
        <button className="x" onClick={() => nav.back()} aria-label={t('Yopish')}>×</button>
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  );
}

/** Asks before closing a window with typed but not saved text. */
export function UnsavedQuestion() {
  const { nav, t, isAsking } = useShop();
  if (!isAsking) return null;
  return (
    <div id="bkc">
      <div className="bx" role="alertdialog" aria-modal="true">
        <h2>{t('Yozganingiz saqlanmagan. Baribir yopaymi?')}</h2>
        <div className="twobtn">
          <button className="btn ghost" onClick={nav.stay} autoFocus>{t('Qolish')}</button>
          <button className="btn nasiya" onClick={nav.leave}>{t('Ha, yopish')}</button>
        </div>
      </div>
    </div>
  );
}

/** Error text under a form. */
export function ErrorText({ children }) {
  return children ? <div className="err" role="alert">{children}</div> : null;
}

/**
 * The short message at the bottom: "✓ Saqlandi". Its box is always there, otherwise screen readers do not
 * notice a new message. Old words are taken out of it, so nobody hears them after the next action.
 */
export function Toast() {
  const { message } = useShop();
  const [shown, setShown] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => setShown(message), message ? 0 : FADE_TIME);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div id="toast" className={message && shown ? 'on' : ''} role="status" aria-live="polite">
      {shown && (
        <>
          <span className="ok">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
              <path d="m5 12.500 4.500 4.500L19 7.500" />
            </svg>
          </span>
          <span>{shown.text}</span>
        </>
      )}
    </div>
  );
}
