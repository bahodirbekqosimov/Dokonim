// Settings of the development server and the build.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Letters that our 10 languages do not need are loaded only from the internet.
const NOT_KEPT = /greek|vietnamese|extra-wght/;

/** Writes sw.js with the list of all built files, so the website can work without internet. */
function offlineFiles() {
  return {
    name: 'offline-files',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((name) => !NOT_KEPT.test(name)).map((name) => `/${name}`);
      const ready = readdirSync('public').map((name) => `/${name}`);
      const files = [...new Set(['/index.html', ...built, ...ready])];
      const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 10);
      const source = readFileSync('src/platform/sw.js', 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace("['__FILES__']", JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineFiles()],
  server: {
    // On this computer the website and the API look like one address.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  preview: {
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
});
