const fs = require('fs');
const path = require('path');
const { defineConfig, devices } = require('@playwright/test');
const securityConfig = require('./config/security.config');
const { PATHS } = require('./config/constants');

const tunnelStatePath = path.join(__dirname, 'playwright', '.auth', 'devtunnel.json');
const tunnelStorageState = fs.existsSync(tunnelStatePath) ? tunnelStatePath : undefined;

const browserProjects = {
  chromium: { name: 'security-chromium', use: { ...devices['Desktop Chrome'] } },
  firefox: { name: 'security-firefox', use: { ...devices['Desktop Firefox'] } },
  webkit: { name: 'security-webkit', use: { ...devices['Desktop Safari'] } }
};

const activeProjects = securityConfig.browsers
  .filter((browser) => browserProjects[browser])
  .map((browser) => browserProjects[browser]);

const useProxy =
  process.env.SECURITY_ZAP_ENABLED !== 'false' &&
  process.env.SECURITY_USE_ZAP_PROXY !== 'false';

module.exports = defineConfig({
  testDir: './tests/security',
  globalSetup: require.resolve('./global-security-setup'),
  globalTeardown: require.resolve('./global-security-teardown'),
  maxFailures: 0,
  timeout: securityConfig.timeout,
  expect: { timeout: 20000 },
  retries: process.env.CI === 'true' ? 1 : 0,
  fullyParallel: securityConfig.parallel,
  workers: securityConfig.workers,
  forbidOnly: !!process.env.CI,
  grep: /@security/,
  reporter: [
    ['list'],
    ['html', { outputFolder: PATHS.SECURITY, open: 'never' }],
    ['json', { outputFile: `${PATHS.SECURITY}/playwright-security-results.json` }],
    ['allure-playwright', { outputFolder: PATHS.ALLURE_RESULTS }]
  ],
  use: {
    baseURL: securityConfig.baseURL,
    storageState: tunnelStorageState,
    headless: process.env.HEADLESS !== 'false',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 20000,
    navigationTimeout: 60000,
    ignoreHTTPSErrors: true,
    ...(useProxy
      ? {
          proxy: {
            server: securityConfig.zap.proxy
          }
        }
      : {})
  },
  projects: activeProjects.length > 0 ? activeProjects : [browserProjects.chromium],
  outputDir: 'test-results/security'
});
