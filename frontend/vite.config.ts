import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type ProxyOptions } from 'vite';

const DEFAULT_BACKEND_PORT = 4003;

function backend_port(): number {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../backend/.env');
  if (!existsSync(file)) return DEFAULT_BACKEND_PORT;
  const match = readFileSync(file, 'utf8').match(/^\s*PORT\s*=\s*(\d+)\s*$/m);
  return match ? Number(match[1]) : DEFAULT_BACKEND_PORT;
}

const port = backend_port();
const target = `http://127.0.0.1:${port}`;

const proxy_options: ProxyOptions = {
  target,
  configure: (proxy) => {
    proxy.on('error', (_err, _req, res) => {
      if (!('writeHead' in res) || res.headersSent) return;
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: { code: 'backend_unreachable', message: `the backend is not reachable on port ${port}, make sure it is running` },
        }),
      );
    });
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 6003,
    strictPort: true,
    proxy: {
      '/api': proxy_options,
      '/uploads': proxy_options,
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 6003,
    strictPort: true,
  },
});
