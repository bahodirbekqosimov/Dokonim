// Starts the website: connects the app core to the browser and draws the first screen.
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter-tight/wght.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { createApp } from './core/app.js';
import { shopSettings } from './core/data/tables.js';
import { createWebPlatform } from './platform/web.js';
import { registerWorker } from './platform/worker.js';
import { PublicPage } from './screens/other/PublicPage.jsx';
import { ShopProvider } from './ui/context.jsx';
import { createNavigation } from './ui/navigation.js';

// The files are only loaded here, in the order of their numbers.
import.meta.glob('./styles/*.css', { eager: true });

const AWAY_TIME = 5 * 60 * 1000;
const CUSTOMER_PAGE = /^\/q\/([\w-]+)/;
const PANEL = /^\/admin(\/|$)/;

/** Locks the shop when nobody used the phone for some minutes. */
function lockWhenAway(app) {
  let hiddenAt = Date.now();
  document.addEventListener('visibilitychange', () => {
    const wasAway = Date.now() - hiddenAt > AWAY_TIME;
    if (document.hidden) hiddenAt = Date.now();
    else if (wasAway && shopSettings(app.store.get().tables).pin_lock) app.lock();
  });
}

/** Chooses the page by the address: the customer's page or the shop. */
function chooseScreen(apiUrl) {
  const code = CUSTOMER_PAGE.exec(window.location.pathname)?.[1];
  return code ? <PublicPage code={code} apiUrl={apiUrl} /> : <App />;
}

/** The administrator's panel is a separate part of the website: shops never download it. */
async function startPanel() {
  const box = document.getElementById('app');
  try {
    const { AdminApp } = await import('./admin/AdminApp.jsx');
    createRoot(box).render(<AdminApp apiUrl={import.meta.env.VITE_API_URL ?? ''} />);
  } catch {
    box.textContent = "Internet yo'q. Sahifani qayta oching.";
  }
}

/** Opens the phone's memory first: the shop must open also without internet. */
async function start() {
  const platform = await createWebPlatform();
  const app = createApp(platform);
  await app.start();
  lockWhenAway(app);
  createRoot(document.getElementById('app')).render(
    <ShopProvider app={app} nav={createNavigation()}>{chooseScreen(platform.apiUrl)}</ShopProvider>,
  );
  registerWorker();
  if (import.meta.env.DEV) window.app = app; // to look inside while developing
}

if (PANEL.test(window.location.pathname)) startPanel();
else start();
