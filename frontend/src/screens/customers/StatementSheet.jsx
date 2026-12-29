// The statement a shop shows or sends to the customer. The rating must never be here.
import { debtOf } from '../../core/data/ledger.js';
import { fullDay, money, number, phoneText } from '../../core/texts/format.js';
import { shopTitle, statementRows, statementText, statementTitle } from '../../core/texts/messages.js';
import { printSheet } from '../../platform/share.js';
import { useShop } from '../../ui/context.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Sheet } from '../../ui/Sheet.jsx';

/** A table of credit records with the balance after each one. */
export function StatementTable({ rows }) {
  const { t } = useShop();
  return (
    <table className="stbl">
      <thead><tr><th>{t('Sana')}</th><th>{t('Izoh')}</th><th>±</th><th>{t('Qoldi')}</th></tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td>{fullDay(row.day, t)}</td><td>{statementTitle(row, t)}</td>
            <td className={row.amount > 0 ? 'coral' : 'green'}>
              {row.amount > 0 ? '+' : '−'}{number(Math.abs(row.amount))}
            </td>
            <td>{number(row.balance)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The window. */
export function StatementSheet({ id }) {
  const { t, tables, debts, state, branch, branches, day } = useShop();
  const customer = tables.customers.get(id);
  const { debt } = debtOf(debts, id);
  const rows = statementRows(tables, id);
  const shop = shopTitle(state.session.account, branch, branches);
  return (
    <Sheet title={t('Hisob-varaq')}>
      <p><b>{customer.name}</b>{customer.phone && ` · ${phoneText(customer.phone)}`}</p>
      <p className="mut sm">{shop} · {fullDay(day, t)}</p>
      {rows.length > 0 ? <StatementTable rows={rows} /> : <p className="mut">{t("Hali yozuv yo'q.")}</p>}
      <div className="tot"><span>{t('Qolgan qarzi')}</span><b className={debt > 0 ? 'coral' : 'green'}>{money(debt, t)}</b></div>
      <div className="noprint">
        <SendButtons phone={customer.phone} text={statementText({ customer, rows, shop, debt, day }, t)} />
        <button className="btn ghost" onClick={printSheet}>{t('Chop etish yoki PDF')}</button>
        <p className="mut sm">{t("Telefonda «Chop etish» oynasida «PDF sifatida saqlash»ni tanlang.")}</p>
      </div>
    </Sheet>
  );
}
