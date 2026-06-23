const path = require('path');
const { test, expect } = require('../../fixtures/rolesFixtures');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');

const baseRoleData = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'roles-crud.json'),
  'validRole'
);
const updatedRoleTemplate = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'roles-crud.json'),
  'updatedRole'
);

function buildRoleData() {
  const suffix = String(Date.now()).slice(-8);
  return {
    name: `Automation Role ${suffix}`,
    module: baseRoleData.module,
    permissionCount: baseRoleData.permissionCount
  };
}

function buildUpdatedRoleData(original) {
  const suffix = String(Date.now()).slice(-8);
  return {
    name: `${original.name}-updated`,
    module: updatedRoleTemplate.module,
    permission: updatedRoleTemplate.permission
  };
}

test.describe('Role Management @regression', () => {
  test.describe.configure({ timeout: 180_000, retries: 0 });

  test('REG_ROLE_ADD_001 - Complete role creation flow', async ({ rolesPage }) => {
    const data = buildRoleData();

    await test.step('Login and navigate to Roles page', async () => {
      await rolesPage.navigateToRolesPage();
      await rolesPage.verifyRolesListPage();
    });

    await test.step('Click Add Role and verify form fields', async () => {
      await rolesPage.openAddRoleModal();
      await expect(rolesPage.roleCodeInput).toBeVisible({ timeout: 10000 });
      await expect(rolesPage.nameInput).toBeVisible({ timeout: 10000 });
    });

    await test.step('Fill Role Name, select permissions, and click Add Role', async () => {
      await rolesPage.fillRoleForm(data);
      await rolesPage.saveRole();
      await rolesPage.expectSuccessToast();
    });

    await test.step('Verify role exists in list', async () => {
      await rolesPage.verifyRoleExistsInList(data.name);
    });

    expect(data.name).toMatch(/^Automation Role \d+$/);
  });

  test('REG_ROLE_ADD_002 - Role CRUD operations', async ({ rolesPage }) => {
    const createData = buildRoleData();
    const updateData = buildUpdatedRoleData(createData);

    await test.step('Login and navigate to Roles page', async () => {
      await rolesPage.navigateToRolesPage();
      await rolesPage.verifyRolesListPage();
    });

    await test.step('CREATE - Add role with name and permissions', async () => {
      await rolesPage.createRole(createData);
    });

    await test.step('READ - Verify role exists in list', async () => {
      await rolesPage.verifyRoleExistsInList(createData.name);
    });

    await test.step('UPDATE - Pen button, verify existing data, update fields, click Save', async () => {
      await rolesPage.updateRoleData(createData.name, updateData);
    });

    await test.step('READ - Verify updated role in list', async () => {
      await rolesPage.verifyRoleExistsInList(updateData.name);
      await expect(rolesPage.getRoleByName(createData.name)).not.toBeVisible();
    });

    await test.step('DELETE - Delete button, confirm, verify removed from list', async () => {
      await rolesPage.deleteRoleAndVerify(updateData.name);
    });

    expect(updateData.name).toMatch(/^Automation Role \d+-updated$/);
    expect(updateData.permission).toBe('Read');
  });
});
