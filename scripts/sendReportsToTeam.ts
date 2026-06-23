/**
 * Send execution + Allure HTML reports to all MAIL_TO addresses.
 * Usage: npm run email:send-team
 */
const { loadEnv } = require('../config/loadEnv');
loadEnv();

const path = require('path');
const fs = require('fs');
const AllureHelper = require('../utils/allureHelper');
const AllureEmailReport = require('../utils/allureEmailReport');
const ExecutionHtmlReport = require('../utils/executionHtmlReport');
const EmailSender = require('../utils/emailSender');
const { PATHS } = require('../config/constants');

(async () => {
  console.log('\n--- Email team send ---');
  console.log('Recipients:', EmailSender.parseRecipients().join(', '));

  await EmailSender.verifyConnection();
  console.log('SMTP: OK\n');

  if (AllureHelper.hasAllureResults()) {
    await AllureHelper.generateAllureReport();
    AllureEmailReport.generate();
  }

  const reportData = ExecutionHtmlReport.generate();
  if (!reportData) {
    console.error('No report data. Run: npx playwright test');
    process.exit(1);
  }

  const executionPath = path.join(PATHS.REPORTS, 'execution-report.html');
  const allurePath = PATHS.ALLURE_EMAIL_REPORT;

  if (!fs.existsSync(executionPath) || !fs.existsSync(allurePath)) {
    console.error('Execution or Allure HTML report not found. Run tests first.');
    process.exit(1);
  }

  await EmailSender.sendReportsToTeam({
    summary: reportData.summary,
    tests: reportData.tests,
    executionPath,
    allurePath,
    includeAllure: true
  });

  console.log('Done. Attachments: execution-report.html + allure-report.html\n');
})().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
