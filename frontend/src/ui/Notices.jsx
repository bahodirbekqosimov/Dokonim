// Thin lines under the top bar: no internet, waiting records, refused records, unpaid shop.
import { useShop } from './context.jsx';

/** Text about the subscription, or null if there is nothing to say. */
function subscriptionText(subscription, t) {
  const days = subscription?.days ?? 0;
  if (subscription?.state === 'ending') return t('Obuna tugashiga {days} kun qoldi.', { days });
  if (subscription?.state === 'grace') {
    return t("Obuna tugadi. Yana {days} kundan keyin yozib bo'lmaydi.", { days });
  }
  if (subscription?.state === 'read_only') return t("Obuna tugagan: yangi yozuv qo'shib bo'lmaydi.");
  return null;
}

/** All notices that are true now. Usually there are none. */
export function Notices() {
  const { t, state, nav } = useShop();
  const { sync, queue, rejected, me } = state;
  const aboutPayment = subscriptionText(me?.subscription, t);
  const isOffline = sync.error === 'offline';
  return (
    <>
      {aboutPayment && <div className="demo warn">{aboutPayment}</div>}
      {rejected > 0 && (
        <button className="demo warn" onClick={() => nav.open('rejects')}>
          {t("{count} ta yozuv qabul qilinmadi. Ko'rish", { count: rejected })} →
        </button>
      )}
      {isOffline && (
        <button className="demo" onClick={() => nav.open('sync')}>
          {t("Internet yo'q")}{queue.length > 0 && ` · ${t('{count} ta yozuv kutmoqda', { count: queue.length })}`}
        </button>
      )}
    </>
  );
}
