import { defineConfig } from '@playwright/test';

/**
 * E2E_BASE_URL і E2E_SERVER дають змогу перевіряти окрему збірку на своєму порту, не чіпаючи dist і 5179:
 *   npx vite build --outDir <тека> --emptyOutDir
 *   E2E_BASE_URL=http://127.0.0.1:5181 E2E_SERVER='python3 -m http.server 5181 --bind 127.0.0.1 --directory <тека>' npx playwright test
 * Другий `vite preview` поруч із першим не запуститься: Vite тримає замок на проєкт, тому тут звичайний сервер файлів.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5179';
const command = process.env.E2E_SERVER ?? 'npx vite preview --port 5179 --strictPort --host 127.0.0.1';

export default defineConfig({
  testDir: 'e2e', timeout: 25_000, workers: 4, reporter: 'line',
  outputDir: process.env.E2E_OUTPUT ?? 'test-results',
  use: { baseURL, channel: 'chrome', locale: 'uk-UA' },
  // Замір відгуку йде сам, після решти (навіть коли щось упало): сусідні тести сповільнили б процесор і зіпсували числа.
  // Один файл без заміру: npx playwright test e2e/02-dodavannia.spec.ts --no-deps
  projects: [
    { name: 'app', testIgnore: [/13-.*\.spec\.ts/, /cloud\//], fullyParallel: true, teardown: 'speed' },
    // Вхід і спільне дерево: сайт із адресою двійника Supabase. Спершу npm run build:cloud
    { name: 'cloud', testMatch: /cloud\/.*\.spec\.ts/, use: { baseURL: 'http://127.0.0.1:5182', actionTimeout: 8000 }, expect: { timeout: 10_000 }, fullyParallel: true },
    { name: 'speed', testMatch: /13-.*\.spec\.ts/, fullyParallel: false, workers: 1 },
  ],
  webServer: [
    { command, url: baseURL, reuseExistingServer: true },
    { command: 'node e2e/cloud/server.mjs 5193', url: 'http://127.0.0.1:5193/health', reuseExistingServer: true },
    { command: 'python3 -m http.server 5182 --bind 127.0.0.1 --directory dist-cloud', url: 'http://127.0.0.1:5182', reuseExistingServer: true, stderr: 'ignore' },
  ],
});
