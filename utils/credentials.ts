const config = require('../config/env.config');
const DataReader = require('./dataReader');
const { PATHS, FILES } = require('../config/constants');
const path = require('path');

/**
 * Resolves credentials from environment variables first, then external JSON.
 * Never hardcode secrets in test files — use this helper.
 */
class Credentials {
  static getFromEnv() {
    return {
      username: config.username,
      password: config.password
    };
  }

  static getValidUser() {
    const fromEnv = this.getFromEnv();
    if (fromEnv.username && fromEnv.password) {
      return fromEnv;
    }

    const users = DataReader.getTestData(
      path.join(PATHS.TEST_DATA, FILES.USERS)
    );
    const user = users.loginUser || users.validUser;
    return {
      username: user.email || user.username,
      password: user.password
    };
  }

  static getUserByKey(key) {
    const users = DataReader.getTestData(
      path.join(PATHS.TEST_DATA, FILES.USERS)
    );
    const user = users[key];
    if (!user) {
      throw new Error(`User key '${key}' not found in ${FILES.USERS}`);
    }
    return {
      username: user.email || user.username,
      password: user.password
    };
  }
}

module.exports = Credentials;
