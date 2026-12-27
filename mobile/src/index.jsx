// Starts the Android app.
import './platform/missing.js';
import { root, useEffect, useState } from '@lynx-js/react';
import { App } from './App.jsx';
import { startShop } from './start.js';
import './styles/index.js';
import { ShopProvider } from './ui/context.jsx';
import { Logo } from './ui/icons.jsx';

/** Shows the logo until the shop is read from the phone's memory. */
function Start() {
  const [shop, setShop] = useState(null);
  useEffect(() => { startShop().then(setShop); }, []);
  if (!shop) return <view className="app start"><Logo className="big-logo" /></view>;
  return <ShopProvider app={shop.app} nav={shop.nav}><App /></ShopProvider>;
}

root.render(<Start />);
