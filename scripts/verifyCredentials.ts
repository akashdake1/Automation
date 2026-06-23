/**
 * Verifies valid user credentials load correctly (no secrets printed).
 * Exit 0 = OK, 1 = mismatch
 */
const Credentials = require('../utils/credentials');

const EXPECTED_EMAIL = process.env.LOGIN_USERNAME || process.env.USERNAME || '';
const EXPECTED_PASSWORD_LENGTH = 10;

const user = Credentials.getValidUser();
const emailOk = !EXPECTED_EMAIL || user.username === EXPECTED_EMAIL;
const passwordOk = user.password && user.password.length === EXPECTED_PASSWORD_LENGTH;

if (emailOk && passwordOk) {
  console.log('Credentials check: PASS');
  console.log(`  Email loaded: yes (${user.username.length} chars)`);
  console.log(`  Password loaded: yes (${user.password.length} chars)`);
  process.exit(0);
}

console.log('Credentials check: FAIL');
if (!emailOk) {
  console.log(`  Email mismatch (got ${user.username?.length || 0} chars, expected ${EXPECTED_EMAIL.length})`);
  console.log('  Tip: On Windows use LOGIN_USERNAME in .env (OS USERNAME overrides USERNAME)');
}
if (!passwordOk) {
  console.log('  Password missing or unexpected length');
}
process.exit(1);
