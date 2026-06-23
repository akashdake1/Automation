/**
 * Remove all previous test execution records (reports, results, logs).
 * Usage: node scripts/cleanExecutionRecords.js
 */
const path = require('path');
const fsp = require('fs');
const { PATHS } = require('../config/constants');

const ROOT = path.join(__dirname, '..');

const DIRS_TO_REMOVE = [
  PATHS.ALLURE_RESULTS,
  PATHS.ALLURE_REPORT,
  PATHS.PLAYWRIGHT_HTML,
  PATHS.SCREENSHOTS,
  path.join(ROOT, 'allure-results'),
  path.join(ROOT, 'allure-report'),
  path.join(ROOT, 'Allure_Report'),
  path.join(ROOT, 'Playwright_html'),
  path.join(ROOT, 'test-results')
];

const FILES_TO_REMOVE = [
  PATHS.EXECUTION_HTML_REPORT,
  PATHS.ALLURE_EMAIL_REPORT,
  path.join(PATHS.REPORTS, 'allure-report.zip'),
  path.join(PATHS.REPORTS, 'allure-report-lite.zip'),
  path.join(PATHS.REPORTS, 'custom-execution-report.html'),
  path.join(PATHS.REPORTS, 'stakeholder-email-preview.html'),
  path.join(PATHS.REPORTS, 'email-summary.txt'),
  path.join(PATHS.REPORTS, 'test-summary.txt'),
  path.join(PATHS.REPORTS, 'email-error.txt'),
  path.join(PATHS.REPORTS, 'email-blocked.txt'),
  path.join(ROOT, 'test-debug.log')
];

const LOG_FILES = [
  path.join(PATHS.LOGS, 'execution.log'),
  path.join(PATHS.LOGS, 'error.log')
];

function rmDir(dir) {
  if (!fsp.existsSync(dir)) return false;
  fsp.rmSync(dir, { recursive: true, force: true });
  return true;
}

function rmFile(file) {
  if (!fsp.existsSync(file)) return false;
  fsp.unlinkSync(file);
  return true;
}

function ensureDir(dir) {
  if (!fsp.existsSync(dir)) {
    fsp.mkdirSync(dir, { recursive: true });
  }
}

function main() {
  console.log('\nCleaning previous test execution records...\n');
  let removed = 0;

  DIRS_TO_REMOVE.forEach((dir) => {
    if (rmDir(dir)) {
      console.log(`  removed dir:  ${path.relative(ROOT, dir)}`);
      removed += 1;
    }
  });

  FILES_TO_REMOVE.forEach((file) => {
    if (rmFile(file)) {
      console.log(`  removed file: ${path.relative(ROOT, file)}`);
      removed += 1;
    }
  });

  LOG_FILES.forEach((file) => {
    if (fsp.existsSync(file)) {
      fsp.writeFileSync(file, '', 'utf8');
      console.log(`  cleared log:  ${path.relative(ROOT, file)}`);
      removed += 1;
    }
  });

  [
    PATHS.REPORTS,
    PATHS.ALLURE_RESULTS,
    PATHS.LOGS,
    path.join(ROOT, 'test-results')
  ].forEach(ensureDir);

  const keep = path.join(PATHS.REPORTS, '.gitkeep');
  if (!fsp.existsSync(keep)) {
    fsp.writeFileSync(keep, '', 'utf8');
  }

  console.log(`\nDone. ${removed} item(s) cleaned. Run tests for fresh reports.\n`);
}

main();
