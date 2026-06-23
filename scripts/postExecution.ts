const AllureHelper = require('../utils/allureHelper');
const AllureEmailReport = require('../utils/allureEmailReport');
const ExecutionHtmlReport = require('../utils/executionHtmlReport');
const EmailSender = require('../utils/emailSender');
const logger = require('../utils/logger');
const fs = require('fs');
const path = require('path');
const { loadEnv } = require('../config/loadEnv');
const { PATHS } = require('../config/constants');
loadEnv();

let postExecutionRunning = false;

async function sendReportEmail(reportData) {
  const executionPath = path.join(PATHS.REPORTS, 'execution-report.html');
  const allurePath = PATHS.ALLURE_EMAIL_REPORT;
  const recipients = EmailSender.parseRecipients();

  if (!fs.existsSync(executionPath) || !fs.existsSync(allurePath)) {
    logger.warn('Email skipped — execution or Allure HTML report missing.');
    console.warn('\nReports missing — email not sent. Run tests first.\n');
    return;
  }

  logger.info(`Sending report email to: ${recipients.join(', ')}`);
  logger.info(
    `Report files — execution HTML: ${fs.existsSync(executionPath)} | allure HTML: ${fs.existsSync(allurePath)}`
  );

  await EmailSender.sendCombinedTestEmail({
    summary: reportData.summary,
    tests: reportData.tests,
    executionPath,
    allurePath,
    includeAllure: true,
    subject: reportData.subject
  });

  console.log('\n========== REPORT EMAIL SENT ==========');
  console.log('Recipients:', recipients.join(', '));
  console.log('Attachments: execution-report.html, allure-report.html');
  console.log('Check: reports/email-delivery-log.txt');
  console.log('=======================================\n');
}

/**
 * Runs after every Playwright test run (globalTeardown + email reporter).
 * Generates execution HTML + Allure HTML; emails those two reports only.
 */
async function runPostExecution() {
  if (postExecutionRunning) {
    logger.info('Post-execution already running — skip duplicate.');
    return;
  }
  postExecutionRunning = true;

  try {
    logger.info('====== Post Execution Started ======');
    await new Promise((resolve) => setTimeout(resolve, 2000));

    const hasResults = AllureHelper.hasAllureResults();
    logger.info(`Allure results available: ${hasResults}`);

    let reportData = null;

    if (hasResults) {
      await AllureHelper.generateAllureReport();
      AllureEmailReport.generate();
      reportData = ExecutionHtmlReport.generate();
      logger.info('Reports ready: execution-report.html + allure-email-report.html');
    }

    if (!reportData) {
      reportData = ExecutionHtmlReport.generate();
    }

    if (!reportData) {
      logger.warn('No Allure result files — reports not generated.');
    } else {
      logger.info(`Report summary: ${JSON.stringify(reportData.summary)}`);
    }

    const enableEmail = process.env.ENABLE_EMAIL_REPORT === 'true';
    const sendFullReports = process.env.SEND_FULL_REPORT_EMAIL === 'true';

    if (!enableEmail) {
      logger.info('Email skipped — ENABLE_EMAIL_REPORT=false. Reports saved locally only.');
      return;
    }

    if (!sendFullReports) {
      logger.info(
        'Email skipped — SEND_FULL_REPORT_EMAIL=false. Use npm run report:email to send manually.'
      );
      return;
    }

    if (!EmailSender.isEmailConfigured()) {
      const status = EmailSender.getConfigurationStatus();
      const blockedPath = path.join(process.cwd(), 'reports', 'email-blocked.txt');
      fs.writeFileSync(
        blockedPath,
        `${new Date().toISOString()}\n${status.reason}\n`,
        'utf8'
      );
      logger.error(`Email skipped: ${status.reason}`);
      console.error('\n========== EMAIL NOT SENT ==========\n', status.reason, '\n');
      return;
    }

    if (!reportData) {
      logger.warn('Email skipped — no report data available.');
      return;
    }

    try {
      const fail = (reportData.summary.failed || 0) + (reportData.summary.broken || 0);
      const status = fail === 0 ? 'PASSED' : 'FAILED';
      reportData.subject =
        reportData.subject ||
        `[Test Results ${status}] ${reportData.summary.passed ?? 0}/${reportData.summary.total ?? 0} passed — Guest Post Links`;

      await sendReportEmail(reportData);
    } catch (err) {
      logger.error(`Email failed: ${err.message}`);
      console.error('\n========== EMAIL FAILED ==========\n', err.message, '\n');
      console.error(EmailSender.formatSmtpHelp(err));
    }

    logger.info('====== Post Execution Completed ======');
  } finally {
    postExecutionRunning = false;
  }
}

module.exports = { runPostExecution };

if (require.main === module) {
  runPostExecution()
    .then(() => process.exit(0))
    .catch((error) => {
      logger.error(`Post-execution error: ${error.message}`);
      console.error(error);
      process.exit(1);
    });
}
