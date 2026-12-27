// Turns on the service worker, so the website opens without internet and can be installed.

/** Registers public/sw.js. During development it is off: it would show old files. */
export function registerWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // The website works also without it, only not offline.
  });
}
