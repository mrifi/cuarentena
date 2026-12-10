import { defineConfig } from '@playwright/test';

// Los tests arrancan el build de producción (vite preview) y lo abren en Chrome sin GPU (SwiftShader).
// En local puedes usar tu Chrome con CHROME_PATH=/ruta/a/chrome.
// Con BASE_URL=https://cuarentena.pages.dev se prueba la versión publicada (sin arrancar servidor).
const BASE = process.env.BASE_URL;
export default defineConfig({
  testDir: 'tests',
  timeout: 240_000,
  expect: { timeout: 60_000 },
  retries: process.env.CI ? 1 : 0,
  // en GitHub, sin GPU, dos navegadores a la vez se quitan CPU y el juego va a 1-2 FPS
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE || 'http://localhost:4173',
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    launchOptions: {
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: BASE ? undefined : {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
