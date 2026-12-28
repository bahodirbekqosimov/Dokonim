// Opens the choice of a printer for a receipt.
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';
import { Tap } from './Tap.jsx';

/** The button next to SMS and Telegram. */
export function PrintButton({ text }) {
  const { t, nav } = useShop();
  return (
    <Tap className="cb" onTap={() => nav.open('printer', { text })}>
      <Icon name="print" /><text>{t('Chop etish')}</text>
    </Tap>
  );
}
