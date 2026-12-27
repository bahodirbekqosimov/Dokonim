// Whom to visit today to collect debts, with a map and a call.
import { number, phoneText } from 'core/texts/format.js';
import { callLink, openLink } from '../../platform/links.js';
import { useShop } from '../../ui/context.jsx';
import { Icon } from '../../ui/icons.jsx';
import { mapLink } from '../../ui/PlaceField.jsx';
import { BackLink, Empty, reminderReason, useReminders } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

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
      <view className="head">
        <text className="h1">{t("Yig'ish ro'yxati")}</text>
        {withPlace.length > 1 && (
          <Tap className="btn sm" onTap={() => openLink(wayLink(withPlace))}><text>{t("Yo'lni chizish")}</text></Tap>
        )}
      </view>
      <text className="p mut">{reminders.length} {t('kishi')} · {number(total)} {t("so'm")}</text>
      {reminders.length === 0 ? <Empty title={t("Bugun yig'iladigan qarz yo'q")} /> : (
        <view className="box2 rems">
          {reminders.map((one) => (
            <view className="rem" key={`${one.customer.id}${one.plan?.id}`}>
              <Tap className="remn" onTap={() => nav.open('customer', { id: one.customer.id })}>
                <text className="b">{one.customer.name}</text>
                <text className={`small ${one.status === 'late' ? 'coral' : ''}`}>
                  {reminderReason(one, t)}{one.customer.phone && ` · ${phoneText(one.customer.phone)}`}
                </text>
              </Tap>
              <text className="b ra">{number(one.amount)}</text>
              <view className="remb">
                <Tap className="btn sm" onTap={() => nav.open('payment', { id: one.customer.id, planId: one.plan?.id })}>
                  <text>{t("To'lov oldim")}</text>
                </Tap>
                {one.customer.phone && (
                  <Tap className="btn sm ghost" onTap={() => openLink(callLink(one.customer.phone))}><Icon name="phone" /></Tap>
                )}
                {one.customer.latitude !== null && (
                  <Tap className="btn sm ghost" onTap={() => openLink(mapLink(one.customer))}>
                    <Icon name="place" />
                  </Tap>
                )}
              </view>
            </view>
          ))}
        </view>
      )}
    </>
  );
}
