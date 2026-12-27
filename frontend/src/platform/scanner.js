// Barcode reading with the camera. Chrome on Android can do it without extra programs.

/** True if this browser can read barcodes. */
export const canScan = () => 'BarcodeDetector' in window && Boolean(navigator.mediaDevices);

/**
 * Shows the camera in a video element and calls `onCode(code)` once.
 * Returns a function that turns the camera off.
 */
export async function startScanner(video, onCode) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  const detector = new window.BarcodeDetector();
  let isOn = true;
  const stop = () => {
    isOn = false;
    for (const track of stream.getTracks()) track.stop();
  };
  video.srcObject = stream;
  await video.play();
  const look = async () => {
    if (!isOn) return;
    const codes = await detector.detect(video).catch(() => []);
    if (codes.length > 0 && isOn) {
      stop();
      onCode(codes[0].rawValue);
      return;
    }
    setTimeout(look, 200);
  };
  look();
  return stop;
}
