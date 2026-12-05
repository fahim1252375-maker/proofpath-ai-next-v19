import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 4174, strictPort: true, proxy: { '/api': { target: process.env.PROOFPATH_API_PROXY ?? 'http://127.0.0.1:3001', configure(proxy) { proxy.on('proxyReq', (proxyReq, req) => { if (req.headers.host) proxyReq.setHeader('x-forwarded-host', req.headers.host); }); } } } },
});
