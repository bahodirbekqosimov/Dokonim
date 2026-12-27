// What the Android phone gives to the app core: memory, internet, random numbers and its events.
// The Kotlin part is in android/.../PhoneModule.kt and MainActivity.kt.
import { createStorage } from './storage.js';

// The status that Lynx makes itself when the server cannot be reached.
const NO_INTERNET = 499;

/** Calls back on an event of the phone: "back", "wake" (opened or internet is back) or "sleep". */
export function onPhone(event, callback) {
  lynx.getJSModule('GlobalEventEmitter').addListener(event, callback);
}

/**
 * A request to the server. Without internet Lynx gives an answer with its own status, but the core
 * expects an error, as in a browser. A file comes as plain bytes, because Lynx has no Blob.
 */
async function request(address, options) {
  const answer = await fetch(address, options);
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
