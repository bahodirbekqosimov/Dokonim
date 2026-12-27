// Camera window that reads a barcode.
import { useEffect, useRef, useState } from 'react';
import { startScanner } from '../../platform/scanner.js';
import { useShop } from '../../ui/context.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** Calls `onCode` with the code that was read. */
export function ScannerSheet({ onCode }) {
  const { t } = useShop();
  const video = useRef(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let stop = () => {};
    let isClosed = false;
    startScanner(video.current, (code) => {
      navigator.vibrate?.(60);
      onCode(code);
    }).then((turnOff) => {
      stop = turnOff;
      if (isClosed) turnOff();
    }).catch(() => setError(t("Kamera ochilmadi. Telefon sozlamasida ruxsat bering.")));
    return () => {
      isClosed = true;
      stop();
    };
  }, []);
  return (
    <Sheet title={t('Shtrix-kodni skanerlash')}>
      <video ref={video} className="camera" muted playsInline />
      <p className="mut sm">{t('Kodni ramka ichiga keltiring.')}</p>
      <ErrorText>{error}</ErrorText>
    </Sheet>
  );
}
