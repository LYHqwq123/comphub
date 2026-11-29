import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so static builds deploy cleanly on GitHub Pages subpaths,
// Cloudflare Pages, EdgeOne Pages, or any custom domain root.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
});
