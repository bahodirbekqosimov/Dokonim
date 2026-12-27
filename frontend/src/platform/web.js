// What a browser gives to the app core: memory, internet and random numbers.
import { createStorage } from './storage.js';

/** Short name of the device for the list of logins, for example "Android". */
function deviceName() {
  const known = ['Android', 'iPhone', 'iPad', 'Windows', 'Macintosh', 'Linux'];
  return known.find((name) => navigator.userAgent.includes(name)) ?? 'Browser';
}

/** Calls back when the internet returns or the page is opened again. */
function onWake(callback) {
  window.addEventListener('online', callback);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) callback();
  });
}

/** Creates the platform for core/app.js. */
export async function createWebPlatform() {
  // Asks the browser not to clean the shop's data when the phone is full.
  navigator.storage?.persist?.();
  return {
    storage: await createStorage(),
    apiUrl: import.meta.env.VITE_API_URL ?? '',
    fetch: (...parameters) => window.fetch(...parameters),
    randomBytes: (count) => crypto.getRandomValues(new Uint8Array(count)),
    deviceName: deviceName(),
    onWake,
  };
}
