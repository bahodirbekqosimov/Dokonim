// Page of one shop: the owner, the subscription, payments and help for the owner.
import { localDay, today } from '../core/dates.js';
import { dayName, money, phoneText } from '../core/texts/format.js';
import { useLoad } from './panel.jsx';
import { Head, StateTag, Wait } from './parts.jsx';
import { PaymentForm } from './PaymentForm.jsx';
import { PaymentList } from './PaymentList.jsx';
import { ShopActions } from './ShopActions.jsx';
import { mustPay, stateOf } from './states.js';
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

/** The page. */
export function ShopPage({ id }) {
  const load = useLoad(`/admin/shops/${id}`);
  if (!load.data) return <Wait load={load} />;
  const shop = load.data;
  const day = today();
  return (
    <>
      <Head back={{ to: '/admin/shops', text: t("Do'konlar") }} title={shop.name}
        note={`${shop.owner_name} · ${phoneText(shop.owner_phone)}`}>
        <StateTag shop={shop} />
      </Head>
      {mustPay(shop) && <p className={stateOf(shop) === 'ending' ? 'a-line warn' : 'a-line bad'}>{reasonText(shop, day)}.</p>}
      {shop.is_blocked && <p className="a-line bad">{t("Do'kon bloklangan: egasi va sotuvchilar ilovaga kira olmaydi.")}</p>}
      <ShopActions shop={shop} onChanged={load.reload} />
      <div className="a-columns">
        <section>
          <PaymentForm shop={shop} onSaved={load.reload} />
          <h2>{t("To'lovlar tarixi")}</h2>
          {shop.payments.length > 0 ? <PaymentList payments={shop.payments} onChanged={load.reload} />
            : <p className="a-empty">{t("Hali to'lov yo'q.")}</p>}
        </section>
        <section><Facts shop={shop} day={day} /></section>
      </div>
    </>
  );
}
