// Login with a phone number and PIN, a request for a new PIN, and opening a shop with an invite code.
import { useState } from 'react';
import tradeTypes from '../../core/catalog/trade_types.json';
import { phoneText, readPhone } from '../../core/texts/format.js';
import { LANGUAGES } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Field, PhoneField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Icon, Logo } from '../../ui/icons.jsx';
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

/** Form for people who already have a shop. `onForgot` gets the typed phone number. */
function LoginForm({ onForgot }) {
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
      <div className="center">
        <button type="button" className="lnk mt" onClick={() => onForgot(values.phone)}>{t('PIN esdan chiqdi')}</button>
      </div>
    </form>
  );
}

/** Asks the administrator for a new PIN. There is no SMS, so a person calls and gives it. */
function ForgotForm({ phone, onDone }) {
  const { app, t } = useShop();
  const [sentTo, setSentTo] = useState('');
  const { values, set, error, isBusy, submit } = useForm({ phone });
  const check = () => (readPhone(values.phone) ? '' : t('Telefon raqamini yozing.'));
  const send = async () => {
    await app.session.forgotPin(readPhone(values.phone));
    setSentTo(readPhone(values.phone));
  };
  if (sentTo) {
    return (
      <>
        <p className="note" role="status">{t("So'rov yuborildi. Administrator {phone} raqamiga qo'ng'iroq qilib, yangi PIN beradi.", { phone: phoneText(sentTo) })}</p>
        <button className="btn" onClick={onDone}>{t('Kirishga qaytish')}</button>
      </>
    );
  }
  return (
    <form onSubmit={onSubmit(() => submit(send, check))}>
      <p className="mut">{t("Do'kon egasi bo'lsangiz, telefon raqamingizni yozing: administrator qo'ng'iroq qilib, yangi PIN beradi.")}</p>
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} autoComplete="username" />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy}>{isBusy ? t('Kutib turing…') : t("Yangi PIN so'rash")}</button>
      <p className="note">{t("Sotuvchi bo'lsangiz, do'kon egasiga ayting: u Sozlamalar, Sotuvchilar bo'limida yangi PIN beradi.")}</p>
      <div className="center"><button type="button" className="lnk" onClick={onDone}>{t('Kirishga qaytish')}</button></div>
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

/** The button in the corner: a globe and the name of the language. It opens the list of languages. */
function LanguageButton() {
  const { app, state, t } = useShop();
  const { name } = LANGUAGES.find(({ code }) => code === state.language);
  return (
    <button className="langb" aria-label={`${t('Til')}: ${name}`} onClick={() => app.choose('language', null)}>
      <Icon name="globe" /><span>{name}</span>
    </button>
  );
}

/** Shows the login, the request for a new PIN, or the form of a new shop. */
export function LoginScreen() {
  const { t } = useShop();
  const [form, setForm] = useState('login');
  const [phone, setPhone] = useState('');
  const titles = { login: t('Kirish'), forgot: t('PIN esdan chiqdi'), signup: t("Yangi do'kon ochish") };
  return (
    <div className="gate">
      <LanguageButton />
      <div className="card">
        <div className="logo"><Logo /><span>Dökonim</span></div>
        <h1>{titles[form]}</h1>
        {form === 'login' && <LoginForm onForgot={(typed) => { setPhone(typed); setForm('forgot'); }} />}
        {form === 'forgot' && <ForgotForm phone={phone} onDone={() => setForm('login')} />}
        {form === 'signup' && <SignupForm />}
        {form !== 'forgot' && (
          <div className="center">
            <button className="lnk" onClick={() => setForm(form === 'login' ? 'signup' : 'login')}>
              {form === 'signup' ? t("Do'konim bor, kirish") : t("Taklif kodim bor, yangi do'kon ochish")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
