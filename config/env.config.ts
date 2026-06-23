const { loadEnv } = require('./loadEnv');
loadEnv();

function parseBaseUrl(rawUrl) {
  const url = new URL(rawUrl || 'https://stagingtool.guestpostlinks.dev/login');
  const loginPath = url.pathname && url.pathname !== '/' ? url.pathname : '/login';
  return {
    origin: url.origin,
    loginUrl: `${url.origin}${loginPath}`
  };
}

const base = parseBaseUrl(process.env.BASE_URL);

const config = {
  baseURL: base.origin,
  loginUrl: base.loginUrl,
  username:
    process.env.LOGIN_USERNAME ||
    process.env.LOGIN_EMAIL ||
    process.env.USERNAME,
  password:
    process.env.LOGIN_PASSWORD ||
    process.env.PASSWORD,
  headless: process.env.HEADLESS !== 'false',
  browsers: (process.env.BROWSERS || 'chromium')
    .split(',')
    .map((b) => b.trim().toLowerCase())
    .filter(Boolean),

  fullyParallel: process.env.FULLY_PARALLEL !== 'false',

  mailHost: process.env.MAIL_HOST,
  mailPort: process.env.MAIL_PORT,
  mailUser: process.env.MAIL_USER,
  mailPass: process.env.MAIL_PASS,
  mailTo: process.env.MAIL_TO,

  timeout: parseInt(process.env.TIMEOUT, 10) || 60000,
  actionTimeout: parseInt(process.env.ACTION_TIMEOUT, 10) || 10000,
  navigationTimeout: parseInt(process.env.NAVIGATION_TIMEOUT, 10) || 30000,
  retries: parseInt(process.env.RETRIES, 10) ?? 1,
  workers: parseInt(process.env.WORKERS, 10) || 4,
  fastBulkEditMode: process.env.FAST_BULK_EDIT_MODE !== 'false',
  bulkEditAuditEnabled: process.env.BULK_EDIT_AUDIT_ENABLED === 'true',
  bulkEditDirectNav: process.env.BULK_EDIT_DIRECT_NAV !== 'false',
  bulkEditPersistenceReloads: Number.isFinite(parseInt(process.env.BULK_EDIT_PERSISTENCE_RELOADS, 10))
    ? parseInt(process.env.BULK_EDIT_PERSISTENCE_RELOADS, 10)
    : 0,
  bulkEditTestTimeout: parseInt(process.env.BULK_EDIT_TEST_TIMEOUT, 10) || 240_000,
  bulkEditDisableReason:
    process.env.BULK_EDIT_DISABLE_REASON || 'Automated regression test — status disabled',
  bulkEditBlacklistReason:
    process.env.BULK_EDIT_BLACKLIST_REASON || 'Automated regression test — blacklisted update',

  logLevel: process.env.LOG_LEVEL || 'info',
  logFile: process.env.LOG_FILE || 'logs/execution.log',

  grepTag: process.env.GREP_TAG || '',
  enableEmailReport: process.env.ENABLE_EMAIL_REPORT === 'true'
};

module.exports = config;
