// Prints a receipt on a small Bluetooth printer, or through the print window of the phone.
import { useState } from 'react';
import { canPrintDirectly, printText } from '../platform/printer.js';
import { useShop } from './context.jsx';
import { Icon } from './icons.jsx';

/** The button. Without a printer the usual print window opens. */
export function PrintButton({ text }) {
  const { t, show } = useShop();
  const [isBusy, setBusy] = useState(false);
  const print = async () => {
    setBusy(true);
    try {
      await printText(text);
    } catch {
      show(t("Printerga ulanib bo'lmadi"));
    }
    setBusy(false);
  };
  return (
    <button className="cb" disabled={isBusy} onClick={print}>
      <Icon name="print" /><span>{canPrintDirectly() ? t('Chek chiqarish') : t('Chop etish')}</span>
    </button>
  );
}
