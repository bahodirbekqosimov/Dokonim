// Number pad for a 4-digit PIN.
import { useState } from '@lynx-js/react';
import { Tap } from './Tap.jsx';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

/** Collects 4 digits and gives them to `onDone(pin)`, which returns an error text or ''. */
export function PinPad({ title, onDone, isLight = false }) {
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

  return (
    <view className={isLight ? 'padw light' : 'padw'}>
      <text className="pt">{title}</text>
      <view className="dots">
        {[0, 1, 2, 3].map((place) => <view key={place} className={place < pin.length ? 'dot on' : 'dot'} />)}
      </view>
      <text className="err">{error}</text>
      <view className="pad">
        {KEYS.map((key) => (key === '' ? <view key="empty" className="key none" /> : (
          <Tap key={key} className="key" onTap={() => press(key)}><text>{key}</text></Tap>
        )))}
      </view>
    </view>
  );
}
