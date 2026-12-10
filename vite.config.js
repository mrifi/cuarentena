import { defineConfig } from 'vite';

// base relativa: el juego funciona igual en la raíz de un dominio que en una subcarpeta.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: { manualChunks: { three: ['three'] } },
    },
  },
  server: { host: true },
});
