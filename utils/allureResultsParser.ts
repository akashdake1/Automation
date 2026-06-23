const fs = require('fs');
const path = require('path');
const { PATHS } = require('../config/constants');
const logger = require('./logger');

const RESULT_DIRS = [
  PATHS.ALLURE_RESULTS,
  path.join(process.cwd(), 'allure-results')
];

const STATUS_ORDER = { failed: 0, broken: 1, flaky: 2, skipped: 3, unknown: 4, passed: 5 };

/** Parses Allure *-result.json files into summary + test rows for reports and email. */
class AllureResultsParser {
  static findResultsDir() {
    for (const dir of RESULT_DIRS) {
      if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith('-result.json'))) {
        return dir;
      }
    }
    return null;
  }

  static getLabel(labels, name) {
    const hit = (labels || []).find((l) => l.name === name);
    return hit?.value || '';
  }

  static extractFailureDetails(result) {
    const details = result?.statusDetails || {};
    const parts = [];

    if (details.message) {
      parts.push(details.message.trim());
    }
    if (details.actual || details.expected) {
      parts.push(`Expected: ${details.expected || '—'}\nActual: ${details.actual || '—'}`);
    }

    const failedStep = (result?.steps || []).find(
      (s) => s.status === 'failed' || s.status === 'broken'
    );
    if (failedStep?.statusDetails?.message && !parts.includes(failedStep.statusDetails.message)) {
      parts.push(`Step "${failedStep.name}": ${failedStep.statusDetails.message}`);
    }

    if (!parts.length && details.trace) {
      const firstLine = details.trace.split('\n').find((l) => l.trim()) || '';
      if (firstLine) parts.push(firstLine);
    }

    return {
      reason: parts.join('\n\n') || (result?.status === 'skipped' ? 'Test skipped' : ''),
      trace: details.trace || failedStep?.statusDetails?.trace || ''
    };
  }

  static isFlakyRun(runs, final) {
    if (final?.flaky === true) return true;
    const labels = final?.labels || [];
    if (labels.some((l) => /flaky/i.test(l.name) || /flaky/i.test(l.value))) return true;

    const finalOk = final?.status === 'passed';
    const hadFail = runs.some((r) => ['failed', 'broken'].includes((r.status || '').toLowerCase()));
    return finalOk && hadFail && runs.length > 1;
  }

  static parseResults(resultsDir) {
    const files = fs.readdirSync(resultsDir).filter((f) => f.endsWith('-result.json'));
    const groups = new Map();

    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf8'));
        const project = (data.parameters || []).find((p) => p.name === 'Project')?.value || 'default';
        const key = `${data.historyId || data.fullName || data.name}::${project}`;

        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(data);
      } catch (err) {
        logger.warn(`Skipped invalid result file ${file}: ${err.message}`);
      }
    }

    return Array.from(groups.values()).map((runs) => {
      runs.sort((a, b) => (a.start || 0) - (b.start || 0));
      const final = runs[runs.length - 1];
      const rawStatus = (final.status || 'unknown').toLowerCase();
      const flaky = this.isFlakyRun(runs, final);
      const displayStatus = flaky && rawStatus === 'passed' ? 'flaky' : rawStatus;

      const failedRun = [...runs]
        .reverse()
        .find((r) => ['failed', 'broken'].includes((r.status || '').toLowerCase()));
      const errorSource = ['failed', 'broken'].includes(rawStatus) ? final : failedRun;
      const { reason, trace } = this.extractFailureDetails(errorSource || final);

      const durationMs = final.stop && final.start ? final.stop - final.start : 0;
      const suite = this.getLabel(final.labels, 'parentSuite')
        || this.getLabel(final.labels, 'suite')
        || '';
      const tags = (final.labels || [])
        .filter((l) => l.name === 'tag')
        .map((l) => l.value)
        .join(', ');

      return {
        name: final.name || 'Unknown',
        fullName: final.fullName || final.name,
        status: displayStatus,
        rawStatus,
        flaky,
        retries: Math.max(0, runs.length - 1),
        durationMs,
        duration: this.formatDuration(durationMs),
        project: (final.parameters || []).find((p) => p.name === 'Project')?.value || 'N/A',
        suite,
        tags,
        failureReason: reason,
        failureTrace: trace,
        error: reason
      };
    }).sort((a, b) => {
      const oa = STATUS_ORDER[a.status] ?? 99;
      const ob = STATUS_ORDER[b.status] ?? 99;
      if (oa !== ob) return oa - ob;
      return a.name.localeCompare(b.name);
    });
  }

  static formatDuration(ms) {
    if (!ms || ms < 1000) return `${ms || 0} ms`;
    const sec = Math.round(ms / 1000);
    if (sec < 60) return `${sec}s`;
    return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  }

  static buildSummary(tests) {
    const summary: any = {
      total: tests.length,
      passed: 0,
      failed: 0,
      broken: 0,
      skipped: 0,
      flaky: 0,
      unknown: 0,
      passRate: 0
    };

    tests.forEach((t) => {
      if (t.status === 'flaky') {
        summary.flaky += 1;
        summary.passed += 1;
      } else if (summary[t.status] !== undefined) {
        summary[t.status] += 1;
      } else {
        summary.unknown += 1;
      }
    });

    summary.passRate = summary.total
      ? Math.round((summary.passed / summary.total) * 100)
      : 0;

    return summary;
  }

  static escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

module.exports = AllureResultsParser;
