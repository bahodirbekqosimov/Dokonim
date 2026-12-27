// Login with a phone number and PIN, and opening a new shop with an invite code.
import { useState } from 'react';
import tradeTypes from '../../core/catalog/trade_types.json';
import { readPhone } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Field, PhoneField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Logo } from '../../ui/icons.jsx';
import { ErrorText } from '../../ui/Sheet.jsx';

const isPin = (text) => /^\d{4}$/.test(text);

/** A hidden 4-digit field. */
function PinField(props) {
  const change = (text) => props.onChange(text.replace(/\D/g, '').slice(0, 4));
  return <Field {...props} type="password" inputMode="numeric" onChange={change} />;
}

/** Runs the work when Enter is pressed or the button is clicked. */
function onSubmit(work) {
  return (event) => {
    event.preventDefault();
    work();
  };
}

/** Form for people who already have a shop. */
function LoginForm() {
  const { app, t } = useShop();
  const { values, set, error, isBusy, submit } = useForm({ phone: '', pin: '' });
  const check = () => {
    if (!readPhone(values.phone)) return t('Telefon raqamini yozing.');
    return isPin(values.pin) ? '' : t("PIN 4 ta raqam bo'lsin.");
  };
  const login = async () => {
    await app.session.login(readPhone(values.phone), values.pin);
    app.syncNow();
  };
  return (
    <form onSubmit={onSubmit(() => submit(login, check))}>
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} autoComplete="username" />
      <PinField label={t('PIN kod')} value={values.pin} onChange={set.pin} />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy}>{isBusy ? t('Kutib turing…') : t('Kirish')}</button>
    </form>
  );
}

/** Form for a new shop. */
function SignupForm() {
  const { app, t } = useShop();
  const { values, set, change, error, isBusy, submit } = useForm({
    invite: '', shopName: '', ownerName: '', phone: '', pin: '', tradeTypes: [],
  });
  const toggleType = (key) => change({ tradeTypes: values.tradeTypes.includes(key)
    ? values.tradeTypes.filter((other) => other !== key) : [...values.tradeTypes, key] });
  const check = () => {
    if (!values.invite.trim()) return t('Taklif kodini yozing.');
    if (values.shopName.trim().length < 2) return t("Do'kon nomini yozing.");
    if (values.ownerName.trim().length < 2) return t('Ismingizni yozing.');
    if (!readPhone(values.phone)) return t('Telefon raqamini yozing.');
    return isPin(values.pin) ? '' : t("PIN 4 ta raqam bo'lsin.");
  };
  const signup = async () => {
    await app.session.signup({
      invite: values.invite.trim(), shop_name: values.shopName.trim(),
      owner_name: values.ownerName.trim(), phone: readPhone(values.phone), pin: values.pin,
      trade_types: values.tradeTypes,
    });
    app.syncNow();
  };
  return (
    <form onSubmit={onSubmit(() => submit(signup, check))}>
      <Field label={t('Taklif kodi')} value={values.invite} onChange={set.invite} />
      <Field label={t("Do'kon nomi")} value={values.shopName} onChange={set.shopName} />
      <Field label={t('Ismingiz')} value={values.ownerName} onChange={set.ownerName} />
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <PinField label={t("PIN kod (4 ta raqam, o'zingiz o'ylab toping)")} value={values.pin}
        onChange={set.pin} />
      <p className="lbl">{t('Nima sotasiz? (bir nechtasini tanlash mumkin)')}</p>
      <div className="tplist">
        {tradeTypes.map((type) => (
          <button key={type.key} type="button" className="chip" onClick={() => toggleType(type.key)}
            aria-pressed={values.tradeTypes.includes(type.key)}>{t(type.name)}</button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy}>
        {isBusy ? t('Kutib turing…') : t("Do'kon ochish")}
      </button>
    </form>
  );
}

/** Shows one of the two forms. */
export function LoginScreen() {
  const { app, t } = useShop();
  const [isNew, setNew] = useState(false);
  return (
    <div className="gate">
      <div className="card">
        <div className="logo"><Logo /><span>Dökonim</span></div>
        <h1>{isNew ? t("Yangi do'kon ochish") : t('Kirish')}</h1>
        {isNew ? <SignupForm /> : <LoginForm />}
        <div className="center">
          <button className="lnk mt" onClick={() => setNew(!isNew)}>
            {isNew ? t("Do'konim bor, kirish") : t("Taklif kodim bor, yangi do'kon ochish")}
          </button>
          <br />
          <button className="lnk" onClick={() => app.choose('language', null)}>{t('Til')}</button>
        </div>
      </div>
    </div>
  );
}
