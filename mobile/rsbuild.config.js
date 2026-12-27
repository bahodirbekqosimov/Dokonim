// Builds the pages of the Android app into one file that the Lynx engine reads.
import { fileURLToPath } from 'node:url';
import { pluginReactLynx } from '@lynx-js/react-rsbuild-plugin';
import { defineConfig } from '@rsbuild/core';

/** Full address of a folder that is written from this file. */
const folder = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  source: { entry: { main: './src/index.jsx' } },
  resolve: {
    // The same rules, texts and calculations as on the website.
    alias: { core: folder('../frontend/src/core') },
  },
  output: {
    // Straight into the Android project, so the pages are always inside the APK.
    distPath: { root: folder('./android/app/src/main/assets') },
    cleanDistPath: false,
  },
  // Texts, colours and sizes of a block are used by everything inside it, as on the website.
  plugins: [pluginReactLynx({ engineVersion: '4.3', enableCSSInheritance: true })],
});
