import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // Same origin as the API, so the session cookie just works.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
