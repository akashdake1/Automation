const { test, expect } = require('../../fixtures/testFixtures');
const PublishersWebsitePage = require('../../pages/PublishersWebsitePage');
const DataReader = require('../../utils/dataReader');
const { loginToApp } = require('../../utils/loginHelper');
const { PATHS } = require('../../config/constants');
const path = require('path');

function buildPublisherWebsiteData() {
  const timestamp = Date.now();
  const base = DataReader.getTestDataByKey(
    path.join(PATHS.TEST_DATA, 'publishers-website.json'),
    'validPublisherWebsite'
  );
  const slug = `autotest-${timestamp}`;
  const websiteUrl = `https://${slug}.example.com`;

  return {
    ...base,
    websiteUrl,
    sampleLink: `https://${slug}.example.com/sample-post`,
    expectedWebsite: slug
  };
}

test.describe('Publishers Website @regression', () => {

  test('REG_PUB_001 - Add New Publishers Website with full form', async ({ page }) => {
    test.setTimeout(180000);
    const publishersPage = new PublishersWebsitePage(page);
    const data = buildPublisherWebsiteData();

    console.log('Step 1: Login with valid credentials');
    await loginToApp(page);

    console.log('Step 2: Click Home from left sidebar');
    console.log('Step 3: Click GPL Publishers and open Publishers Website submodule');
    await publishersPage.navigateToPublishersWebsite();

    console.log('Step 4: Click Add New');
    await publishersPage.openAddNewForm();

    console.log('Step 5: Select Status from dropdown');
    await publishersPage.selectStatus(data.status);

    console.log('Step 6: Fill Website URL');
    await publishersPage.fillWebsiteUrl(data.websiteUrl);

    console.log('Step 7: Validate Website auto-population');
    await publishersPage.verifyWebsiteAutoPopulated(data.expectedWebsite);

    console.log('Step 8: Fill Link Type, Link Validity, Estimated Days, Backlinks,');
    console.log('        Primary Language, Primary Category, Categories, Sample Link,');
    console.log('        Tags, Languages, checkboxes, Article lengths, Rules, Website Note');
    await publishersPage.fillPublisherDetails(data);

    console.log('Step 9: Fill Select Vendor, Actual Currency, Vendor Type, Select Addon,');
    console.log('        Actual Price, Admin Price, Add Buyer — verify Total Buyer');
    await publishersPage.fillVendorPricing(data);

    console.log('Step 10: Finalize vendor section and click Create');
    await publishersPage.finalizeVendorSectionForCreate();
    await publishersPage.clickCreate();

    console.log('Step 13: Verify success');
    await expect(publishersPage.successToast()).toBeVisible({ timeout: 20000 });

    console.log('✓ Test PASSED');
  });

});
