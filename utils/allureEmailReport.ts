const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { PATHS } = require('../config/constants');
const logger = require('./logger');

const REPORT_DIR = PATHS.ALLURE_REPORT;
const EMAIL_HTML = path.join(PATHS.REPORTS, 'allure-email-report.html');
const LITE_ZIP = path.join(PATHS.REPORTS, 'allure-report-lite.zip');

class AllureEmailReport {
  static escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  static loadJson(filePath) {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  static flattenSuites(node, rows = [], suitePath = '') {
    if (!node) return rows;

    const name = node.name || '';
    const pathParts = suitePath ? `${suitePath} › ${name}` : name;

    if (node.status) {
      rows.push({
        name: node.name,
        suite: suitePath,
        status: (node.status || 'unknown').toLowerCase(),
        durationMs: node.time?.duration || 0,
        flaky: Boolean(node.flaky),
        parameters: (node.parameters || []).join(', '),
        tags: (node.tags || []).join(', '),
        uid: node.uid
      });
    }

    (node.children || []).forEach((child) => this.flattenSuites(child, rows, pathParts));
    return rows;
  }

  static enrichWithTestCaseDetails(rows, reportDir) {
    const casesDir = path.join(reportDir, 'data', 'test-cases');
    if (!fs.existsSync(casesDir)) return rows;

    return rows.map((row) => {
      const caseFile = path.join(casesDir, `${row.uid}.json`);
      if (!fs.existsSync(caseFile)) return { ...row, failureReason: '', testCaseId: this.extractId(row.name) };

      try {
        const detail = JSON.parse(fs.readFileSync(caseFile, 'utf8'));
        const reason = detail.statusDetails?.message
          || detail.statusMessage
          || '';
        return {
          ...row,
          testCaseId: this.extractId(row.name),
          failureReason: reason,
          fullName: detail.fullName || row.name
        };
      } catch {
        return { ...row, testCaseId: this.extractId(row.name), failureReason: '' };
      }
    });
  }

  static extractId(name) {
    const m = String(name || '').match(/\b((?:TC|REG|SMOKE)[_-]?[A-Z0-9]+(?:[_-][A-Z0-9]+)*)\b/i);
    return m ? m[1].toUpperCase() : 'N/A';
  }

  static formatDuration(ms) {
    if (!ms || ms < 1000) return `${ms || 0} ms`;
    const sec = Math.round(ms / 1000);
    return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`;
  }

  static buildHtml(summary, tests) {
    const stat = summary?.statistic || {};
    const passRate = stat.total ? Math.round((stat.passed / stat.total) * 100) : 0;

    const rows = tests.map((t, i) => {
      const color = t.status === 'passed' ? '#16a34a'
        : t.status === 'failed' || t.status === 'broken' ? '#dc2626'
          : t.status === 'skipped' ? '#ca8a04' : '#64748b';
      return `<tr>
        <td>${i + 1}</td>
        <td style="color:${color};font-weight:700;">${t.status.toUpperCase()}${t.flaky ? ' (flaky)' : ''}</td>
        <td>${this.escapeHtml(t.testCaseId)}</td>
        <td>${this.escapeHtml(t.name)}</td>
        <td>${this.escapeHtml(t.suite)}</td>
        <td>${this.formatDuration(t.durationMs)}</td>
        <td>${this.escapeHtml(t.failureReason || '—')}</td>
      </tr>`;
    }).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>Allure Report — Email View</title>
  <style>
    body { font-family: Segoe UI, Arial, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    .wrap { max-width: 1100px; margin: 0 auto; padding: 28px 20px 40px; }
    h1 { margin: 0 0 6px; font-size: 1.5rem; }
    .sub { color: #64748b; margin-bottom: 24px; }
    .metrics { display: grid; grid-template-columns: repeat(5,1fr); gap: 10px; margin-bottom: 24px; }
    .m { background: #fff; border-radius: 8px; padding: 14px; text-align: center; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
    .m .v { font-size: 1.5rem; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; background: #fff; font-size: 13px; }
    th, td { padding: 10px 12px; border: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; color: #475569; }
    .note { background: #eff6ff; border: 1px solid #bfdbfe; padding: 14px; border-radius: 8px; margin-bottom: 20px; font-size: 14px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Allure Test Execution Report</h1>
    <p class="sub">Email-safe summary · Generated ${this.escapeHtml(new Date().toLocaleString())}</p>
    <div class="note">
      Open the attached <strong>allure-report.html</strong> in a browser for the full test breakdown.
      For interactive charts locally, run <code>npm run allure:open</code>.
    </div>
    <div class="metrics">
      <div class="m"><div>Total</div><div class="v">${stat.total || 0}</div></div>
      <div class="m"><div style="color:#16a34a">Passed</div><div class="v" style="color:#16a34a">${stat.passed || 0}</div></div>
      <div class="m"><div style="color:#dc2626">Failed</div><div class="v" style="color:#dc2626">${(stat.failed || 0) + (stat.broken || 0)}</div></div>
      <div class="m"><div style="color:#ca8a04">Skipped</div><div class="v" style="color:#ca8a04">${stat.skipped || 0}</div></div>
      <div class="m"><div style="color:#2563eb">Pass Rate</div><div class="v" style="color:#2563eb">${passRate}%</div></div>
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

  static generate(reportDir = REPORT_DIR) {
    if (!fs.existsSync(reportDir)) {
      logger.warn(`Allure report dir missing: ${reportDir}`);
      return null;
    }

    const summary = this.loadJson(path.join(reportDir, 'widgets', 'summary.json'));
    const suites = this.loadJson(path.join(reportDir, 'data', 'suites.json'));
    let tests = [];

    if (suites?.children) {
      suites.children.forEach((child) => {
        tests = tests.concat(this.flattenSuites(child));
      });
    }

    tests = this.enrichWithTestCaseDetails(tests, reportDir);
    const html = this.buildHtml(summary, tests);

    fs.mkdirSync(path.dirname(EMAIL_HTML), { recursive: true });
    fs.writeFileSync(EMAIL_HTML, html, 'utf8');
    logger.info(`Allure email-safe HTML: ${EMAIL_HTML}`);

    return { outputPath: EMAIL_HTML, summary, tests, testCount: tests.length };
  }

  /**
   * Zip JSON data only (no assets/*.js) — less likely to be blocked by Gmail.
   */
  static zipLiteReport(reportDir = REPORT_DIR, outputPath = LITE_ZIP) {
    return new Promise((resolve, reject) => {
      if (!fs.existsSync(reportDir)) {
        resolve(null);
        return;
      }

      const output = fs.createWriteStream(outputPath);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => {
        logger.info(`Allure lite zip: ${outputPath} (${archive.pointer()} bytes)`);
        resolve(outputPath);
      });

      archive.on('error', reject);
      archive.pipe(output);

      const addDirFiltered = (dir, archivePath) => {
        if (!fs.existsSync(dir)) return;
        fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
          const full = path.join(dir, entry.name);
          const rel = archivePath ? `${archivePath}/${entry.name}` : entry.name;

          if (entry.name === 'assets') return;
          if (entry.isDirectory()) addDirFiltered(full, rel);
          else if (/\.(json|csv|html|txt)$/i.test(entry.name)) archive.file(full, { name: rel });
        });
      };

      if (fs.existsSync(EMAIL_HTML)) {
        archive.file(EMAIL_HTML, { name: 'allure-email-report.html' });
      }

      archive.append(
        'Open allure-email-report.html in a browser.\r\n'
        + 'For full UI with graphs, run: npm run allure:open\r\n',
        { name: 'README.txt' }
      );

      ['data', 'widgets', 'history', 'export'].forEach((sub) => {
        addDirFiltered(path.join(reportDir, sub), sub);
      });

      archive.finalize();
    });
  }
}

module.exports = AllureEmailReport;
