/**
 * Framework-wide constants and directory paths.
 */
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

module.exports = {
  ROOT_DIR,
  PATHS: {
    TEST_DATA: path.join(ROOT_DIR, 'test-data'),
    REPORTS: path.join(ROOT_DIR, 'reports'),
    ALLURE_RESULTS: path.join(ROOT_DIR, 'reports', 'allure-results'),
    ALLURE_REPORT: path.join(ROOT_DIR, 'reports', 'allure-report'),
    PLAYWRIGHT_HTML: path.join(ROOT_DIR, 'reports', 'playwright-html'),
    LOGS: path.join(ROOT_DIR, 'logs'),
    SCREENSHOTS: path.join(ROOT_DIR, 'reports', 'screenshots'),
    EXECUTION_HTML_REPORT: path.join(ROOT_DIR, 'reports', 'execution-report.html'),
    ALLURE_EMAIL_REPORT: path.join(ROOT_DIR, 'reports', 'allure-email-report.html'),
    SECURITY: path.join(ROOT_DIR, 'reports', 'security'),
    SECURITY_SCREENSHOTS: path.join(ROOT_DIR, 'reports', 'security', 'screenshots')
  },
  TAGS: {
    SMOKE: '@smoke',
    REGRESSION: '@regression',
    SECURITY: '@security'
  },
  FILES: {
    LOGIN_SCENARIOS: 'login-scenarios.json',
    USERS: 'users.json',
    PUBLISHERS_WEBSITE: 'publishers-website.json'
  },
  ENV: {
    LOGIN_USERNAME: 'LOGIN_USERNAME',
    LOGIN_PASSWORD: 'LOGIN_PASSWORD'
  }
};
