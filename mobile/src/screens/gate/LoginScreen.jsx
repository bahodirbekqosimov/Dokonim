// Login with a phone number and PIN, a request for a new PIN, and opening a shop with an invite code.
import { useEffect, useState } from '@lynx-js/react';
import tradeTypes from 'core/catalog/trade_types.json';
import { phoneText, readPhone } from 'core/texts/format.js';
import { LANGUAGES } from 'core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Field, PhoneField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Icon, Logo } from '../../ui/icons.jsx';
import { ErrorText } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

const isPin = (text) => /^\d{4}$/.test(text);

/** A hidden 4-digit field. */
function PinField(props) {
  const change = (text) => props.onChange(text.replace(/\D/g, '').slice(0, 4));
  return <Field {...props} type="pin" maxLength={4} onChange={change} />;
}

/** The main button of a form. */
function MainButton({ isBusy, onTap, children }) {
  const { t } = useShop();
  return (
    <Tap className="btn" isOff={isBusy} onTap={onTap}><text>{isBusy ? t('Kutib turing…') : children}</text></Tap>
  );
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
    <view>
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <PinField label={t('PIN kod')} value={values.pin} onChange={set.pin} />
      <ErrorText>{error}</ErrorText>
      <MainButton isBusy={isBusy} onTap={() => submit(login, check)}>{t('Kirish')}</MainButton>
      <view className="gate-links">
        <Tap className="lnk" onTap={() => onForgot(values.phone)}><text>{t('PIN esdan chiqdi')}</text></Tap>
      </view>
    </view>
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
      <view>
        <text className="note">{t("So'rov yuborildi. Administrator {phone} raqamiga qo'ng'iroq qilib, yangi PIN beradi.", { phone: phoneText(sentTo) })}</text>
        <Tap className="btn" onTap={onDone}><text>{t('Kirishga qaytish')}</text></Tap>
      </view>
    );
  }
  return (
    <view>
      <text className="p mut">{t("Do'kon egasi bo'lsangiz, telefon raqamingizni yozing: administrator qo'ng'iroq qilib, yangi PIN beradi.")}</text>
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <ErrorText>{error}</ErrorText>
      <MainButton isBusy={isBusy} onTap={() => submit(send, check)}>{t("Yangi PIN so'rash")}</MainButton>
      <text className="note">{t("Sotuvchi bo'lsangiz, do'kon egasiga ayting: u Sozlamalar, Sotuvchilar bo'limida yangi PIN beradi.")}</text>
      <view className="gate-links"><Tap className="lnk" onTap={onDone}><text>{t('Kirishga qaytish')}</text></Tap></view>
    </view>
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
    <view>
      <Field label={t('Taklif kodi')} value={values.invite} onChange={set.invite} />
      <Field label={t("Do'kon nomi")} value={values.shopName} onChange={set.shopName} />
      <Field label={t('Ismingiz')} value={values.ownerName} onChange={set.ownerName} />
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <PinField label={t("PIN kod (4 ta raqam, o'zingiz o'ylab toping)")} value={values.pin}
        onChange={set.pin} />
      <text className="p lbl">{t('Nima sotasiz? (bir nechtasini tanlash mumkin)')}</text>
      <view className="tplist">
        {tradeTypes.map((type) => (
          <Tap key={type.key} className="chip" onTap={() => toggleType(type.key)}
            isOn={values.tradeTypes.includes(type.key)}><text>{t(type.name)}</text></Tap>
        ))}
      </view>
      <ErrorText>{error}</ErrorText>
      <MainButton isBusy={isBusy} onTap={() => submit(signup, check)}>{t("Do'kon ochish")}</MainButton>
    </view>
  );
}

/** The button in the corner: a globe and the name of the language. It opens the list of languages. */
function LanguageButton() {
  const { app, state } = useShop();
  const { name } = LANGUAGES.find(({ code }) => code === state.language);
  return (
    <Tap className="langb" onTap={() => app.choose('language', null)}><Icon name="globe" /><text>{name}</text></Tap>
  );
}

/** Shows the login, the request for a new PIN, or the form of a new shop. */
export function LoginScreen() {
  const { nav, t } = useShop();
  const [form, setForm] = useState('login');
  const [phone, setPhone] = useState('');
  const openLogin = () => setForm('login');
  // The Back button of the phone returns to the login first. Only from the login it leaves the app.
  useEffect(() => {
    nav.setLoginForm(form === 'login' ? null : openLogin);
    return () => nav.setLoginForm(null);
  }, [form]);
  const titles = { login: t('Kirish'), forgot: t('PIN esdan chiqdi'), signup: t("Yangi do'kon ochish") };
  return (
    <scroll-view className="gate" scroll-y>
      <view className="gate-in" style={{ paddingTop: `${lynx.__globalProps.top + 12}px` }}>
        <LanguageButton />
        <view className="gate-logo"><Logo className="big-logo" /><text>Dökonim</text></view>
        <text className="h1">{titles[form]}</text>
        {form === 'login' && <LoginForm onForgot={(typed) => { setPhone(typed); setForm('forgot'); }} />}
        {form === 'forgot' && <ForgotForm phone={phone} onDone={openLogin} />}
        {form === 'signup' && <SignupForm />}
        {form !== 'forgot' && (
          <view className="gate-links">
            <Tap className="lnk" onTap={() => setForm(form === 'login' ? 'signup' : 'login')}>
              <text>{form === 'signup' ? t("Do'konim bor, kirish") : t("Taklif kodim bor, yangi do'kon ochish")}</text>
            </Tap>
          </view>
        )}
      </view>
    </scroll-view>
  );
}
