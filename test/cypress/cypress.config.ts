import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: `http://127.0.0.1:${process.env.FIXTURES_PORT || 4328}`,
    specPattern: 'test/cypress/e2e/**/*.cy.ts',
    supportFile: 'test/cypress/support.ts',
    fixturesFolder: 'test/site/public/trackers',
    video: false,
    screenshotOnRunFailure: false,
  },
});
