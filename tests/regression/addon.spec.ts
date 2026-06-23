const path = require('path');
const { test, expect } = require('../../fixtures/addonFixtures');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');

const baseAddonData = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'addon.json'),
  'validAddon'
);
const updatedAddonTemplate = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'addon.json'),
  'updatedAddon'
);

function buildAddonData() {
  const suffix = String(Date.now()).slice(-6);
  return {
    label: `Automation Addon ${suffix}`,
    type: baseAddonData.type
  };
}

function buildUpdatedAddonData(original) {
  const suffix = String(Date.now()).slice(-6);
  return {
    label: `Updated Automation Addon ${suffix}`,
    type: updatedAddonTemplate.type,
    originalLabel: original.label
  };
}

test.describe('Addon @regression', () => {
  test.describe.configure({ timeout: 180_000, retries: 0 });

  test('REG_ADDON_001 - Complete addon creation flow', async ({ addonPage }) => {
    const inputData = buildAddonData();
    let createdData = inputData;

    await test.step('Login and navigate: Home → GPL Publishers → Addon', async () => {
      await addonPage.navigateToAddon();
      await addonPage.verifyAddonListPage();
    });

    await test.step('Click Add Addon and verify form fields', async () => {
      await addonPage.openAddAddonForm();
      await addonPage.verifyAddonCreationFormFields();
    });

    await test.step('Fill Label, verify Name autofill, select Type, and click Create', async () => {
      await addonPage.openAddAddonForm();
      createdData = await addonPage.fillAddonForm(inputData);
      await addonPage.clickCreateAddon();
      await addonPage.verifyAddonCreated();
      await addonPage.closeAddonFormIfOpen().catch(() => {});
      await addonPage.dismissToasts();
      await addonPage.waitForAddonGridReady();
    });

    await test.step('Verify search box and addon exists in list', async () => {
      await addonPage.verifyAddonSearchBox();
      await addonPage.verifyAddonExistsInList(createdData);
    });

    expect(createdData.name).toBeTruthy();
    expect(createdData.type).toBeTruthy();
  });

  test('REG_ADDON_002 - Addon CRUD operations', async ({ addonPage }) => {
    const inputData = buildAddonData();
    let createData = inputData;
    let updateData = buildUpdatedAddonData(inputData);

    await test.step('Login and navigate: Home → GPL Publishers → Addon', async () => {
      await addonPage.navigateToAddon();
      await addonPage.verifyAddonListPage();
    });

    await test.step('CREATE - Add addon with Label, Name autofill, and Type', async () => {
      createData = await addonPage.createAddon(inputData);
    });

    await test.step('READ - Search and verify addon in list', async () => {
      await addonPage.verifyAddonExistsInList(createData);
    });

    await test.step('UPDATE - Pen button, update Label and Type, click Update', async () => {
      updateData = await addonPage.updateAddon(createData.label, updateData);
    });

    await test.step('READ - Verify updated Label and Type in list', async () => {
      await addonPage.verifyAddonExistsInList(updateData);
    });

    await test.step('DELETE - Delete created addon and verify removal', async () => {
      await addonPage.deleteAddonAndVerify(updateData.label);
    });

    expect(updateData.label).toContain('Updated Automation Addon');
    expect(updateData.type).toBe(updatedAddonTemplate.type);
  });
});
