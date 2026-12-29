// Administrators: one's own password, helpers, and who did what.
import { useState } from 'react';
import { momentLabel } from '../core/texts/format.js';
import { Field } from '../ui/fields.jsx';
import { Icon } from '../ui/icons.jsx';
import { AddHelper, NewPassword } from './HelperWindows.jsx';
import { useLoad, usePanel, useWork } from './panel.jsx';
import { Confirm, Dialog, Head, Link, Wait } from './parts.jsx';
import { actionText, MIN_PASSWORD, t } from './texts.js';

const FIRST_LINES = 20;

/** Changing one's own password. The new token replaces the old one, which stops working. */
function OwnPassword({ onClose }) {
  const { api, enter, show } = usePanel();
  const { isBusy, error, setError, run } = useWork();
  const [old, setOld] = useState('');
  const [fresh, setFresh] = useState('');
  const [again, setAgain] = useState('');
  const save = (event) => {
    event.preventDefault();
    if (old.length < MIN_PASSWORD) return setError(t('Eski parolni yozing.'));
    if (fresh.length < MIN_PASSWORD) {
      return setError(t("Yangi parol kamida {count} ta belgidan iborat bo'lsin.", { count: MIN_PASSWORD }));
    }
    if (fresh !== again) return setError(t('Yangi parol ikki joyda har xil yozilgan.'));
    return run(async () => {
      const answer = await api.post('/admin/me/password', { old_password: old, new_password: fresh });
      onClose();
      show(t('Parol almashtirildi'));
      enter(answer.access_token);
    });
  };
  return (
    <Dialog title={t('Parolni almashtirish')} onClose={onClose}>
      <form onSubmit={save}>
        <Field label={t('Eski parol')} type="password" value={old} onChange={setOld} autoComplete="current-password" />
        <Field label={t('Yangi parol')} type="password" value={fresh} onChange={setFresh} autoComplete="new-password" />
        <Field label={t('Yangi parol yana bir marta')} type="password" value={again} onChange={setAgain} autoComplete="new-password" />
        {error && <p className="err" role="alert">{error}</p>}
        <div className="a-buttons">
          <button type="button" className="btn ghost" onClick={onClose}>{t('Bekor qilish')}</button>
          <button className="btn" disabled={isBusy}>{t('Almashtirish')}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** The list of administrators. Only a main one sees it. */
function People({ onChanged }) {
  const { api, admin, show } = usePanel();
  const load = useLoad('/admin/admins');
  const [chosen, setChosen] = useState(null); // {kind: 'access' | 'password', person}
  if (!load.data) return <Wait load={load} />;
  const changed = () => {
    load.reload();
    onChanged();
  };
  const switchAccess = async () => {
    const { person } = chosen;
    await api.post(`/admin/admins/${person.id}/access`, { is_active: !person.is_active });
    show(person.is_active ? t('Kirishi yopildi') : t('Kirishi ochildi'));
    changed();
  };
  return (
    <>
      <div className="a-list">
        {load.data.map((person) => (
          <div key={person.id} className={person.is_active ? 'a-row person' : 'a-row person off'}>
            <span>
              <b>{person.name || person.login}</b>
              <small>{[person.login, person.is_main ? t('bosh administrator') : t('yordamchi'),
                person.last_login_at ? `${t('oxirgi kirish')}: ${momentLabel(person.last_login_at, t)}` : t('hali kirmagan')].join(' · ')}</small>
            </span>
            {person.id === admin.id ? <small className="why">{t('Bu siz')}</small> : (
              <span className="a-buttons">
                <button className="a-small" onClick={() => setChosen({ kind: 'password', person })}>{t('Yangi parol')}</button>
                <button className="a-small" onClick={() => setChosen({ kind: 'access', person })}>{person.is_active ? t('Kirishini yopish') : t('Kirishini ochish')}</button>
              </span>
            )}
          </div>
        ))}
      </div>
      {chosen?.kind === 'access' && (
        <Confirm title={`${chosen.person.name || chosen.person.login}: ${chosen.person.is_active ? t('kirishi yopilsinmi?') : t('kirishi ochilsinmi?')}`}
          note={chosen.person.is_active ? t("Panelga darhol kira olmay qoladi. Qilgan ishlari tarixda qoladi.") : t('Eski paroli bilan yana kira oladi.')}
          button={chosen.person.is_active ? t('Yopish') : t('Ochish')} isDanger={chosen.person.is_active} work={switchAccess} onClose={() => setChosen(null)} />
      )}
      {chosen?.kind === 'password' && <NewPassword person={chosen.person} onClose={() => { setChosen(null); onChanged(); }} />}
    </>
  );
}

/** Who did what, newest first. */
function Log({ load }) {
  const [isLong, setLong] = useState(false);
  if (!load.data) return <Wait load={load} />;
  if (load.data.length === 0) return <p className="a-empty">{t("Hali hech narsa qilinmagan.")}</p>;
  const shown = isLong ? load.data : load.data.slice(0, FIRST_LINES);
  return (
    <>
      <div className="a-list">
        {shown.map((line) => (
          <div key={line.id} className="a-row log">
            <span>
              {line.shop_id && <><Link to={`/admin/shops/${line.shop_id}`}>{line.shop_name}</Link>: </>}{actionText(line)}
              <small>{line.admin_name} · {momentLabel(line.made_at, t)}</small>
            </span>
          </div>
        ))}
      </div>
      {!isLong && load.data.length > FIRST_LINES && <button className="btn ghost" onClick={() => setLong(true)}>{t("Hammasini ko'rsatish")} ({load.data.length})</button>}
    </>
  );
}

/** Helpers and the log. Only a main administrator may load them. */
function MainPart() {
  const log = useLoad('/admin/log');
  const [isAdding, setAdding] = useState(false);
  const [version, setVersion] = useState(0); // a new number loads the list of people again
  return (
    <>
      <div className="a-between">
        <h2>{t("Kirish huquqi borlar")}</h2>
        <button className="btn" onClick={() => setAdding(true)}><Icon name="plus" />{t("Yordamchi qo'shish")}</button>
      </div>
      <People key={version} onChanged={log.reload} />
      <h2>{t('Kim nima qildi')}</h2>
      <Log load={log} />
      {isAdding && <AddHelper onClose={() => { setAdding(false); setVersion(version + 1); log.reload(); }} />}
    </>
  );
}

/** The page. */
export function AdminsPage() {
  const { admin } = usePanel();
  const [isChanging, setChanging] = useState(false);
  return (
    <>
      <Head title={t('Administratorlar')} note={`${t('Siz')}: ${admin.name || admin.login}, ${admin.is_main ? t('bosh administrator') : t('yordamchi')}`}>
        <button className="btn ghost" onClick={() => setChanging(true)}><Icon name="key" />{t('Parolimni almashtirish')}</button>
      </Head>
      {admin.is_main ? <MainPart /> : <p className="a-empty">{t("Yordamchilarni qo'shish va amallar tarixi faqat bosh administratorda ochiladi.")}</p>}
      {isChanging && <OwnPassword onClose={() => setChanging(false)} />}
    </>
  );
}
