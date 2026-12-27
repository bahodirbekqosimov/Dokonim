// Settings of the development server and the build.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // On this computer the website and the API look like one address.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
});
