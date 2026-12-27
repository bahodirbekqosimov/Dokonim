// What the Android phone gives to the app core: memory, internet, random numbers and its events.
// The Kotlin part is in android/.../PhoneModule.kt and MainActivity.kt.
import { createStorage } from './storage.js';

/** Calls back on an event of the phone: "back", "wake" (opened or internet is back) or "sleep". */
export function onPhone(event, callback) {
  lynx.getJSModule('GlobalEventEmitter').addListener(event, callback);
}

/** A request to the server. A file comes as plain bytes, because Lynx has no Blob. */
async function request(address, options) {
  const answer = await fetch(address, options);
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
