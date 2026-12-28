// Login of an administrator.
import { useState } from 'react';
import { Field } from '../ui/fields.jsx';
import { Logo } from '../ui/icons.jsx';
import { useWork } from './panel.jsx';
import { t } from './texts.js';

/** Asks for the login and the password. */
export function LoginPage({ api, onEnter }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const { isBusy, error, setError, run } = useWork();
  const enter = (event) => {
    event.preventDefault();
    if (login.trim().length < 3) return setError(t('Loginni yozing.'));
    // The server refuses shorter ones too, because no password is that short.
    if (password.length < 10) return setError(t("Parol kamida 10 ta belgidan iborat."));
    return run(async () => {
      const answer = await api.post('/admin/login', { login: login.trim(), password });
      onEnter(answer.access_token);
    });
  };
  return (
    <div className="a-gate">
      <form className="a-card" onSubmit={enter}>
        <div className="a-brand"><Logo /><div><b>Dökonim</b><span>{t('Boshqaruv')}</span></div></div>
        <Field label={t('Login')} value={login} onChange={setLogin} autoComplete="username" autoCapitalize="none" autoFocus />
        <Field label={t('Parol')} type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn" disabled={isBusy}>{isBusy ? t('Kutib turing…') : t('Kirish')}</button>
        <details className="a-forgot">
          <summary>{t('Parol esdan chiqdi')}</summary>
          <p>{t("Yordamchiga yangi parolni bosh administrator beradi: «Administratorlar» bo'limida «Yangi parol».")}</p>
          <p>{t('Bosh administrator parolini serverda shu buyruq bilan almashtiradi:')} <code>python -m app.cli admin LOGIN</code></p>
        </details>
        <p className="mut sm">{t("Do'kon egasimisiz? Sizga")} <a href="/">{t('ilova kerak')}</a>.</p>
      </form>
    </div>
  );
}
