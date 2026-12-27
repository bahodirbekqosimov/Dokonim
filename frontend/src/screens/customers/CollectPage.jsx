// Whom to visit today to collect debts, with a map and a call.
import { number, phoneText } from '../../core/texts/format.js';
import { callLink } from '../../platform/share.js';
import { useShop } from '../../ui/context.jsx';
import { Icon } from '../../ui/icons.jsx';
import { mapLink } from '../../ui/PlaceField.jsx';
import { BackLink, Empty, reminderReason, useReminders } from '../../ui/rows.jsx';

/** One link with all places, so the map app builds the way. */
function wayLink(people) {
  const places = people.map(({ latitude, longitude }) => `${latitude},${longitude}`);
  return `https://www.google.com/maps/dir/${places.join('/')}`;
}

/** The page. */
export function CollectPage() {
  const { t, nav } = useShop();
  const reminders = useReminders().filter((one) => one.status !== 'tomorrow');
  const withPlace = reminders.map((one) => one.customer).filter((one) => one.latitude !== null);
  const total = reminders.reduce((sum, one) => sum + one.amount, 0);
  return (
    <>
      <BackLink />
      <div className="head">
        <h1>{t("Yig'ish ro'yxati")}</h1>
        {withPlace.length > 1 && (
          <a className="btn sm" href={wayLink(withPlace)} target="_blank" rel="noopener noreferrer">{t("Yo'lni chizish")}</a>
        )}
      </div>
      <p className="mut">{reminders.length} {t('kishi')} · {number(total)} {t("so'm")}</p>
      {reminders.length === 0 ? <Empty title={t("Bugun yig'iladigan qarz yo'q")} /> : (
        <div className="box2 rems">
          {reminders.map((one) => (
            <div className="rem" key={`${one.customer.id}${one.plan?.id}`}>
              <button className="remn" onClick={() => nav.open('customer', { id: one.customer.id })}>
                <b>{one.customer.name}</b>
                <small className={one.status === 'late' ? 'coral' : ''}>
                  {reminderReason(one, t)}{one.customer.phone && ` · ${phoneText(one.customer.phone)}`}
                </small>
              </button>
              <b className="ra">{number(one.amount)}</b>
              <div className="remb">
                <button className="btn sm" onClick={() => nav.open('payment', { id: one.customer.id, planId: one.plan?.id })}>
                  {t("To'lov oldim")}
                </button>
                {one.customer.phone && (
                  <a className="btn sm ghost" href={callLink(one.customer.phone)}><Icon name="phone" /></a>
                )}
                {one.customer.latitude !== null && (
                  <a className="btn sm ghost" href={mapLink(one.customer)} target="_blank" rel="noopener noreferrer">
                    <Icon name="place" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
