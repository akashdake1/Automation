const path = require('path');
const { test, expect } = require('../../fixtures/bulkPublisherFixtures');
const DataReader = require('../../utils/dataReader');
const { PATHS } = require('../../config/constants');
const BulkValidation = require('../../utils/bulkCreatePublisherValidation');
const SELECTORS = require('../../selectors/bulkCreatePublisher.selectors');

function buildSectionPricing(basePricing) {
  const sections = {};
  for (const sectionName of SELECTORS.PRICING_SECTIONS) {
    sections[sectionName] = { ...basePricing };
  }
  return sections;
}

function buildBulkPublisherData(overrides: any = {}, index = 0) {
  const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}${index}`;
  const base = DataReader.getTestDataByKey(
    path.join(PATHS.TEST_DATA, 'bulk-create-publisher-website.json'),
    'validBulkPublisherWebsite'
  );
  const slug = `bulk-${runId}`;
  const publisherUrl = overrides.publisherUrl || `https://${slug}.example.com`;
  const domain = BulkValidation.getDomain(publisherUrl);

  return {
    ...base,
    publisherUrl,
    sampleLink: overrides.sampleLink || `https://${domain}/sample-post`,
    pricingSections: buildSectionPricing(base.defaultSectionPricing),
    ...overrides
  };
}

async function createAndSubmitFullBulk(bulkPage, overrides: any = {}) {
  const data = buildBulkPublisherData(overrides);

  await bulkPage.navigateToBulkCreatePubwebsite();
  await bulkPage.openAddBulkForm();
  await bulkPage.fillMainInformation(data);
  await bulkPage.fillAllBusinessCategoryPricing(data.pricingSections);
  await bulkPage.submitBulkForm();
  await bulkPage.verifySuccessMessage();
  await bulkPage.closeBulkFormIfOpen();
  await bulkPage.waitForLatestBulkListStats(
    {
      total: 1,
      completed: 1,
      moved: 0,
      invalid: 0,
      error: 0
    },
    { publisherUrl: data.publisherUrl }
  );

  return data;
}

function getBulkCreateRowCount() {
  const fromData = DataReader.getTestDataByKey(
    path.join(PATHS.TEST_DATA, 'bulk-create-publisher-website.json'),
    'bulkCreateRowCount'
  );
  const count = parseInt(String(fromData ?? 5), 10);
  return Number.isFinite(count) && count >= 1 ? count : 5;
}

function getBulkCreateExpandRowCount(rowCount = getBulkCreateRowCount()) {
  const fromData = DataReader.getTestDataByKey(
    path.join(PATHS.TEST_DATA, 'bulk-create-publisher-website.json'),
    'bulkCreateExpandRowCount'
  );
  const expanded = parseInt(String(fromData ?? rowCount + 5), 10);
  return Number.isFinite(expanded) && expanded > rowCount ? expanded : rowCount + 5;
}

function buildBulkPublisherDataSet(count = getBulkCreateRowCount()) {
  return Array.from({ length: count }, (_, index) => buildBulkPublisherData({}, index));
}

test.describe('Bulk Create Publisher Website @regression', () => {
  test.describe.configure({ timeout: 600_000 });

  test.describe('create and move', () => {
    test('REG_BULK_PUB_001 - Bulk create publisher website with full form', async ({ bulkPage }) => {
      test.setTimeout(900_000);
      const rowCount = getBulkCreateRowCount();
      const expandRowCount = getBulkCreateExpandRowCount(rowCount);
      const bulkRows = buildBulkPublisherDataSet(rowCount);
      expect(bulkRows.length).toBe(rowCount);

      await test.step('Login and navigate: Home → GPL Publishers → Bulk Create Publisher Website', async () => {
        await bulkPage.navigateToBulkCreatePubwebsite();
      });

      await test.step('Open Add Bulk form', async () => {
        await bulkPage.openAddBulkForm();
      });

      await test.step(`Expand grid to ${expandRowCount} rows`, async () => {
        await bulkPage.ensureBulkGridRowCount(expandRowCount);
      });

      await test.step(`Fill ${rowCount} bulk rows (main information + pricing)`, async () => {
        await bulkPage.fillBulkPublisherRows(bulkRows, { preserveRowCount: true });
      });

      await test.step(`Remove remaining ${expandRowCount - rowCount} empty row(s)`, async () => {
        await bulkPage.trimBulkGridToRowCount(rowCount);
      });

      await test.step('Submit form and verify success message', async () => {
        await bulkPage.submitBulkForm();
        await bulkPage.verifySuccessMessage();
        await bulkPage.closeBulkFormIfOpen();
        await bulkPage.waitForLatestBulkListStats(
          {
            total: rowCount,
            completed: rowCount,
            moved: 0,
            invalid: 0,
            error: 0
          },
          { publisherUrl: bulkRows[0].publisherUrl, timeoutMs: 600_000 }
        );
      });
    });

    test('REG_BULK_PUB_007 - Move bulk action publisher with Publish status', async ({ bulkPage }) => {
      test.setTimeout(600_000);
      const data = await createAndSubmitFullBulk(bulkPage);

      await test.step('Verify bulk stats, select publisher, and move as Publish', async () => {
        await bulkPage.processBulkActionAfterCreate(data.publisherUrl, { status: 'Publish' });
      });
    });

    test('REG_BULK_PUB_008 - Move bulk action publisher with Draft status', async ({ bulkPage }) => {
      test.setTimeout(600_000);
      const data = await createAndSubmitFullBulk(bulkPage);

      await test.step('Verify bulk stats, select publisher, and move as Draft', async () => {
        await bulkPage.processBulkActionAfterCreate(data.publisherUrl, { status: 'Draft' });
      });
    });

    test('REG_BULK_PUB_002 - Rejects duplicate Publisher URL', async ({ bulkPage }) => {
      test.setTimeout(600_000);
      const data = buildBulkPublisherData();

      await bulkPage.navigateToBulkCreatePubwebsite();
      await bulkPage.openAddBulkForm();
      await bulkPage.fillMainInformation(data);
      await bulkPage.fillAllBusinessCategoryPricing(data.pricingSections);
      await bulkPage.submitBulkForm();
      await bulkPage.verifySuccessMessage();
      await bulkPage.closeBulkFormIfOpen();

      await bulkPage.openAddBulkForm();
      await bulkPage.fillMainInformation(data);
      await bulkPage.submitBulkFormUntilConfirmation();
      await bulkPage.verifyBatchConfirmationDuplicate({ inBatch: 1 });
    });
  });

  test.describe('field validation', () => {
    test('REG_BULK_PUB_003 - Rejects Sample URL domain mismatch', async ({ bulkPage }) => {
      test.setTimeout(180000);
      const data = buildBulkPublisherData({
        sampleLink: 'https://other-domain.example.com/sample-post',
        skipDomainValidation: true
      });

      const domainCheck = BulkValidation.validateMatchingDomains(
        data.publisherUrl,
        data.sampleLink
      );
      expect(domainCheck.valid).toBe(false);
      expect(domainCheck.message).toBe(
        'Publisher URL domain and Sample URL domain do not match'
      );

      await bulkPage.navigateToBulkCreatePubwebsite();
      await bulkPage.openAddBulkForm();
      await bulkPage.fillPublisherUrl(data.publisherUrl);
      await bulkPage.fillSampleLink(data.sampleLink);
      await bulkPage.submitBulkForm();
      await bulkPage.verifyValidationMessage(
        /domain.*match|sample.*domain|publisher.*domain|do not match/i
      );
    });

    test('REG_BULK_PUB_004 - Rejects invalid tag format', async ({ bulkPage }) => {
      test.setTimeout(180000);
      const invalidTags = DataReader.getTestDataByKey(
        path.join(PATHS.TEST_DATA, 'bulk-create-publisher-website.json'),
        'invalidTags'
      );

      for (const tag of invalidTags) {
        const result = BulkValidation.validateTagFormat(tag);
        expect(result.valid).toBe(false);
      }

      await bulkPage.navigateToBulkCreatePubwebsite();
      await bulkPage.openAddBulkForm();
      await bulkPage.fillTags([invalidTags[0]]);
      await bulkPage.verifyValidationMessage(SELECTORS.MESSAGES.INVALID_TAG);
    });

    test('REG_BULK_PUB_005 - Rejects article min length greater than max length', async ({ bulkPage }) => {
      test.setTimeout(180000);
      const invalidLengths = DataReader.getTestDataByKey(
        path.join(PATHS.TEST_DATA, 'bulk-create-publisher-website.json'),
        'invalidArticleLengths'
      );

      const lengthCheck = BulkValidation.validateArticleLengths(
        invalidLengths.articleMinLength,
        invalidLengths.articleMaxLength
      );
      expect(lengthCheck.valid).toBe(false);

      await bulkPage.navigateToBulkCreatePubwebsite();
      await bulkPage.openAddBulkForm();
      await bulkPage.fillArticleLengths(
        invalidLengths.articleMinLength,
        invalidLengths.articleMaxLength
      );
      await bulkPage.submitBulkFormExpectingInlineValidation();
      await bulkPage.verifyValidationMessage(SELECTORS.MESSAGES.ARTICLE_LENGTH);
    });
  });
});

const { test: unitTest, expect: unitExpect } = require('@playwright/test');

unitTest.describe('Bulk Create Publisher Website — validation utilities @regression', () => {
  unitTest('REG_BULK_PUB_META_001 - utility functions validate domains, tags, prices, and lengths', async () => {
    unitExpect(BulkValidation.getDomain('https://www.example.com/path')).toBe('example.com');
    unitExpect(
      BulkValidation.validateMatchingDomains(
        'https://example.com',
        'https://example.com/post'
      ).valid
    ).toBe(true);
    unitExpect(BulkValidation.validateTagFormat('guest-post').valid).toBe(true);
    unitExpect(BulkValidation.validateNumericPrice('150').valid).toBe(true);
    unitExpect(BulkValidation.validateArticleLengths('500', '2000').valid).toBe(true);
  });
});
