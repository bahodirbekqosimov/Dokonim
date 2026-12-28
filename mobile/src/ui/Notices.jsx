// Thin lines under the top bar: no internet, waiting records, refused records, unpaid shop.
import { daysUntilStop } from 'core/rules/subscription.js';
import { useShop } from './context.jsx';
import { Tap } from './Tap.jsx';

/** Text about the subscription, or null if there is nothing to say. */
function subscriptionText(subscription, t) {
  const days = subscription?.days ?? 0;
  if (subscription?.state === 'ending') return t('Obuna tugashiga {days} kun qoldi.', { days });
  if (subscription?.state === 'grace') {
    // Here the server counts the days that have passed, but people need the days that are left.
    return t("Obuna tugadi. Yana {days} kundan keyin yozib bo'lmaydi.", { days: daysUntilStop(days) });
  }
  if (subscription?.state === 'read_only') return t("Obuna tugagan: yangi yozuv qo'shib bo'lmaydi.");
  return null;
}

/** All notices that are true now. Usually there are none. */
export function Notices() {
  const { t, state, nav } = useShop();
  const { sync, queue, rejected, me } = state;
  const aboutPayment = subscriptionText(me?.subscription, t);
  // Records are safe on the phone in all these cases, but the person must know that they wait.
  const problems = { offline: t("Internet yo'q"), server: t('Server javob bermayapti'),
    shop_disabled: t("Bu do'kon to'xtatilgan.") };
  const problem = problems[sync.error];
  return (
    <>
      {aboutPayment && <text className="demo warn">{aboutPayment}</text>}
      {rejected > 0 && (
        <Tap className="demo warn" onTap={() => nav.open('rejects')}>
          <text>{t("{count} ta yozuv qabul qilinmadi. Ko'rish", { count: rejected })} →</text>
        </Tap>
      )}
      {problem && (
        <Tap className="demo" onTap={() => nav.open('sync')}>
          <text>{problem}{queue.length > 0 && ` · ${t('{count} ta yozuv kutmoqda', { count: queue.length })}`}</text>
        </Tap>
      )}
    </>
  );
}
