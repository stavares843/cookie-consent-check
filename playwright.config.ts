import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.FIXTURES_PORT || 4327);

export default defineConfig({
  testDir: 'test',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  webServer: {
    command: 'node test/site/server.js',
    url: `http://127.0.0.1:${PORT}/`,
    env: { PORT: String(PORT) },
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: 'chromium',
      // No hostname resolves, so a request or socket that slips past the routes still reaches no real host.
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] } },
    },
  ],
});
