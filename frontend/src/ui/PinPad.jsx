// Number pad for a 4-digit PIN.
import { useEffect, useRef, useState } from 'react';
import { useShop } from './context.jsx';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

/**
 * Collects 4 digits and gives them to `onDone(pin)`, which returns an error text or ''.
 * Digits can also be typed on a keyboard.
 */
export function PinPad({ title, onDone, isLight = false }) {
  const { t } = useShop();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  /** Adds or removes one digit. The fourth digit starts the check. */
  async function press(key) {
    if (pin.length === 4) return;
    const next = key === '⌫' ? pin.slice(0, -1) : pin + key;
    setPin(next);
    setError('');
    if (next.length < 4) return;
    const problem = await onDone(next);
    setError(problem ?? '');
    setPin('');
  }

  const latestPress = useRef(press);
  latestPress.current = press;
  useEffect(() => {
    const onKey = (event) => {
      if (/^\d$/.test(event.key)) latestPress.current(event.key);
      if (event.key === 'Backspace') latestPress.current('⌫');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={isLight ? 'padw light' : 'padw'}>
      <p className="pt">{title}</p>
      <div className={error ? 'dots shake' : 'dots'} aria-hidden="true">
        {[0, 1, 2, 3].map((place) => <i key={place} className={place < pin.length ? 'on' : ''} />)}
      </div>
      <div className="err" role="alert">{error}</div>
      <div className="pad">
        {KEYS.map((key) => (key === '' ? <span key="empty" /> : (
          <button key={key} type="button" onClick={() => press(key)}
            aria-label={key === '⌫' ? t("O'chirish") : key}>{key}</button>
        )))}
      </div>
    </div>
  );
}
