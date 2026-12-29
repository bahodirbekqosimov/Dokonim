// Fields of the forms: text, sum, phone, choice and on/off switch.
import { useEffect, useRef, useState } from '@lynx-js/react';
import { today } from 'core/dates.js';
import { dayName, number, readNumber } from 'core/texts/format.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';
import { Tap } from './Tap.jsx';

const isSame = (one, two) => one.replace(/\s/g, ' ') === two.replace(/\s/g, ' ');

/**
 * The field itself. The phone keeps the typed text, so a text that the app changed
 * (for example 1200 -> 1 200) is written back into the field.
 * `type` chooses the keyboard: text, tel (numbers), pin (hidden numbers).
 * `isFocused` opens the keyboard if the field is still empty: at once, or when it becomes true later, for
 * example after the customer is chosen.
 */
export function Input({ value, onChange, className = 'fld', type = 'text', placeholder, maxLength = 200,
  isLong = false, isFocused = false, onDone }) {
  const field = useRef(null);
  const shown = useRef('');
  const [, checkAgain] = useState(0);
  useEffect(() => {
    if (isSame(shown.current, value)) return;
    shown.current = value;
    field.current?.invoke({ method: 'setValue', params: { value } }).exec();
  });
  useEffect(() => {
    if (!isFocused || value) return undefined;
    // The window comes up first, then the keyboard.
    const timer = setTimeout(() => field.current?.invoke({ method: 'focus' }).exec(), 250);
    return () => clearTimeout(timer);
  }, [isFocused]);
  const typed = (event) => {
    const text = event.detail.value;
    // Lynx also tells about a text that the app itself has written. Nobody typed it.
    if (text === shown.current) return;
    shown.current = text;
    onChange(text);
    checkAgain((count) => count + 1);
  };
  const about = { className, placeholder, maxlength: maxLength, bindinput: typed };
  if (isLong) return <textarea ref={field} {...about} />;
  if (type === 'pin') return <pin-input ref={field} {...about} />;
  return <input ref={field} type={type} {...about} bindconfirm={() => onDone?.()} />;
}

/** A day: "28-dekabr". A tap opens the calendar of the phone. */
export function DateField({ value, onChange, min = '' }) {
  const { t } = useShop();
  const choose = () => NativeModules.Phone.pickDay(value || today(), min, onChange);
  return (
    <Tap className="fld select mt" onTap={choose}>
      <text className={value ? 'fill' : 'fill mut'}>{value ? dayName(value, t) : t('Sana tanlash')}</text>
      <text className="mut">▾</text>
    </Tap>
  );
}

/** A label with a field under it. */
export function Field({ label, big = false, ...more }) {
  if (more.type === 'date') {
    return <view><text className="label">{label}</text><DateField {...more} /></view>;
  }
  return (
    <view>
      {label && <text className="label">{label}</text>}
      <Input className={big ? 'fld big' : 'fld'} {...more} />
    </view>
  );
}

/** A sum in whole so'm. Spaces are added while typing: 1 200 000. The value is a number or ''. */
export function MoneyField({ value, onChange, ...more }) {
  const change = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, 12);
    onChange(digits ? Number(digits) : '');
  };
  return (
    <Field type="tel" value={value === '' ? '' : number(value).replace(/\s/g, ' ')} onChange={change} {...more} />
  );
}

/** A quantity such as 2,5. The value stays a text while typing; read it with readNumber(). */
export function QuantityField({ value, onChange, ...more }) {
  const change = (text) => onChange(text.replace(/[^\d.,]/g, '').slice(0, 12));
  return <Field type="tel" value={value} onChange={change} {...more} />;
}

/** A quantity with − and + buttons. */
export function StepField({ label, value, onChange, step = 1 }) {
  const change = (by) => {
    const next = Math.max(0, Math.round((readNumber(value) + by) * 1000) / 1000);
    onChange(String(next).replace('.', ','));
  };
  return (
    <view>
      {label && <text className="label">{label}</text>}
      <view className="qrow">
        <Tap className="qb" onTap={() => change(-step)}><text>−</text></Tap>
        <Input className="fld big fill" type="tel" value={value}
          onChange={(text) => onChange(text.replace(/[^\d.,]/g, ''))} />
        <Tap className="qb" onTap={() => change(step)}><text>+</text></Tap>
      </view>
    </view>
  );
}

/** A phone number. */
export function PhoneField(props) {
  return <Field type="tel" placeholder="+998 90 123 45 67" maxLength={20} {...props} />;
}

/** A longer text. */
export function TextField({ label, ...more }) {
  return (
    <view>
      {label && <text className="label">{label}</text>}
      <Input className="fld long" isLong maxLength={2000} {...more} />
    </view>
  );
}

/** Round buttons in a row, one of them is chosen. Options are {value, label}. */
export function Choice({ label, options, value, onChange }) {
  return (
    <view>
      {label && <text className="lbl">{label}</text>}
      <view className="seg">
        {options.map((option) => (
          <Tap key={String(option.value)} className="seg-one" isOn={option.value === value}
            onTap={() => onChange(option.value)}><text>{option.label}</text></Tap>
        ))}
      </view>
    </view>
  );
}

/** A list to choose one value from. It opens under the field. */
export function Select({ label, options, value, onChange }) {
  const [isOpen, setOpen] = useState(false);
  const chosen = options.find((option) => String(option.value) === String(value));
  const choose = (option) => {
    setOpen(false);
    onChange(String(option.value));
  };
  return (
    <view>
      {label && <text className="label">{label}</text>}
      <Tap className="fld select" onTap={() => setOpen(!isOpen)}>
        <text className="fill" text-maxline="1">{chosen?.label ?? ''}</text>
        <text className="mut">{isOpen ? '▴' : '▾'}</text>
      </Tap>
      {isOpen && (
        <view className="options">
          {options.map((option) => (
            <Tap key={String(option.value)} className="option" isOn={option === chosen}
              onTap={() => choose(option)}><text>{option.label}</text></Tap>
          ))}
        </view>
      )}
    </view>
  );
}

/** An on/off switch with a text. */
export function Toggle({ label, value, onChange }) {
  return (
    <Tap className="tg" onTap={() => onChange(!value)}>
      <view className={value ? 'tg-box on' : 'tg-box'}>{value && <Icon name="check" className="tg-icon" />}</view>
      <text className="fill">{label}</text>
    </Tap>
  );
}

/** Search field with a magnifier. `onDone` runs when the main key of the keyboard is pressed. */
export function SearchField({ value, onChange, label, onDone }) {
  return (
    <view className="search">
      <Icon name="search" className="search-icon" />
      <Input className="search-field" value={value} onChange={onChange} placeholder={label}
        onDone={onDone} />
    </view>
  );
}
