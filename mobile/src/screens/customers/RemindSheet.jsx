// The reminder text of one customer. The shop can change it before sending.
import { useState } from '@lynx-js/react';
import { nowIso } from 'core/dates.js';
import { useShop } from '../../ui/context.jsx';
import { TextField } from '../../ui/fields.jsx';
import { SendButtons } from '../../ui/SendButtons.jsx';
import { Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** The window. After sending, the customer is marked as reminded today. */
export function RemindSheet({ id, text }) {
  const { t, tables, act, nav, show } = useShop();
  const [message, setMessage] = useState(text);
  const customer = tables.customers.get(id);
  const markDone = async () => {
    await act('customer.reminded', { id, happened_at: nowIso() });
    show(t('Eslatildi'));
    nav.back();
  };
  return (
    <Sheet title={t('Eslatish')}>
      <TextField label={customer.name} value={message} onChange={setMessage} rows={6} />
      <SendButtons name={customer.name} phone={customer.phone} text={message} onSent={markDone} />
      <Tap className="btn" onTap={markDone}><text>{t('Eslatildi deb belgilash')}</text></Tap>
    </Sheet>
  );
}
