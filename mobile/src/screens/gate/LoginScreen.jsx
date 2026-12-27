// Login with a phone number and PIN, and opening a new shop with an invite code.
import { useState } from '@lynx-js/react';
import tradeTypes from 'core/catalog/trade_types.json';
import { readPhone } from 'core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Field, PhoneField } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { Logo } from '../../ui/icons.jsx';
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
    <view>
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <PinField label={t('PIN kod')} value={values.pin} onChange={set.pin} />
      <ErrorText>{error}</ErrorText>
      <MainButton isBusy={isBusy} onTap={() => submit(login, check)}>{t('Kirish')}</MainButton>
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

/** Shows one of the two forms. */
export function LoginScreen() {
  const { app, t } = useShop();
  const [isNew, setNew] = useState(false);
  return (
    <scroll-view className="gate" scroll-y>
      <view className="gate-in">
        <view className="gate-logo"><Logo className="big-logo" /><text>Dökonim</text></view>
        <text className="h1">{isNew ? t("Yangi do'kon ochish") : t('Kirish')}</text>
        {isNew ? <SignupForm /> : <LoginForm />}
        <view className="gate-links">
          <Tap className="lnk mt" onTap={() => setNew(!isNew)}>
            <text>{isNew ? t("Do'konim bor, kirish") : t("Taklif kodim bor, yangi do'kon ochish")}</text>
          </Tap>
          <Tap className="lnk" onTap={() => app.choose('language', null)}><text>{t('Til')}</text></Tap>
        </view>
      </view>
    </scroll-view>
  );
}
