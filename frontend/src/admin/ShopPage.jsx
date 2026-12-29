// Page of one shop: the owner, the subscription, payments and help for the owner.
import { localDay, today } from '../core/dates.js';
import { dayName, momentLabel, money, phoneText } from '../core/texts/format.js';
import { DeletedShop } from './DeleteShop.jsx';
import { useLoad, usePanel, useWork } from './panel.jsx';
import { Head, StateTag, Wait } from './parts.jsx';
import { PaymentForm } from './PaymentForm.jsx';
import { PaymentList } from './PaymentList.jsx';
import { ShopActions } from './ShopActions.jsx';
import { asksPin, mustPay, stateOf } from './states.js';
import { agoText, endText, reasonText, t } from './texts.js';

/** What the service knows about the shop. Sales, customers and debts are private. */
function Facts({ shop, day }) {
  const paid = shop.payments.filter((one) => !one.cancelled_at).reduce((sum, one) => sum + one.amount, 0);
  const rows = [
    [t('Obuna'), endText(shop.subscription)],
    [t("Jami to'lagan"), money(paid, t)],
    [t('Ochilgan'), dayName(localDay(shop.created_at), t)],
    [t('Oxirgi yozuv'), agoText(shop.last_change_at, day)],
    [t('Oxirgi zaxira nusxa'), agoText(shop.last_backup_at, day)],
    [t('Sotuvchilar'), shop.sellers],
    [t("Do'konlar (filiallar)"), shop.branches],
    [t('Ulangan telefonlar'), shop.phones],
  ];
  return (
    <div className="a-card">
      <h2>{t("Ma'lumot")}</h2>
      <dl className="a-facts">
        {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="mut sm">{t("Mijozlar, qarzlar va savdo summalari administratorga ko'rinmaydi.")}</p>
    </div>
  );
}

/** The owner asked for a new PIN. Anybody can type somebody's number, so the administrator calls first. */
function PinRequest({ shop, onChanged }) {
  const { api, show } = usePanel();
  const { isBusy, error, run } = useWork();
  const refuse = () => run(async () => {
    await api.remove(`/admin/shops/${shop.id}/pin-request`);
    show(t("So'rov yopildi"));
    onChanged();
  });
  return (
    <div className="a-line warn">
      <span>
        <b>{t("Egasi yangi PIN so'radi")}</b> ({momentLabel(shop.pin_asked_at, t)}).{' '}
        {error || t("Avval qo'ng'iroq qilib, o'zi so'raganini bilib oling, keyin «Yangi PIN»ni bosing.")}
      </span>
      <button className="a-small" disabled={isBusy} onClick={refuse}>{t("O'zi so'ramagan")}</button>
    </div>
  );
}

/** The page. A deleted shop can only be looked at or brought back. */
export function ShopPage({ id }) {
  const load = useLoad(`/admin/shops/${id}`);
  if (!load.data) return <Wait load={load} />;
  const shop = load.data;
  const day = today();
  const isDeleted = Boolean(shop.deleted_at);
  return (
    <>
      <Head back={{ to: '/admin/shops', text: t("Do'konlar") }} title={shop.name}
        note={`${shop.owner_name} · ${phoneText(shop.owner_phone)}`}>
        <StateTag shop={shop} />
      </Head>
      {asksPin(shop) && <PinRequest shop={shop} onChanged={load.reload} />}
      {mustPay(shop) && <p className={stateOf(shop) === 'ending' ? 'a-line warn' : 'a-line bad'}>{reasonText({ ...shop, pin_asked_at: null }, day)}.</p>}
      {shop.is_blocked && !isDeleted && <p className="a-line bad">{t("Do'kon bloklangan: egasi va sotuvchilar ilovaga kira olmaydi.")}</p>}
      {isDeleted ? <DeletedShop shop={shop} onChanged={load.reload} /> : <ShopActions shop={shop} onChanged={load.reload} />}
      <div className="a-columns">
        <section>
          {!isDeleted && <PaymentForm shop={shop} onSaved={load.reload} />}
          <h2>{t("To'lovlar tarixi")}</h2>
          {shop.payments.length > 0 ? <PaymentList payments={shop.payments} onChanged={load.reload} />
            : <p className="a-empty">{t("Hali to'lov yo'q.")}</p>}
        </section>
        <section><Facts shop={shop} day={day} /></section>
      </div>
    </>
  );
}
