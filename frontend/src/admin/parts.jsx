// Small parts of the pages: title, links, marks, windows and the "loading" text.
import { useEffect, useRef } from 'react';
import { smsLink, telegramShare } from '../core/texts/links.js';
import { copyText } from '../platform/share.js';
import { Icon } from '../ui/icons.jsx';
import { usePanel, useWork } from './panel.jsx';
import { STATES, stateOf } from './states.js';
import { errorText, t } from './texts.js';

/** A link to another page of the panel. Opening it in a new tab works as usual. */
export function Link({ to, children, ...more }) {
  const { go } = usePanel();
  const open = (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    go(to);
  };
  return <a href={to} onClick={open} {...more}>{children}</a>;
}

/** Title of a page. The main button of the page stands on the right. */
export function Head({ title, note, back, children }) {
  return (
    <header className="a-head">
      <div>
        {back && <Link to={back.to} className="a-back">← {back.text}</Link>}
        <h1>{title}</h1>
        {note && <p className="mut">{note}</p>}
      </div>
      {children && <div className="a-tools">{children}</div>}
    </header>
  );
}

/** A coloured mark with the state of the shop. */
export function StateTag({ shop }) {
  const { label, tone } = STATES[stateOf(shop)];
  return <span className={`a-tag ${tone}`}>{t(label)}</span>;
}

/** What a page shows until its data comes, or when it did not come. */
export function Wait({ load }) {
  if (!load.error) return <p className="a-wait" role="status">{t('Yuklanmoqda…')}</p>;
  return (
    <div className="a-wait" role="alert">
      <p>{errorText(load.error)}</p>
      <button className="btn ghost" onClick={load.reload}>{t('Qayta urinish')}</button>
    </div>
  );
}

/** A window over the page. Escape closes it, a click outside too, but not if it shows a PIN. */
export function Dialog({ title, onClose, hasSecret = false, children }) {
  const box = useRef(null);
  useEffect(() => { box.current.showModal(); }, []);
  const closeOutside = (event) => { if (event.target === box.current && !hasSecret) onClose(); };
  return (
    <dialog ref={box} className="a-dialog" aria-label={title} onClose={onClose} onMouseDown={closeOutside}>
      <div className="in">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/**
 * Asks before a change that is not easy to undo. `work` does it, `button` names it.
 * `onDone` runs after the work; usually the window just closes.
 */
export function Confirm({ title, note, button, isDanger = false, work, onClose, onDone = onClose }) {
  const { isBusy, error, run } = useWork();
  const confirm = () => run(async () => {
    await work();
    onDone();
  });
  return (
    <Dialog title={title} onClose={onClose}>
      {note && <p className="mut">{note}</p>}
      {error && <p className="err" role="alert">{error}</p>}
      <div className="a-buttons">
        <button type="button" className="btn ghost" onClick={onClose}>{t("Yo'q")}</button>
        <button type="button" className={isDanger ? 'btn nasiya' : 'btn'} disabled={isBusy} onClick={confirm}>{button}</button>
      </div>
    </Dialog>
  );
}

/** Ways to send a ready text to somebody. Without a phone number there is no SMS. */
export function SendText({ phone, text }) {
  const { show } = usePanel();
  const copy = async () => show(await copyText(text) ? t('Nusxalandi') : t("Nusxalab bo'lmadi"));
  return (
    <div className="a-buttons left">
      <a className="btn" href={telegramShare(text)} target="_blank" rel="noopener noreferrer"><Icon name="telegram" />Telegram</a>
      {phone && <a className="btn ghost" href={smsLink(phone, text)}><Icon name="sms" />SMS</a>}
      <button className="btn ghost" onClick={copy}><Icon name="copy" />{t('Nusxa olish')}</button>
    </div>
  );
}

/** A PIN or a password that the program made. It is shown only now. */
export function Secret({ rows, text, phone, note }) {
  return (
    <>
      <dl className="a-secret">
        {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="a-warn">{note}</p>
      <SendText phone={phone} text={text} />
    </>
  );
}
