// Windows of the main administrator: adding a helper and giving a new password. Both show it once.
import { useState } from 'react';
import { Field } from '../ui/fields.jsx';
import { usePanel, useWork } from './panel.jsx';
import { Confirm, Dialog, Secret } from './parts.jsx';
import { helperText, t } from './texts.js';

/** The login and the password with ways to send them. */
function Ready({ title, login, password, onClose }) {
  return (
    <Dialog title={title} onClose={onClose} hasSecret>
      <Secret rows={[[t('Login'), login], [t('Parol'), password]]} text={helperText(login, password)}
        note={t("Parol faqat hozir ko'rinadi. Uni yordamchiga yuboring, kirgandan keyin o'zi almashtiradi.")} />
      <div className="a-buttons"><button className="btn ghost" onClick={onClose}>{t('Yopish')}</button></div>
    </Dialog>
  );
}

/** Adds a helper: they work with shops, but cannot change administrators. */
export function AddHelper({ onClose }) {
  const { api } = usePanel();
  const { isBusy, error, setError, run } = useWork();
  const [name, setName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState(null);
  const add = (event) => {
    event.preventDefault();
    if (name.trim().length < 2) return setError(t('Ismini yozing.'));
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(login)) return setError(t("Login kamida 3 ta lotin harfi yoki raqam bo'lsin, bo'sh joysiz."));
    return run(async () => {
      const answer = await api.post('/admin/admins', { name: name.trim(), login });
      setPassword(answer.password);
    });
  };
  if (password) return <Ready title={t("Yordamchi qo'shildi")} login={login.toLowerCase()} password={password} onClose={onClose} />;
  return (
    <Dialog title={t("Yordamchi qo'shish")} onClose={onClose}>
      <p className="mut">{t("Yordamchi do'kon ochadi, to'lov yozadi, PIN beradi va bloklaydi. Administratorlarni o'zgartira olmaydi.")}</p>
      <form onSubmit={add}>
        <Field label={t('Ismi')} value={name} onChange={setName} maxLength={60} autoFocus />
        <Field label={t('Login')} value={login} onChange={setLogin} maxLength={40} autoCapitalize="none" />
        {error && <p className="err" role="alert">{error}</p>}
        <div className="a-buttons">
          <button type="button" className="btn ghost" onClick={onClose}>{t('Bekor qilish')}</button>
          <button className="btn" disabled={isBusy}>{t("Qo'shish")}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** Asks first, then shows the new password of another administrator. */
export function NewPassword({ person, onClose }) {
  const { api } = usePanel();
  const [password, setPassword] = useState(null);
  const give = async () => setPassword((await api.post(`/admin/admins/${person.id}/password`)).password);
  if (password) return <Ready title={t('Yangi parol')} login={person.login} password={password} onClose={onClose} />;
  return (
    <Confirm title={`${person.name || person.login}: ${t('yangi parol berilsinmi?')}`} button={t('Yangi parol berish')} work={give}
      onClose={onClose} onDone={() => {}} note={t('Eski paroli ishlamay qoladi va u paneldan chiqadi.')} />
  );
}
