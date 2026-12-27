// Receipt printer over Bluetooth (58 mm paper), with the print window as a second way.
import { toCyrillicFree } from '../core/texts/receipt.js';

// The usual service of cheap receipt printers, and the part of a message they accept at once.
const SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455'];
const PART = 100;
let writer = null;

/** True if this browser can talk to a Bluetooth printer. */
export const canPrintDirectly = () => Boolean(navigator.bluetooth);

/** Asks for the printer once and remembers how to write to it. */
async function connect() {
  const device = await navigator.bluetooth.requestDevice({
    filters: SERVICES.map((service) => ({ services: [service] })), optionalServices: SERVICES,
  });
  device.addEventListener('gattserverdisconnected', () => { writer = null; });
  const server = await device.gatt.connect();
  for (const service of await server.getPrimaryServices()) {
    const parts = await service.getCharacteristics();
    writer = parts.find(({ properties }) => properties.write || properties.writeWithoutResponse) ?? writer;
  }
  if (!writer) throw new Error('no printer');
}

/** Sends the receipt to the printer. */
async function printByBluetooth(text) {
  if (!writer) await connect();
  const start = [0x1b, 0x40]; // reset the printer
  const bytes = new Uint8Array([...start, ...new TextEncoder().encode(`${toCyrillicFree(text)}\n\n\n\n`)]);
  for (let place = 0; place < bytes.length; place += PART) {
    const part = bytes.slice(place, place + PART);
    if (writer.properties.write) await writer.writeValueWithResponse(part);
    else await writer.writeValueWithoutResponse(part);
  }
}

/** Opens the print window with only the receipt on the page. */
function printByWindow(text) {
  const frame = document.createElement('iframe');
  frame.style.display = 'none';
  document.body.append(frame);
  const page = frame.contentDocument;
  page.head.innerHTML = '<style>@page{margin:4mm}pre{font:12px/1.4 monospace;white-space:pre-wrap;width:50mm}</style>';
  const receipt = page.createElement('pre');
  receipt.textContent = text;
  page.body.append(receipt);
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 60000);
}

/** Prints a text in the best way this phone has. */
export async function printText(text) {
  if (canPrintDirectly()) await printByBluetooth(text);
  else printByWindow(text);
}
