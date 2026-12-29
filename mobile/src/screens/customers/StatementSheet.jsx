// The statement a shop shows or sends to the customer. The rating must never be here.
import { debtOf } from 'core/data/ledger.js';
import { fullDay, money, number, phoneText } from 'core/texts/format.js';
import { shopTitle, statementRows, statementText, statementTitle } from 'core/texts/messages.js';
import { useShop } from '../../ui/context.jsx';
import { PrintButton } from '../../ui/PrintButton.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Sheet } from '../../ui/Sheet.jsx';

/** A table of credit records with the balance after each one. */
export function StatementTable({ rows }) {
  const { t } = useShop();
  return (
    <view className="table stbl">
      <view className="thead"><view className="tr"><text className="th">{t('Sana')}</text><text className="th">{t('Izoh')}</text><text className="th">±</text><text className="th">{t('Qoldi')}</text></view></view>
      <view className="tbody">
        {rows.map((row) => (
          <view className="tr" key={row.id}>
            <text className="td">{fullDay(row.day, t)}</text><text className="td">{statementTitle(row, t)}</text>
            <text className={`td ${row.amount > 0 ? 'coral' : 'green'}`}>
              {row.amount > 0 ? '+' : '−'}{number(Math.abs(row.amount))}
            </text>
            <text className="td">{number(row.balance)}</text>
          </view>
        ))}
      </view>
    </view>
  );
}

/** The window. */
export function StatementSheet({ id }) {
  const { t, tables, debts, state, branch, branches, day } = useShop();
  const customer = tables.customers.get(id);
  const { debt } = debtOf(debts, id);
  const rows = statementRows(tables, id);
  const shop = shopTitle(state.session.account, branch, branches);
  const text = statementText({ customer, rows, shop, debt, day }, t);
  return (
    <Sheet title={t('Hisob-varaq')}>
      <text className="p"><text className="b">{customer.name}</text>{customer.phone && ` · ${phoneText(customer.phone)}`}</text>
      <text className="p mut sm">{shop} · {fullDay(day, t)}</text>
      {rows.length > 0 ? <StatementTable rows={rows} /> : <text className="p mut">{t("Hali yozuv yo'q.")}</text>}
      <view className="tot"><text>{t('Qolgan qarzi')}</text><text className={debt > 0 ? 'b coral' : 'b green'}>{money(debt, t)}</text></view>
      <SendButtons name={customer.name} phone={customer.phone} text={text}><PrintButton text={text} /></SendButtons>
    </Sheet>
  );
}
