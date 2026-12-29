// What the Android phone gives to the app core: memory, internet, random numbers and its events.
// The Kotlin part is in android/.../PhoneModule.kt and MainActivity.kt.
import { createStorage } from './storage.js';

// The status that Lynx makes itself when the server cannot be reached.
const NO_INTERNET = 499;

/**
 * Calls back on an event of the phone: "back", "wake" (opened or internet is back), "sleep" or "notice" (a
 * notification was pressed, with its kind). Returns a function that stops it.
 */
export function onPhone(event, callback) {
  const events = lynx.getJSModule('GlobalEventEmitter');
  events.addListener(event, callback);
  return () => events.removeListener(event, callback);
}

/** Puts a chosen file into a request in the way the server expects it. Lynx has no FormData. */
function withFile({ body, headers, ...options }) {
  const border = 'dokonim-file';
  const start = `--${border}\r\nContent-Disposition: form-data; name="file"; filename="${body.name}"\r\n`
    + 'Content-Type: application/octet-stream\r\n\r\n';
  const end = `\r\n--${border}--\r\n`;
  const letters = (text) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  const whole = new Uint8Array(start.length + body.bytes.byteLength + end.length);
  whole.set(letters(start), 0);
  whole.set(new Uint8Array(body.bytes), start.length);
  whole.set(letters(end), start.length + body.bytes.byteLength);
  return { ...options, body: whole.buffer,
    headers: { ...headers, 'Content-Type': `multipart/form-data; boundary=${border}` } };
}

/**
 * A request to the server. Without internet Lynx gives an answer with its own status, but the core
 * expects an error, as in a browser. A file comes as plain bytes, because Lynx has no Blob.
 */
async function request(address, options) {
  const answer = await fetch(address, options.body?.isFile ? withFile(options) : options);
  if (answer.status === NO_INTERNET) throw new Error('no internet');
  answer.blob = () => answer.arrayBuffer();
  return answer;
}

/** Real random bytes. */
function randomBytes(count) {
  const hex = NativeModules.Phone.randomHex(count);
  return Uint8Array.from({ length: count }, (_, index) => parseInt(hex.slice(index * 2, index * 2 + 2), 16));
}

/** Creates the platform for core/app.js. */
export function createPhonePlatform() {
  const { apiUrl, deviceName } = lynx.__globalProps;
  return {
    storage: createStorage(),
    apiUrl, deviceName, randomBytes,
    fetch: request,
    hashPin: (pin, salt) => NativeModules.Phone.hashPin(pin, salt),
    onWake: (callback) => onPhone('wake', callback),
  };
}
