const path = require('path');
const { test, expect } = require('../../fixtures/vendorsFixtures');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');

const baseVendorData = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'vendors.json'),
  'validVendor'
);
const updatedVendorTemplate = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'vendors.json'),
  'updatedVendor'
);

function buildVendorData() {
  const suffix = String(Date.now()).slice(-8);
  return {
    ...baseVendorData,
    vendorName: `automation-vendor-${suffix}`,
    primaryEmail: `vendor.automation.${suffix}@example.com`,
    paypal: `vendor.automation.${suffix}@paypal.com`,
    msTeams: `automation.vendor.${suffix}@teams.ms`,
    phone: `+1-555-${suffix.slice(0, 4)}`
  };
}

function buildUpdatedVendorData(original) {
  const suffix = String(Date.now()).slice(-8);
  return {
    ...updatedVendorTemplate,
    vendorName: `${original.vendorName}-updated`,
    primaryEmail: `vendor.updated.${suffix}@example.com`,
    paypal: `vendor.updated.${suffix}@paypal.com`,
    msTeams: `updated.vendor.${suffix}@teams.ms`,
    phone: `+1-556-${suffix.slice(0, 4)}`,
    whatsapp: `+1-556-${suffix.slice(0, 4)}`,
    facebook: `https://facebook.com/updated-vendor-${suffix}`,
    telegram: `@updated_vendor_${suffix}`,
    masterSheet: `https://docs.google.com/spreadsheets/d/updated-${suffix}`
  };
}

test.describe('Vendors @regression', () => {
  test.describe.configure({ timeout: 180_000, retries: 0 });

  test('REG_VEND_001 - Complete vendor creation flow', async ({ vendorsPage }) => {
    const data = buildVendorData();

    await test.step('Login and navigate: Home → GPL Publishers → Vendors', async () => {
      await vendorsPage.navigateToVendors();
      await vendorsPage.verifyVendorsListPage();
    });

    await test.step('Click Add Vendor and verify all form fields', async () => {
      await vendorsPage.openAddVendorForm();
      await vendorsPage.verifyVendorCreationFormFields();
    });

    await test.step('Fill all vendor fields and click Create', async () => {
      await vendorsPage.fillVendorForm(data);
      await vendorsPage.clickCreateVendor();
      await vendorsPage.verifyVendorCreated();
      await vendorsPage.closeVendorFormIfOpen().catch(() => {});
      await vendorsPage.dismissToasts();
    });

    await test.step('Verify search box and vendor exists in list', async () => {
      await vendorsPage.verifyVendorExistsInList(data.vendorName, {
        primaryEmail: data.primaryEmail,
        contactChannel: data.contactChannel,
        phone: data.phone
      });
    });

    expect(data.vendorName).toMatch(/^automation-vendor-\d+$/);
    expect(data.primaryEmail).toMatch(/^vendor\.automation\.\d+@example\.com$/);
  });

  test('REG_VEND_002 - Vendor CRUD operations', async ({ vendorsPage }) => {
    const createData = buildVendorData();
    const updateData = buildUpdatedVendorData(createData);

    await test.step('Login and navigate: Home → GPL Publishers → Vendors', async () => {
      await vendorsPage.navigateToVendors();
      await vendorsPage.verifyVendorsListPage();
    });

    await test.step('CREATE - Add vendor with all form fields', async () => {
      await vendorsPage.createVendor(createData);
    });

    await test.step('READ - Search and verify vendor in list', async () => {
      await vendorsPage.verifyVendorExistsInList(createData.vendorName, {
        primaryEmail: createData.primaryEmail,
        contactChannel: createData.contactChannel
      });
    });

    await test.step('UPDATE - Verify existing data, update same fields, click Update', async () => {
      await vendorsPage.openEditVendorForm(createData.vendorName);
      await vendorsPage.verifyVendorFormPrefilled(createData);
      await vendorsPage.fillVendorForm(updateData);
      await vendorsPage.clickUpdateVendor();
      await vendorsPage.verifyVendorUpdated();
      await vendorsPage.closeVendorFormIfOpen().catch(() => {});
      await vendorsPage.dismissToasts();
    });

    await test.step('READ - Search and verify updated vendor in list', async () => {
      await vendorsPage.verifyVendorExistsInList(updateData.vendorName, {
        primaryEmail: updateData.primaryEmail,
        contactChannel: updateData.contactChannel,
        phone: updateData.phone
      });
    });

    await test.step('DELETE - Delete button, confirm, verify removed from list', async () => {
      await vendorsPage.deleteVendorAndVerify(updateData.vendorName);
    });

    expect(updateData.vendorName).toMatch(/^automation-vendor-\d+-updated$/);
    expect(updateData.contactChannel).toBe('MS Team');
  });
});
