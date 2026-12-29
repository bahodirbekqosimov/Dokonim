// First page of the panel: numbers, what to do today, backups and the income of the last months.
import { today } from '../core/dates.js';
import { dayName, MONTHS, number } from '../core/texts/format.js';
import { Icon } from '../ui/icons.jsx';
import { useLoad } from './panel.jsx';
import { Head, Link, StateTag, Wait } from './parts.jsx';
import { existingShops, isQuiet, lacksBackup, mustPay, shopsToCall } from './states.js';
import { reasonText, t } from './texts.js';

/** One number with its name. */
function Card({ title, value, note, tone = '' }) {
  return (
    <div className={`a-number ${tone}`}>
      <span>{title}</span>
      <b>{value}</b>
      {note && <small>{note}</small>}
    </div>
  );
}

/** Shops that need a call or a payment. Every line opens the shop. */
function TodoList({ shops, day }) {
  const list = shopsToCall(shops, day);
  if (list.length === 0) {
    return <p className="a-empty"><Icon name="check" />{t("Hammasi joyida: bugun bog'lanish kerak bo'lgan do'kon yo'q.")}</p>;
  }
  return (
    <div className="a-list">
      {list.map((shop) => (
        <Link key={shop.id} to={`/admin/shops/${shop.id}`} className="a-row todo">
          <span><b>{shop.name}</b><small>{reasonText(shop, day)}</small></span>
          <StateTag shop={shop} />
          <Icon name="next" />
        </Link>
      ))}
    </div>
  );
}

/** One line about last night's copies of the shops. */
function Backups({ shops, day }) {
  const missing = shops.filter((shop) => lacksBackup(shop, day));
  if (missing.length === 0) {
    return <p className="a-line good"><Icon name="check" />{t("Zaxira nusxalar joyida.")}</p>;
  }
  return (
    <p className="a-line bad">
      <Icon name="sync" />
      <span>{t("{count} ta do'konning yangi zaxira nusxasi yo'q. Serverda tungi ish ishlayotganini tekshiring.", { count: missing.length })}</span>
    </p>
  );
}

/** Income of the last months as columns. */
function IncomeChart({ income }) {
  const top = Math.max(...income.map(({ amount }) => amount), 1);
  return (
    <ul className="a-chart">
      {income.map(({ month, amount }) => (
        <li key={month}>
          <span>{number(amount)}</span>
          <i style={{ height: `${Math.round((amount / top) * 110) + 3}px` }} />
          <small>{t(MONTHS[Number(month.slice(5)) - 1])}</small>
        </li>
      ))}
    </ul>
  );
}

/** The page. */
export function OverviewPage() {
  const shopsLoad = useLoad('/admin/shops');
  const incomeLoad = useLoad('/admin/income');
  const { data: income } = incomeLoad;
  if (!shopsLoad.data) return <Wait load={shopsLoad} />;
  if (!income) return <Wait load={incomeLoad} />;
  const shops = existingShops(shopsLoad.data);
  const day = today();
  const [before, now] = income.slice(-2);
  const working = shops.filter((shop) => !shop.is_blocked).length;
  if (shops.length === 0) {
    return (
      <>
        <Head title={t('Bosh sahifa')} note={dayName(day, t)} />
        <div className="a-empty big">
          <b>{t("Hali birorta do'kon yo'q")}</b>
          <p>{t("Birinchi do'konni oching: egasi darhol kira oladi.")}</p>
          <Link to="/admin/shops/new" className="btn"><Icon name="plus" />{t("Do'kon ochish")}</Link>
        </div>
      </>
    );
  }
  return (
    <>
      <Head title={t('Bosh sahifa')} note={dayName(day, t)}>
        <Link to="/admin/shops/new" className="btn"><Icon name="plus" />{t("Do'kon ochish")}</Link>
      </Head>
      <section className="a-numbers">
        <Card title={t("Do'konlar")} value={shops.length} note={working < shops.length ? t('{count} tasi ishlayapti', { count: working }) : t('hammasi ishlayapti')} />
        <Card title={t("Shu oy tushum, so'm")} value={number(now.amount)} note={`${t("o'tgan oy")}: ${number(before.amount)}`} />
        <Card title={t("To'lov kutilyapti")} value={shops.filter(mustPay).length} note={t("do'kon")} tone={shops.some(mustPay) ? 'warn' : ''} />
        <Card title={t('Foydalanmayapti')} value={shops.filter((shop) => isQuiet(shop, day)).length} note={t('7 kundan beri yozuv yo\'q')} />
      </section>
      <div className="a-columns">
        <section>
          <h2>{t('Bugun qilinadigan ishlar')}</h2>
          <TodoList shops={shops} day={day} />
        </section>
        <section>
          <h2>{t('Tushum')}</h2>
          <div className="a-card"><IncomeChart income={income} /></div>
          <Backups shops={shops} day={day} />
        </section>
      </div>
    </>
  );
}
