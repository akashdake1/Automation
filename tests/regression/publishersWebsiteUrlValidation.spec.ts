const { test, expect } = require('../../fixtures/testFixtures');
const path = require('path');
const PublishersWebsitePage = require('../../pages/PublishersWebsitePage');
const DataReader = require('../../utils/dataReader');
const { ensureAuthenticated } = require('../../utils/loginHelper');
const { setWorkerSlot } = require('../../utils/workerIndex');
const { createAuthenticatedPage } = require('../../utils/authState');
const { getShardId } = require('../../utils/parallelAuth');
const { PATHS } = require('../../config/constants');
const {
  generateWebsiteUrlTestCases,
  generateUniqueValidPublisherUrl
} = require('../../utils/websiteUrlTestCaseGenerator');
const logger = require('../../utils/logger');

const generatedSuite = generateWebsiteUrlTestCases(50, 50);

function buildPublisherWebsiteData(websiteUrl, expectedWebsite) {
  const base = DataReader.getTestDataByKey(
    path.join(PATHS.TEST_DATA, 'publishers-website.json'),
    'validPublisherWebsite'
  );
  const url = websiteUrl || generateUniqueValidPublisherUrl('deep-path').websiteUrl;

  const normalizedUrl = String(url).replace(/\/$/, '').replace(/^https?:\/\//, '');

  return {
    ...base,
    websiteUrl: url,
    sampleLink: `https://${normalizedUrl}/sample-post`,
    expectedWebsite:
      expectedWebsite || normalizedUrl.split('/')[0]
  };
}

// Run sequentially on one shared page, but do not skip remaining tests after a failure.
test.describe.configure({ workers: 1 });

test.describe('Publishers Website URL validation @regression', () => {
  /** @type {import('@playwright/test').BrowserContext} */
  let context;
  /** @type {import('@playwright/test').Page} */
  let page;
  /** @type {PublishersWebsitePage} */
  let publishersPage;

  test.beforeAll(async ({ browser }, testInfo) => {
    const workerSlot = testInfo.parallelIndex ?? 0;
    setWorkerSlot(workerSlot);
    ({ context, page } = await createAuthenticatedPage(browser, {
      shardId: getShardId(workerSlot)
    }));
    publishersPage = new PublishersWebsitePage(page);
    await ensureAuthenticated(page, { parallelIndex: workerSlot });

    logger.info(
      `Generated ${generatedSuite.total} unique website URL cases for run ${generatedSuite.runId}`
    );
    logger.info(
      `Positive: ${generatedSuite.positiveCount}, Negative: ${generatedSuite.negativeCount}`
    );
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test.afterEach(async () => {
    await publishersPage.dismissToasts();
    await publishersPage.closeAddWebsiteFormIfOpen();
  });

  async function openFreshAddNewForm() {
    await publishersPage.navigateToAddNewWebsiteForm('Draft');
  }

  test('REG_PUB_URL_META_001 - generated suite uses unique run-scoped website URLs', async () => {
    const domains = new Set(
      generatedSuite.cases.map((testCase) =>
        testCase.url.replace(/^https?:\/\//, '').split(/[/?#]/)[0]
      )
    );

    expect(generatedSuite.total).toBe(100);
    expect(generatedSuite.positiveCount).toBe(50);
    expect(generatedSuite.negativeCount).toBe(50);
    expect(domains.size).toBe(generatedSuite.cases.length);
    expect(generatedSuite.runId.length).toBeGreaterThan(4);
  });

  test.describe('Positive — valid Website URL values', () => {
    for (const testCase of generatedSuite.positiveCases) {
      test(`REG_PUB_URL_${testCase.id} - [${testCase.rule}] accepts ${testCase.label}`, async () => {
        test.setTimeout(120000);
        await openFreshAddNewForm();

        await test.step(`Fill unique Website URL: ${testCase.url}`, async () => {
          await publishersPage.fillWebsiteUrlAndTriggerValidation(testCase.url);
        });

        await test.step('Verify Website auto-populates and URL is accepted', async () => {
          await publishersPage.expectWebsiteUrlValidationAccepted(
            testCase.expectedWebsiteContains
          );
        });

        await test.step('Click Create button without submitting', async () => {
          await publishersPage.clickCreateWithoutSubmit();
        });
      });
    }
  });

  test.describe('Negative — invalid Website URL values @url-negative', () => {
    for (const testCase of generatedSuite.negativeCases) {
      test(`REG_PUB_URL_${testCase.id} - [${testCase.rule}] rejects ${testCase.label}`, async () => {
        test.setTimeout(120000);
        await openFreshAddNewForm();

        await test.step(`Fill invalid Website URL: ${testCase.url}`, async () => {
          await publishersPage.fillWebsiteUrlAndTriggerValidation(testCase.url);
        });

        await test.step('Verify Website URL validation rejects input on blur', async () => {
          await publishersPage.expectWebsiteUrlValidationRejected(
            testCase.url,
            testCase.reason
          );
        });

        await test.step('Click Create and verify NO success message is shown', async () => {
          await publishersPage.expectCreateBlocksInvalidWebsiteUrl(
            testCase.url,
            testCase.reason
          );
        });
      });
    }
  });

  test('REG_PUB_URL_E2E_001 - unique valid URL with full form submits on Create', async () => {
    test.setTimeout(180000);
    const uniqueUrl = generateUniqueValidPublisherUrl('deep-path');
    const data = buildPublisherWebsiteData(
      uniqueUrl.websiteUrl,
      uniqueUrl.expectedWebsite
    );

    await openFreshAddNewForm();

    await test.step(`Fill unique Website URL: ${data.websiteUrl}`, async () => {
      await publishersPage.fillWebsiteUrlAndTriggerValidation(data.websiteUrl);
      await publishersPage.expectWebsiteUrlValidationAccepted(data.expectedWebsite);
    });

    await test.step('Fill remaining required fields', async () => {
      await publishersPage.fillPublisherDetails(data);
      await publishersPage.fillVendorPricing(data);
    });

    await test.step('Finalize vendor section and click Create', async () => {
      await publishersPage.finalizeVendorSectionForCreate();
      const createBtn = await publishersPage.getCreateButton();
      await createBtn.evaluate((element) => {
        element.click();
      });
    });

    await test.step('Verify success message after Create', async () => {
      await publishersPage.expectSuccessMessageAfterCreate();
    });
  });
});
