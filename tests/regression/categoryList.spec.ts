const path = require('path');
const { test, expect } = require('../../fixtures/categoryListFixtures');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');

const baseCategoryData = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'category-list.json'),
  'validCategory'
);
const updatedCategoryTemplate = DataReader.getTestDataByKey(
  path.join(PATHS.TEST_DATA, 'category-list.json'),
  'updatedCategory'
);

function buildCategoryData() {
  const suffix = String(Date.now()).slice(-6);
  return {
    categoryId: `9${suffix}`,
    name: `${baseCategoryData.name} ${suffix}`,
    slug: `${baseCategoryData.slug}-${suffix}`
  };
}

function buildUpdatedCategoryData(original) {
  const suffix = String(Date.now()).slice(-6);
  return {
    categoryId: original.categoryId,
    name: `${updatedCategoryTemplate.name} ${suffix}`,
    slug: `${updatedCategoryTemplate.slug}-${suffix}`
  };
}

test.describe('Category List @regression', () => {
  test.describe.configure({ timeout: 180_000, retries: 0 });

  test('REG_CAT_LIST_001 - Complete category creation flow', async ({ categoryListPage }) => {
    const data = buildCategoryData();

    await test.step('Login and navigate: Home → GPL Publishers → Category List', async () => {
      await categoryListPage.navigateToCategoryList();
      await categoryListPage.verifyCategoryListPage();
    });

    await test.step('Click Add Category and verify form fields', async () => {
      await categoryListPage.openAddCategoryForm();
      await categoryListPage.verifyCategoryCreationFormFields();
    });

    await test.step('Fill Category Id, Name, Slug and click Create', async () => {
      await categoryListPage.openAddCategoryForm();
      await categoryListPage.fillCategoryForm(data);
      await categoryListPage.clickCreateCategory();
      await categoryListPage.verifyCategoryCreated();
      await categoryListPage.closeCategoryFormIfOpen().catch(() => {});
      await categoryListPage.dismissToasts();
      await categoryListPage.waitForCategoryGridReady();
    });

    await test.step('Verify search box and category exists in list', async () => {
      await categoryListPage.verifyCategorySearchBox();
      await categoryListPage.verifyCategoryExistsInList(data);
    });

    expect(data.categoryId).toMatch(/^9\d{6}$/);
  });

  test('REG_CAT_LIST_002 - Category List CRUD operations', async ({ categoryListPage }) => {
    const createData = buildCategoryData();
    const updateData = buildUpdatedCategoryData(createData);

    await test.step('Login and navigate: Home → GPL Publishers → Category List', async () => {
      await categoryListPage.navigateToCategoryList();
      await categoryListPage.verifyCategoryListPage();
    });

    await test.step('CREATE - Add category with Category Id, Name, and Slug', async () => {
      await categoryListPage.createCategory(createData);
    });

    await test.step('READ - Search and verify category in list', async () => {
      await categoryListPage.verifyCategoryExistsInList(createData);
    });

    await test.step('UPDATE - Pen button, update Name and Slug, click Update', async () => {
      await categoryListPage.updateCategory(createData.categoryId, updateData);
    });

    await test.step('READ - Verify updated Name and Slug in list', async () => {
      await categoryListPage.verifyCategoryExistsInList(updateData);
    });

    await test.step('DELETE - Delete created category and verify removal', async () => {
      await categoryListPage.deleteCategoryAndVerify(createData.categoryId);
    });

    expect(updateData.name).toContain(updatedCategoryTemplate.name);
    expect(updateData.slug).toContain(updatedCategoryTemplate.slug);
  });
});
