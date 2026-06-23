const path = require('path');
const { test, expect } = require('../../fixtures/pricesAdminFixtures');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');

const basePriceData = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'prices-admin.json'),
  'validPrice'
);
const updatedPriceTemplate = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'prices-admin.json'),
  'updatedPrice'
);

function buildPriceData() {
  const suffix = String(Date.now()).slice(-6);
  return {
    ...basePriceData,
    adminPrice: `1${suffix}`,
    buyerPrice: basePriceData.buyerPrice,
    resellerPrice: basePriceData.resellerPrice
  };
}

function buildUpdatedPriceData(original) {
  return {
    adminPrice: original.adminPrice,
    buyerPrice: updatedPriceTemplate.buyerPrice,
    resellerPrice: updatedPriceTemplate.resellerPrice
  };
}

test.describe('Prices (Admin) @regression', () => {
  test.describe.configure({ timeout: 180_000, retries: 0 });

  test('REG_PRICE_ADMIN_001 - Complete price creation flow', async ({ pricesAdminPage }) => {
    const data = buildPriceData();

    await test.step('Login and navigate: Home → GPL Publishers → Prices (Admin)', async () => {
      await pricesAdminPage.navigateToPricesAdmin();
      await pricesAdminPage.verifyPricesAdminListPage();
    });

    await test.step('Click Add Price and verify form fields', async () => {
      await pricesAdminPage.openAddPriceForm();
      await pricesAdminPage.verifyPriceCreationFormFields();
    });

    await test.step('Verify duplicate Admin Price is not allowed', async () => {
      const existingAdminPrice = await pricesAdminPage.readFirstExistingAdminPriceFromGrid();
      if (existingAdminPrice) {
        await pricesAdminPage.expectDuplicateAdminPriceRejected(existingAdminPrice);
      }
    });

    await test.step('Fill Admin, Buyer, Reseller prices and click Create', async () => {
      await pricesAdminPage.openAddPriceForm();
      await pricesAdminPage.fillPriceForm(data);
      await pricesAdminPage.clickCreatePrice();
      await pricesAdminPage.verifyPriceCreated();
      await pricesAdminPage.closePriceFormIfOpen().catch(() => {});
      await pricesAdminPage.dismissToasts();
    });

    await test.step('Verify search box and price exists in list', async () => {
      await pricesAdminPage.verifyPriceSearchBox();
      await pricesAdminPage.verifyPriceExistsInList(data);
    });

    expect(data.adminPrice).toMatch(/^1\d{6}$/);
  });

  test('REG_PRICE_ADMIN_002 - Prices (Admin) CRUD operations', async ({ pricesAdminPage }) => {
    const createData = buildPriceData();
    const updateData = buildUpdatedPriceData(createData);

    await test.step('Login and navigate: Home → GPL Publishers → Prices (Admin)', async () => {
      await pricesAdminPage.navigateToPricesAdmin();
      await pricesAdminPage.verifyPricesAdminListPage();
    });

    await test.step('CREATE - Add price with Admin, Buyer, and Reseller values', async () => {
      await pricesAdminPage.createPrice(createData);
    });

    await test.step('READ - Search and verify price in list', async () => {
      await pricesAdminPage.verifyPriceExistsInList(createData);
    });

    await test.step('UPDATE - Pen button, update Buyer and Reseller, click Update', async () => {
      await pricesAdminPage.updatePrice(createData.adminPrice, updateData);
    });

    await test.step('READ - Verify updated Buyer and Reseller in list', async () => {
      await pricesAdminPage.verifyPriceExistsInList(updateData);
    });

    await test.step('DELETE - Delete created price and verify removal', async () => {
      await pricesAdminPage.deletePriceAndVerify(createData.adminPrice);
    });

    expect(updateData.buyerPrice).toBe('75');
    expect(updateData.resellerPrice).toBe('40');
  });
});
