const fs = require('fs');
const path = require('path');
const { PATHS } = require('../config/constants');
const AllureResultsParser = require('./allureResultsParser');
const logger = require('./logger');

const OUTPUT_PATH = path.join(PATHS.REPORTS, 'execution-report.html');

class ExecutionHtmlReport {
  static extractId(name) {
    const m = String(name || '').match(/\b((?:TC|REG|SMOKE)[_-]?[A-Z0-9]+(?:[_-][A-Z0-9]+)*)\b/i);
    return m ? m[1].toUpperCase() : 'N/A';
  }

  static statusColor(status) {
    if (status === 'passed' || status === 'flaky') return '#16a34a';
    if (status === 'failed' || status === 'broken') return '#dc2626';
    if (status === 'skipped') return '#ca8a04';
    return '#64748b';
  }

  static buildHtml(summary, tests) {
    const fail = (summary.failed || 0) + (summary.broken || 0);
    const rows = tests.map((test, index) => {
      const color = this.statusColor(test.status);
      return `<tr>
        <td>${index + 1}</td>
        <td style="color:${color};font-weight:700;">${String(test.status).toUpperCase()}${test.flaky ? ' (flaky)' : ''}</td>
        <td>${AllureResultsParser.escapeHtml(this.extractId(test.name))}</td>
        <td>${AllureResultsParser.escapeHtml(test.name)}</td>
        <td>${AllureResultsParser.escapeHtml(test.suite || test.project || '—')}</td>
        <td>${AllureResultsParser.escapeHtml(test.duration || '—')}</td>
        <td>${AllureResultsParser.escapeHtml((test.failureReason || '—').slice(0, 500))}</td>
      </tr>`;
    }).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>Test Execution Report</title>
  <style>
    body { font-family: Segoe UI, Arial, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    .wrap { max-width: 1100px; margin: 0 auto; padding: 28px 20px 40px; }
    h1 { margin: 0 0 6px; font-size: 1.5rem; color: #1e40af; }
    .sub { color: #64748b; margin-bottom: 24px; }
    .metrics { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin-bottom: 24px; }
    .m { background: #fff; border-radius: 8px; padding: 14px; text-align: center; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
    .m .v { font-size: 1.5rem; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; background: #fff; font-size: 13px; }
    th, td { padding: 10px 12px; border: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; color: #475569; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Test Execution Report</h1>
    <p class="sub">Guest Post Links Automation · ${AllureResultsParser.escapeHtml(new Date().toLocaleString())}</p>
    <div class="metrics">
      <div class="m"><div>Total</div><div class="v">${summary.total || 0}</div></div>
      <div class="m"><div style="color:#16a34a">Passed</div><div class="v" style="color:#16a34a">${summary.passed || 0}</div></div>
      <div class="m"><div style="color:#dc2626">Failed</div><div class="v" style="color:#dc2626">${fail}</div></div>
      <div class="m"><div style="color:#ca8a04">Skipped</div><div class="v" style="color:#ca8a04">${summary.skipped || 0}</div></div>
      <div class="m"><div style="color:#d97706">Flaky</div><div class="v" style="color:#d97706">${summary.flaky || 0}</div></div>
      <div class="m"><div style="color:#2563eb">Pass Rate</div><div class="v" style="color:#2563eb">${summary.passRate || 0}%</div></div>
    </div>
    <table>
      <thead>
        <tr><th>#</th><th>Status</th><th>ID</th><th>Test</th><th>Suite</th><th>Duration</th><th>Failure Reason</th></tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="7">No tests</td></tr>'}</tbody>
    </table>
  </div>
</body>
</html>`;
  }

  static generate(options: any = {}) {
    const resultsDir = options.resultsDir || AllureResultsParser.findResultsDir();
    if (!resultsDir) {
      logger.warn('No Allure result files found for execution HTML report.');
      return null;
    }

    const tests = AllureResultsParser.parseResults(resultsDir);
    const summary = AllureResultsParser.buildSummary(tests);
    const html = this.buildHtml(summary, tests);

    fs.mkdirSync(PATHS.REPORTS, { recursive: true });
    fs.writeFileSync(OUTPUT_PATH, html, 'utf8');
    logger.info(`Execution HTML report: ${OUTPUT_PATH}`);

    return { outputPath: OUTPUT_PATH, summary, tests };
  }
}

module.exports = ExecutionHtmlReport;
