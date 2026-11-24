import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 6003,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:4003',
      '/uploads': 'http://localhost:4003',
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 6003,
    strictPort: true,
  },
});
