const path = require('path');
const { test, expect } = require('../../fixtures/usersFixtures');
const DataReader = require('../../utils/dataReader');
const Credentials = require('../../utils/credentials');
const { PATHS } = require('../../config/constants');

const baseUserData = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'user-management.json'),
  'validUser'
);
const updatedUserTemplate = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'user-management.json'),
  'updatedUser'
);

function buildUserData() {
  const suffix = String(Date.now()).slice(-8);
  return {
    name: `Test User ${suffix}`,
    email: `testuser_${suffix}@mailinator.com`,
    password: Credentials.getValidUser().password,
    type: baseUserData.type,
    role: baseUserData.role
  };
}

function buildUpdatedUserData(original) {
  return {
    originalName: original.name,
    name: `${original.name} Updated`,
    email: original.email,
    type: updatedUserTemplate.type,
    role: updatedUserTemplate.role
  };
}

test.describe('User Management @regression', () => {
  test.describe.configure({ timeout: 180_000, retries: 0, workers: 1 });

  test('REG_USER_001 - Complete user creation flow', async ({ usersPage }) => {
    const data = buildUserData();

    await test.step('Login and navigate to Users page', async () => {
      await usersPage.navigateToUsersPage();
      await usersPage.verifyUsersListPage();
    });

    await test.step('Click Add User and verify form fields', async () => {
      await usersPage.openAddUserModal();
      await usersPage.verifyUserCreationFormFields();
    });

    await test.step('Fill form fields and click Add User', async () => {
      await usersPage.fillUserForm(data);
      await usersPage.clickCreateUser();
      await usersPage.verifyUserCreated();
      await usersPage.closeUserFormIfOpen().catch(() => {});
      await usersPage.dismissToasts();
    });

    await test.step('Verify user exists in list', async () => {
      await usersPage.verifyUserExistsInList(data);
    });

    expect(data.email).toMatch(/^testuser_\d+@mailinator\.com$/);
    expect(data.type).toBe('User');
  });

  test('REG_USER_002 - User CRUD operations', async ({ usersPage }) => {
    const createData = buildUserData();
    const updateData = buildUpdatedUserData(createData);

    await test.step('Login and navigate to Users page', async () => {
      await usersPage.navigateToUsersPage();
      await usersPage.verifyUsersListPage();
    });

    await test.step('CREATE - Add user with all form fields', async () => {
      await usersPage.createUser(createData);
    });

    await test.step('READ - Search and verify user in list', async () => {
      await usersPage.verifyUserExistsInList(createData);
    });

    await test.step('UPDATE - Pen button, verify existing data, update fields, click Update', async () => {
      await usersPage.updateUserData(createData.email, updateData);
    });

    await test.step('READ - Search and verify updated user in list', async () => {
      await usersPage.verifyUserExistsInList(updateData);
    });

    await test.step('DELETE - Toggle Active switch off and verify user inactive in list', async () => {
      await usersPage.deleteUserAndVerify(updateData.email);
    });

    expect(updateData.name).toContain('Updated');
    expect(updateData.type).toBe('Admin');
    expect(updateData.role).toBe('Editor');
  });
});