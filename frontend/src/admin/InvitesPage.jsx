// Invite codes: with a code an owner opens the shop without the administrator.
import { useState } from 'react';
import { Field } from '../ui/fields.jsx';
import { useLoad, usePanel, useWork } from './panel.jsx';
import { Confirm, Dialog, Head, Link, SendText, Wait } from './parts.jsx';
import { dayOf, inviteText, t } from './texts.js';
import { FIRST_TRIAL, TrialField } from './TrialField.jsx';

/** Form for a new code. */
function NewCode({ onCreated }) {
  const { api } = usePanel();
  const { isBusy, error, setError, run } = useWork();
  const [note, setNote] = useState('');
  const [trial, setTrial] = useState(FIRST_TRIAL);
  const create = (event) => {
    event.preventDefault();
    if (note.trim().length < 2) return setError(t("Kod kimga berilishini yozing."));
    return run(async () => {
      onCreated(await api.post('/admin/invites', { note: note.trim(), trial_days: trial }));
      setNote('');
    });
  };
  return (
    <form className="a-card" onSubmit={create}>
      <h2>{t('Yangi kod')}</h2>
      <Field label={t('Kim uchun')} value={note} onChange={setNote} maxLength={80} placeholder={t('Masalan: bozordagi Ali aka')} />
      <TrialField value={trial} onChange={setTrial} />
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn" disabled={isBusy}>{t('Kod yaratish')}</button>
    </form>
  );
}

/** One code: who it is for, and the shop that was opened with it. */
function InviteRow({ invite, onSend, onDelete }) {
  const free = invite.trial_days ? t('{days} kun sinov', { days: invite.trial_days }) : t('Muddatsiz bepul');
  return (
    <div className={invite.used_at ? 'a-row code used' : 'a-row code'}>
      <span><b className="mono">{invite.code}</b><small>{[invite.note, free, dayOf(invite.created_at)].filter(Boolean).join(' · ')}</small></span>
      {invite.used_at ? (
        <small className="why">{t('Ishlatilgan')}: <Link to={`/admin/shops/${invite.shop_id}`}>{invite.shop_name}</Link>, {dayOf(invite.used_at)}</small>
      ) : (
        <span className="a-buttons">
          <button className="a-small" onClick={onSend}>{t('Yuborish')}</button>
          <button className="a-small" onClick={onDelete}>{t("O'chirish")}</button>
        </span>
      )}
    </div>
  );
}

/** The page. */
export function InvitesPage() {
  const { api, show } = usePanel();
  const load = useLoad('/admin/invites');
  const [sent, setSent] = useState(null);
  const [deleted, setDeleted] = useState(null);
  if (!load.data) return <Wait load={load} />;
  const remove = async () => {
    await api.remove(`/admin/invites/${deleted.code}`);
    show(t("Kod o'chirildi"));
    load.reload();
  };
  return (
    <>
      <Head title={t('Taklif kodlari')} note={t("Egasi do'konini o'zi ochmoqchi bo'lsa, kod bering. Bitta kod bitta do'kon uchun.")} />
      <div className="a-columns even">
        <section><NewCode onCreated={(invite) => { load.reload(); setSent(invite); }} /></section>
        <section>
          {load.data.length === 0 && <p className="a-empty">{t("Hali kod yo'q.")}</p>}
          <div className="a-list">
            {load.data.map((invite) => (
              <InviteRow key={invite.code} invite={invite} onSend={() => setSent(invite)} onDelete={() => setDeleted(invite)} />
            ))}
          </div>
        </section>
      </div>
      {sent && (
        <Dialog title={t('Kodni yuborish')} onClose={() => setSent(null)}>
          <p className="a-code mono">{sent.code}</p>
          <p className="mut">{sent.note}</p>
          <SendText text={inviteText(sent.code)} />
        </Dialog>
      )}
      {deleted && (
        <Confirm title={t("Kod o'chirilsinmi?")} note={`${deleted.code}, ${deleted.note}. ${t("Bu kod bilan do'kon ochib bo'lmay qoladi.")}`}
          button={t("O'chirish")} isDanger work={remove} onClose={() => setDeleted(null)} />
      )}
    </>
  );
}
