// Opening a shop for an owner. The program makes the PIN and shows it once.
import { useState } from 'react';
import tradeTypes from '../core/catalog/trade_types.json';
import { phoneText, readPhone } from '../core/texts/format.js';
import { Field, PhoneField } from '../ui/fields.jsx';
import { usePanel, useWork } from './panel.jsx';
import { Head, Link, Secret } from './parts.jsx';
import { loginText, t } from './texts.js';
import { FIRST_TRIAL, TrialField } from './TrialField.jsx';

const EMPTY = { name: '', owner: '', phone: '', types: [], trial: FIRST_TRIAL };

/** The opened shop: how the owner logs in, and what to do next. */
function Opened({ shop, onNext }) {
  return (
    <div className="a-card narrow">
      <h2>{t("«{shop}» ochildi", { shop: shop.name })}</h2>
      <p>{t('{owner} hoziroq ilovaga kira oladi:', { owner: shop.owner_name })}</p>
      <Secret rows={[[t('Telefon'), phoneText(shop.owner_phone)], ['PIN', shop.pin]]} text={loginText(shop, shop.pin)} phone={shop.owner_phone}
        note={t("PIN faqat hozir ko'rinadi. Yo'qolsa, do'kon sahifasida yangisini berasiz.")} />
      <div className="a-buttons left">
        <Link to={`/admin/shops/${shop.id}`} className="btn ghost">{t("Do'kon sahifasi")}</Link>
        <button className="btn ghost" onClick={onNext}>{t('Yana ochish')}</button>
      </div>
    </div>
  );
}

/** The page. */
export function OpenShopPage() {
  const { api } = usePanel();
  const { isBusy, error, setError, run } = useWork();
  const [values, setValues] = useState(EMPTY);
  const [opened, setOpened] = useState(null);
  const change = (name) => (value) => {
    setValues((old) => ({ ...old, [name]: value }));
    setError('');
  };
  const toggleType = (key) => change('types')(values.types.includes(key)
    ? values.types.filter((other) => other !== key) : [...values.types, key]);

  const open = (event) => {
    event.preventDefault();
    const [name, owner, phone] = [values.name.trim(), values.owner.trim(), readPhone(values.phone)];
    if (name.length < 2) return setError(t("Do'kon nomini yozing."));
    if (owner.length < 2) return setError(t('Egasining ismini yozing.'));
    if (!phone) return setError(t('Egasining telefon raqamini yozing.'));
    return run(async () => {
      const answer = await api.post('/admin/shops', { name, owner_name: owner, phone, trade_types: values.types, trial_days: values.trial });
      setOpened({ id: answer.id, pin: answer.pin, name, owner_name: owner, owner_phone: phone });
      setValues(EMPTY);
    });
  };

  const head = <Head back={{ to: '/admin/shops', text: t("Do'konlar") }} title={t("Do'kon ochish")} />;
  if (opened) return <>{head}<Opened shop={opened} onNext={() => setOpened(null)} /></>;
  return (
    <>
      {head}
      <form className="a-card narrow" onSubmit={open}>
        <Field label={t("Do'kon nomi")} value={values.name} onChange={change('name')} maxLength={80} autoFocus />
        <Field label={t('Egasining ismi')} value={values.owner} onChange={change('owner')} maxLength={60} />
        <PhoneField label={t('Egasining telefoni (shu raqam bilan kiradi)')} value={values.phone} onChange={change('phone')} />
        <TrialField value={values.trial} onChange={change('trial')} />
        <details className="a-more">
          <summary>{t('Nima sotadi?')} <span className="mut">{values.types.length > 0 ? t('{count} ta tanlandi', { count: values.types.length }) : t("ixtiyoriy, egasi keyin o'zi ham tanlaydi")}</span></summary>
          <div className="a-types">
            {tradeTypes.map(({ key, name }) => (
              <button key={key} type="button" aria-pressed={values.types.includes(key)} onClick={() => toggleType(key)}>{t(name)}</button>
            ))}
          </div>
        </details>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn" disabled={isBusy}>{isBusy ? t('Kutib turing…') : t("Do'konni ochish")}</button>
        <p className="mut sm">{t("PIN'ni dastur o'zi yaratadi.")} <Link to="/admin/invites">{t("Egasi o'zi ochsa, taklif kodi bering")}</Link>.</p>
      </form>
    </>
  );
}
