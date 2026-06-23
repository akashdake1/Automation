const fs = require('fs');
const path = require('path');
const { PATHS } = require('../../config/constants');

const STATE_FILE = path.join(PATHS.SECURITY, '.security-run-state.json');

class SecurityContext {
  static load() {
    if (!fs.existsSync(STATE_FILE)) {
      return { findings: [], playwrightResults: [], zapAlerts: [] };
    }
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  }

  static save(state) {
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  }

  static appendFinding(finding) {
    const state = SecurityContext.load();
    state.findings.push({ timestamp: new Date().toISOString(), ...finding });
    SecurityContext.save(state);
  }

  static appendPlaywrightResult(result) {
    const state = SecurityContext.load();
    state.playwrightResults.push(result);
    SecurityContext.save(state);
  }

  static setZapAlerts(alerts) {
    const state = SecurityContext.load();
    state.zapAlerts = alerts;
    SecurityContext.save(state);
  }

  static reset() {
    SecurityContext.save({ findings: [], playwrightResults: [], zapAlerts: [] });
  }
}

module.exports = SecurityContext;
