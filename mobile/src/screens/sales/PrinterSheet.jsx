// Where to print a receipt: a small Bluetooth printer, or the print window of the phone.
import { useEffect, useState } from '@lynx-js/react';
import { toCyrillicFree } from 'core/texts/receipt.js';
import { listPrinters, printPage, printTo } from '../../platform/device.js';
import { useShop } from '../../ui/context.jsx';
import { MenuRow } from '../../ui/rows.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** The window. A printer is shown after the phone was connected to it once in its Bluetooth settings. */
export function PrinterSheet({ text }) {
  const { t, nav } = useShop();
  const [printers, setPrinters] = useState([]);
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);
  useEffect(() => { listPrinters().then(setPrinters); }, []);

  /** Sends the receipt and closes the window if it worked. */
  const print = async (address) => {
    if (isBusy) return;
    setBusy(true);
    setError('');
    const isPrinted = await printTo(address, toCyrillicFree(text));
    setBusy(false);
    if (isPrinted) nav.back();
    else setError(t("Printerga ulanib bo'lmadi"));
  };

  return (
    <Sheet title={t('Chop etish')}>
      {printers.length > 0 && (
        <view className="box2 mt">
          {printers.map(({ name, address }) => (
            <MenuRow key={address} icon="print" title={name || address} onClick={() => print(address)} />
          ))}
        </view>
      )}
      {isBusy && <text className="p mut">{t('Kutib turing…')}</text>}
      <ErrorText>{error}</ErrorText>
      <text className="p mut sm">{t("Printer ko'rinmasa, uni telefonning Bluetooth sozlamasida ulang.")}</text>
      <Tap className="btn ghost" onTap={() => printPage(text, 'Dokonim')}><text>{t('Chop etish yoki PDF')}</text></Tap>
    </Sheet>
  );
}
