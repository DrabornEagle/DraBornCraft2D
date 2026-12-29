import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0, rollupOptions: { input: 'index.html' } }, worker: { format: 'es' }, server: { port: 5173 } });
