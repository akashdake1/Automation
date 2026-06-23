const { test, expect } = require('../../fixtures/testFixtures');
const LoginPage = require('../../pages/LoginPage');
const ProfileSettingsPage = require('../../pages/ProfileSettingsPage');
const Credentials = require('../../utils/credentials');
const { loginToApp } = require('../../utils/loginHelper');
const logger = require('../../utils/logger');

test.describe.skip('Profile Settings @regression', () => {

  test.skip('REG_PROFILE_001 - Profile settings, change password, sign out', async ({ page }) => {
    const profilePage = new ProfileSettingsPage(page);
    const credentials = Credentials.getValidUser();

    console.log('Step 1: Login');
    await loginToApp(page);

    console.log('Step 2: Click profile (user name menu)');
    const menuName = await profilePage.getUserMenuDisplayName();
    expect(menuName.length).toBeGreaterThan(0);

    console.log('Step 3: Open Profile Settings');
    await profilePage.openProfileSettings();

    console.log('Step 4: Verify Full Name, Email Address, User Role, User Type');
    const profileData = await profilePage.readProfileForm();
    await profilePage.verifyProfileForm({
      fullName: menuName,
      email: credentials.username,
      userRole: profileData.userRole,
      userType: profileData.userType
    });

    console.log('Step 5: Click Save Changes');
    await profilePage.saveProfileChanges();

    console.log('Step 6: Change password (current = old, new/confirm = different)');
    const newPassword = ProfileSettingsPage.getDifferentPassword(credentials.password);
    await profilePage.openChangePassword();
    await profilePage.fillAndVerifyPasswordChange({
      currentPassword: credentials.password,
      newPassword
    });
    await profilePage.savePasswordChanges();

    console.log('Step 6b: Restore original password');
    await profilePage.openChangePassword();
    await profilePage.fillAndVerifyPasswordChange({
      currentPassword: newPassword,
      newPassword: credentials.password
    });
    await profilePage.savePasswordChanges();

    console.log('Step 7: Sign out');
    await profilePage.signOut();

    const loginPage = new LoginPage(page);
    expect(await loginPage.isLoginPageDisplayed()).toBeTruthy();
    logger.info('REG_PROFILE_001 completed');
  });

  test.skip('REG_PROFILE_002 - Sign out from user menu', async ({ page }) => {
    const profilePage = new ProfileSettingsPage(page);

    await loginToApp(page);
    await profilePage.signOut();

    const loginPage = new LoginPage(page);
    expect(await loginPage.isLoginPageDisplayed()).toBeTruthy();
  });

});
