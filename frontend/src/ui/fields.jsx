// Fields of the forms: text, sum, phone, choice and on/off switch.
import { useId } from 'react';
import { number, readNumber } from '../core/texts/format.js';

/** A label with a field under it. */
export function Field({ label, value, onChange, type = 'text', big = false, ...more }) {
  const id = useId();
  return (
    <div>
      {label && <label htmlFor={id}>{label}</label>}
      <input id={id} className={big ? 'fld big' : 'fld'} type={type} autoComplete="off" value={value}
        onChange={(event) => onChange(event.target.value)} {...more} />
    </div>
  );
}

/** A sum in whole so'm. Spaces are added while typing: 1 200 000. The value is a number or ''. */
export function MoneyField({ value, onChange, ...more }) {
  const change = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, 12);
    onChange(digits ? Number(digits) : '');
  };
  return (
    <Field inputMode="numeric" value={value === '' ? '' : number(value)} onChange={change} {...more} />
  );
}

/** A quantity such as 2,5. The value stays a text while typing; read it with readNumber(). */
export function QuantityField({ value, onChange, ...more }) {
  const change = (text) => onChange(text.replace(/[^\d.,]/g, '').slice(0, 12));
  return <Field inputMode="decimal" value={value} onChange={change} {...more} />;
}

/** A quantity with − and + buttons. */
export function StepField({ label, value, onChange, step = 1 }) {
  const change = (by) => {
    const next = Math.max(0, Math.round((readNumber(value) + by) * 1000) / 1000);
    onChange(String(next).replace('.', ','));
  };
  const id = useId();
  return (
    <div>
      {label && <label htmlFor={id}>{label}</label>}
      <div className="qrow">
        <button type="button" className="qb" onClick={() => change(-step)} aria-label="−">−</button>
        <input id={id} className="fld big" inputMode="decimal" autoComplete="off" value={value}
          onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ''))} />
        <button type="button" className="qb" onClick={() => change(step)} aria-label="+">+</button>
      </div>
    </div>
  );
}

/** A phone number. */
export function PhoneField(props) {
  return <Field type="tel" inputMode="tel" placeholder="+998 90 123 45 67" {...props} />;
}

/** A longer text. */
export function TextField({ label, value, onChange, ...more }) {
  const id = useId();
  return (
    <div>
      {label && <label htmlFor={id}>{label}</label>}
      <textarea id={id} className="fld" value={value}
        onChange={(event) => onChange(event.target.value)} {...more} />
    </div>
  );
}

/** Round buttons in a row, one of them is chosen. Options are {value, label}. */
export function Choice({ label, options, value, onChange }) {
  return (
    <div>
      {label && <p className="lbl">{label}</p>}
      <div className="seg" role="group" aria-label={label}>
        {options.map((option) => (
          <button key={String(option.value)} type="button" aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}>{option.label}</button>
        ))}
      </div>
    </div>
  );
}

/** A list to choose one value from. */
export function Select({ label, options, value, onChange }) {
  const id = useId();
  return (
    <div>
      {label && <label htmlFor={id}>{label}</label>}
      <select id={id} className="fld" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

/** An on/off switch with a text. */
export function Toggle({ label, value, onChange }) {
  return (
    <label className="tg">
      <input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** Search field with a magnifier. */
export function SearchField({ value, onChange, label }) {
  return (
    <input className="search with-icon" type="search" autoComplete="off" placeholder={label}
      aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  );
}
