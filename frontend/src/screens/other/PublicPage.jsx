// The page a customer opens with a QR code. It needs no login and shows only their own debt.
import { useEffect, useState } from 'react';
import { createApi } from '../../core/api.js';
import { localDay } from '../../core/dates.js';
import { errorText } from '../../core/texts/errors.js';
import { dayName, money, number } from '../../core/texts/format.js';
import { mark } from '../../core/texts/translate.js';
import { useShop } from '../../ui/context.jsx';
import { Logo } from '../../ui/icons.jsx';

const KINDS = { sale: mark('Nasiya'), payment: mark("To'lov"), return: mark('Qaytarildi') };

/** Loads the page by its secret code. */
export function PublicPage({ code, apiUrl }) {
  const { t } = useShop();
  const [answer, setAnswer] = useState({ page: null, error: null });
  useEffect(() => {
    const api = createApi({ baseUrl: apiUrl, fetch: (...all) => window.fetch(...all),
      tokens: { get: () => ({}) }, onLoggedOut: () => {} });
    api.get(`/public/debt/${encodeURIComponent(code)}`)
      .then((page) => setAnswer({ page, error: null }))
      .catch((error) => setAnswer({ page: null, error }));
  }, [code, apiUrl]);
  const { page, error } = answer;
  return (
    <div className="gate top">
      <div className="card">
        <div className="logo"><Logo /><span>{page?.shop_name ?? 'Dökonim'}</span></div>
        {error && <p className="center">{error.code === 'customer_not_found' ? t('Bu havola endi ishlamaydi.') : errorText(error, t)}</p>}
        {!page && !error && <p className="center mut">{t('Yuklanmoqda…')}</p>}
        {page && (
          <>
            <h1>{page.customer_name}</h1>
            <div className={page.debt > 0 ? 'debtbox mt' : 'debtbox clear mt'}>
              <span>{page.overpaid > 0 ? t("Ortiqcha to'lagan") : t('Qolgan qarzi')}</span>
              <b>{money(page.overpaid > 0 ? page.overpaid : page.debt, t)}</b>
            </div>
            {page.plans.map((plan) => (
              <div className="plan" key={plan.title}>
                <b>{plan.title}</b>
                <table className="tbl">
                  <tbody>
                    {plan.rows.map((row) => (
                      <tr key={row.due} className={row.status === 'late' ? 'hot' : ''}>
                        <td>{dayName(row.due, t)}</td><td className="r">{number(row.amount)}</td>
                        <td className="r">{row.status === 'paid' ? '✓' : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            <h2 className="mt">{t('Tarix')}</h2>
            <table className="stbl">
              <tbody>
                {[...page.rows].reverse().map((row, index) => (
                  <tr key={index}>
                    <td>{dayName(localDay(row.happened_at), t)}</td>
                    <td>{t(KINDS[row.kind])}{row.details && `: ${row.details}`}</td>
                    <td className={row.amount > 0 ? 'coral' : 'green'}>{row.amount > 0 ? '+' : '−'}{number(Math.abs(row.amount))}</td>
                    <td>{number(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
