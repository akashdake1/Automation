const CLI_ENV_KEYS = [
  'BROWSERS',
  'ENABLE_EMAIL_REPORT',
  'SEND_FULL_REPORT_EMAIL',
  'MAIL_TO',
  'MAIL_COMBINED_EMAIL',
  'MAIL_AMRYTT_PLAIN_ONLY',
  'MAIL_ALLOW_TEXT_ONLY_FALLBACK',
  'MAIL_ATTACH_ALLURE',
  'MAIL_ALLURE_ATTACH_ZIP',
  'MAIL_SEND_EXECUTION_REPORT',
  'MAIL_SEND_ALLURE_EMAIL',
  'WORKERS',
  'FULLY_PARALLEL',
  'RETRIES',
  'HEADLESS',
  'GREP_TAG'
];

function loadEnv() {
  const preserved = {};
  for (const key of CLI_ENV_KEYS) {
    if (process.env[key] !== undefined) {
      preserved[key] = process.env[key];
    }
  }

  require('dotenv').config({ override: true });

  for (const [key, value] of Object.entries(preserved)) {
    process.env[key] = value as string;
  }
}

module.exports = { loadEnv, CLI_ENV_KEYS };
