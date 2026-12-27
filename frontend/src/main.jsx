// Starts the website: connects the app core to the browser and draws the first screen.
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter-tight/wght.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { createApp } from './core/app.js';
import { createWebPlatform } from './platform/web.js';
import { ShopProvider } from './ui/context.jsx';
import { createNavigation } from './ui/navigation.js';

const styles = import.meta.glob('./styles/*.css', { eager: true });
void styles; // the files are only loaded, in the order of their numbers

/** Opens the phone's memory first: the shop must open also without internet. */
async function start() {
  const app = createApp(await createWebPlatform());
  await app.start();
  createRoot(document.getElementById('app')).render(
    <ShopProvider app={app} nav={createNavigation()}><App /></ShopProvider>,
  );
}

start();
