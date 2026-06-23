// @ts-nocheck
const fs = require('fs');
const path = require('path');
const securityConfig = require('../../config/security.config');

class SecurityReportBuilder {
  constructor(outputDir = securityConfig.reports.dir) {
    this.outputDir = outputDir;
    this.findings = [];
    this.playwrightResults = [];
    this.zapAlerts = [];
    this.screenshots = [];
  }

  addFinding(finding) {
    this.findings.push({
      timestamp: new Date().toISOString(),
      ...finding
    });
  }

  addPlaywrightResult(result) {
    this.playwrightResults.push(result);
  }

  setZapAlerts(alerts) {
    this.zapAlerts = alerts;
  }

  addScreenshot(filePath, label) {
    this.screenshots.push({ filePath, label });
  }

  summarizeBySeverity(items, severityKey = 'severity') {
    const summary = { Critical: 0, High: 0, Medium: 0, Low: 0, Informational: 0 };
    for (const item of items) {
      const sev = item[severityKey] || item.riskdesc?.split(' ')[0] || 'Informational';
      const key = summary[sev] !== undefined ? sev : 'Informational';
      summary[key] += 1;
    }
    return summary;
  }

  buildDashboardHtml() {
    const zapSummary = this.summarizeBySeverity(
      this.zapAlerts.map((a) => ({ severity: (a.riskdesc || '').split(' ')[0] || 'Informational' }))
    );
    const customSummary = this.summarizeBySeverity(this.findings);
    const failedTests = this.playwrightResults.filter((r) => r.status !== 'passed');

    const rows = this.findings
      .map(
        (f) =>
          `<tr><td>${f.severity}</td><td>${f.category || ''}</td><td>${f.title || ''}</td><td>${f.message || ''}</td></tr>`
      )
      .join('');

    const zapRows = this.zapAlerts
      .slice(0, 100)
      .map(
        (a) =>
          `<tr><td>${a.riskdesc || a.risk}</td><td>${a.alert}</td><td>${a.url || ''}</td><td>${a.param || ''}</td></tr>`
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"/><title>Security Dashboard</title>
<style>
body{font-family:Segoe UI,Arial,sans-serif;margin:24px;background:#0f172a;color:#e2e8f0}
.card{background:#1e293b;border-radius:12px;padding:20px;margin-bottom:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px}
.metric{font-size:28px;font-weight:700}.crit{color:#f87171}.high{color:#fb923c}.med{color:#fbbf24}.low{color:#60a5fa}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #334155;padding:8px;text-align:left;font-size:13px}
th{background:#334155}h1,h2{color:#f8fafc}
</style></head><body>
<h1>Security Test Dashboard</h1>
<p>Generated: ${new Date().toISOString()}</p>
<div class="grid">
  <div class="card"><div class="metric crit">${zapSummary.Critical + customSummary.Critical}</div>Critical</div>
  <div class="card"><div class="metric high">${zapSummary.High + customSummary.High}</div>High</div>
  <div class="card"><div class="metric med">${zapSummary.Medium + customSummary.Medium}</div>Medium</div>
  <div class="card"><div class="metric low">${zapSummary.Low + customSummary.Low}</div>Low</div>
</div>
<div class="card"><h2>Playwright Security Tests</h2>
<p>Total: ${this.playwrightResults.length} | Failed: ${failedTests.length}</p></div>
<div class="card"><h2>Custom Security Findings</h2>
<table><thead><tr><th>Severity</th><th>Category</th><th>Title</th><th>Message</th></tr></thead><tbody>${rows || '<tr><td colspan="4">None</td></tr>'}</tbody></table></div>
<div class="card"><h2>OWASP ZAP Alerts (top 100)</h2>
<table><thead><tr><th>Risk</th><th>Alert</th><th>URL</th><th>Param</th></tr></thead><tbody>${zapRows || '<tr><td colspan="4">None</td></tr>'}</tbody></table></div>
</body></html>`;
  }

  buildConsolidatedHtml(zapReportPath) {
    const dashboard = this.buildDashboardHtml();
  const zapLink = zapReportPath ? path.basename(zapReportPath) : securityConfig.reports.zapHtml;
    return dashboard.replace(
      '</body>',
      `<div class="card"><h2>Reports</h2><ul>
<li><a href="${zapLink}" style="color:#93c5fd">ZAP HTML Report</a></li>
<li><a href="${securityConfig.reports.zapJson}" style="color:#93c5fd">ZAP JSON Report</a></li>
<li><a href="${securityConfig.reports.zapXml}" style="color:#93c5fd">ZAP XML Report</a></li>
</ul></div></body>`
    );
  }

  writeReports(zapReportPaths: any = {}) {
    fs.mkdirSync(this.outputDir, { recursive: true });
    const dashboardPath = path.join(this.outputDir, securityConfig.reports.dashboard);
    const consolidatedPath = path.join(this.outputDir, securityConfig.reports.html);
    const jsonPath = path.join(this.outputDir, 'security-findings.json');

    fs.writeFileSync(dashboardPath, this.buildDashboardHtml(), 'utf8');
    fs.writeFileSync(
      consolidatedPath,
      this.buildConsolidatedHtml(zapReportPaths.html),
      'utf8'
    );
    fs.writeFileSync(
      jsonPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          findings: this.findings,
          zapAlertCount: this.zapAlerts.length,
          playwrightResults: this.playwrightResults
        },
        null,
        2
      ),
      'utf8'
    );

    return { dashboardPath, consolidatedPath, jsonPath };
  }
}

module.exports = SecurityReportBuilder;
