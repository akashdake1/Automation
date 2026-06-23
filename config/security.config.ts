require('dotenv').config({ override: true });
const envConfig = require('./env.config');
const { PATHS } = require('./constants');

const securityConfig = {
  enabled: process.env.SECURITY_TESTS_ENABLED !== 'false',
  zap: {
    apiUrl: process.env.ZAP_API_URL || 'http://127.0.0.1:8090',
    proxy: process.env.ZAP_PROXY || 'http://127.0.0.1:8080',
    apiKey: process.env.ZAP_API_KEY || '',
    autoStart: process.env.ZAP_AUTO_START === 'true',
    autoStop: process.env.ZAP_AUTO_STOP !== 'false',
    dockerImage:
      process.env.ZAP_DOCKER_IMAGE || 'ghcr.io/zaproxy/zaproxy:stable',
    zapPath: process.env.ZAP_PATH || '',
    spiderMaxDurationMs: parseInt(process.env.ZAP_SPIDER_MAX_MS, 10) || 120000,
    activeScanMaxDurationMs:
      parseInt(process.env.ZAP_ACTIVE_SCAN_MAX_MS, 10) || 300000,
    runActiveScanAfterAuth: process.env.ZAP_ACTIVE_SCAN !== 'false',
    failOnRisk: (process.env.ZAP_FAIL_ON_RISK || 'High,Critical')
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean)
  },
  baseURL: envConfig.baseURL,
  loginUrl: envConfig.loginUrl,
  timeout: parseInt(process.env.SECURITY_TIMEOUT, 10) || 120000,
  browsers: (process.env.SECURITY_BROWSERS || process.env.BROWSERS || 'chromium')
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean),
  workers:
    process.env.SECURITY_WORKERS !== undefined
      ? parseInt(process.env.SECURITY_WORKERS, 10)
      : 2,
  parallel: process.env.SECURITY_PARALLEL !== 'false',
  lowPrivilegeUser: {
    username:
      process.env.SECURITY_LOW_USER ||
      process.env.LOGIN_LOW_USERNAME ||
      '',
    password:
      process.env.SECURITY_LOW_PASSWORD ||
      process.env.LOGIN_LOW_PASSWORD ||
      ''
  },
  protectedRoutes: [
    '/roles',
    '/users',
    '/gpl/publishers',
    '/dashboard',
    '/settings',
    '/profile'
  ],
  requiredHeaders: {
    'content-security-policy': { required: false, severity: 'Medium' },
    'strict-transport-security': { required: false, severity: 'Medium' },
    'x-frame-options': { required: false, severity: 'Medium' },
    'x-content-type-options': { required: true, severity: 'High' },
    'referrer-policy': { required: false, severity: 'Low' }
  },
  cookieRules: {
    sessionNamePatterns: [/session/i, /token/i, /auth/i, /jwt/i, /sid/i],
    requireSecure: false,
    requireHttpOnly: true,
    requireSameSite: false
  },
  rateLimit: {
    attempts: parseInt(process.env.SECURITY_RATE_LIMIT_ATTEMPTS, 10) || 10,
    windowMs: parseInt(process.env.SECURITY_RATE_LIMIT_WINDOW_MS, 10) || 60000
  },
  reports: {
    dir: process.env.SECURITY_REPORT_DIR || PATHS.SECURITY,
    html: 'security-consolidated-report.html',
    zapHtml: 'zap-report.html',
    zapXml: 'zap-report.xml',
    zapJson: 'zap-report.json',
    dashboard: 'security-dashboard.html'
  }
};

module.exports = securityConfig;
