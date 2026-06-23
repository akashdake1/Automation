// @ts-nocheck
const { test, expect } = require('../../fixtures/bulkEditPublisherFixtures');
const SELECTORS = require('../../selectors/bulkEditPublisher.selectors');
const envConfig = require('../../config/env.config');

const FIELDS = SELECTORS.FIELDS;

function buildVerifyPattern(value, options = {}) {
  if (options.verifyValue instanceof RegExp) {
    return options.verifyValue;
  }
  if (options.verifyValue !== undefined && options.verifyValue !== null) {
    const verify = options.verifyValue;
    return typeof verify === 'string' || typeof verify === 'number'
      ? new RegExp(`^${String(verify).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      : verify;
  }
  if (value instanceof RegExp) {
    return value;
  }
  if (typeof value === 'string' && /^(publish|disable|draft)$/i.test(value.trim())) {
    return new RegExp(value.trim(), 'i');
  }
  return new RegExp(`^${String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
}

/** Steps 5–8: selection popup → Copy Website → verify clipboard → Bulk Edit drawer. */
async function runSelectionToolbarSteps(bulkEditPage, websites) {
  await test.step('Step 4: Verify selection popup actions (AI Suggestion, Copy Website, Status)', async () => {
    await bulkEditPage.closeEditColumnsPanelIfOpen();
    await bulkEditPage.verifySelectionPopupActions(websites.length);
  });

  let copyResult;
  await test.step('Step 5: Click Copy Website on selection popup', async () => {
    copyResult = await bulkEditPage.copyMultipleWebsitesFromSelectionPopup(websites);
  });

  await test.step('Step 6: Verify selected website URLs are copied to clipboard', async () => {
    await bulkEditPage.verifyCopiedWebsiteUrls(websites, copyResult);
  });

  await test.step('Step 7: Click Bulk Edit button', async () => {
    await bulkEditPage.openBulkEdit();
  });

  return copyResult;
}

/** Common steps 2–9: navigate, select websites, toolbar steps 5–8, populate drawer. */
async function runCommonPreconditions(bulkEditPage, count = 2, flowOptions = {}) {
  await bulkEditPage.closeBulkUpdatePriceDialogIfOpen().catch(() => {});
  await bulkEditPage.closeBulkEditDrawerIfOpen().catch(() => {});

  await test.step('Step 2: Mouseover GPL Publishers menu → Click Publisher Website', async () => {
    await bulkEditPage.ensureOnPublisherWebsite();
  });

  const websites = await test.step(
    'Step 3: Select 2 Publisher Website checkboxes from listing page',
    async () => bulkEditPage.selectFirstTwoPublisherWebsites(count)
  );

  if (flowOptions.captureField) {
    await test.step(`Capture old values for ${flowOptions.captureField} before bulk edit`, async () => {
      bulkEditPage._lastBulkEditOldValues = await bulkEditPage.captureOldValuesForField(
        websites,
        flowOptions.captureField
      );
    });
  }

  await runSelectionToolbarSteps(bulkEditPage, websites);

  const mergedWebsites = [...new Set(websites.filter(Boolean))].slice(0, count);
  await test.step('Step 9: Verify Bulk Edit drawer auto-populates selected websites', async () => {
    await bulkEditPage.ensureWebsitesPopulatedInDrawer(mergedWebsites);
  });

  return mergedWebsites;
}

async function runPostUpdateAuditSteps(bulkEditPage, { fieldName, websites, verifyPattern }) {
  await test.step('Step 15: Click Bulk Update Publishers', async () => {
    await bulkEditPage.navigateToBulkUpdatePublishers();
  });

  await test.step('Step 16: Open latest bulk update → click View', async () => {
    await bulkEditPage.openLatestBulkEditView({
      websiteCount: websites.length,
      skipNavigation: true
    });
  });

  await test.step(
    'Step 17: Verify Updated Field, Old Value, New Value, and Updated By',
    async () => {
      for (const website of websites) {
        const capturedOld =
          bulkEditPage._lastBulkEditOldValues?.[website] ??
          bulkEditPage._lastBulkEditOldValues?.[bulkEditPage.extractWebsiteKey(website)] ??
          null;

        await bulkEditPage.verifyBulkUpdateDetailRow({
          fieldName,
          oldValue: capturedOld || /.*/,
          newValue: verifyPattern,
          websites: [website]
        });
      }
    }
  );
}

async function runFieldUpdateFlow(bulkEditPage, fieldName, value, options = {}) {
  await test.step('Step 1: Login with valid credentials', async () => {
    await bulkEditPage.ensureLoggedIn();
  });

  const websites = await runCommonPreconditions(bulkEditPage, options.count || 2, {
    captureField: fieldName
  });

  await test.step(`Step 10: Select Field — ${fieldName}`, async () => {
    await bulkEditPage.selectField(fieldName);
  });

  let selectedValue;
  await test.step(`Step 11: Select New Value — ${options.stepValueLabel || (options.pickFirst ? 'dropdown option (different from current)' : value)}`, async () => {
    selectedValue = await bulkEditPage.setNewValue(fieldName, value, options);
  });

  await test.step('Step 12: Click Submit → Confirm Bulk Update (second Submit)', async () => {
    if (fieldName === FIELDS.PRICE) {
      await bulkEditPage.submitBulkEditPrice({
        payable: options.payable,
        adminPrice: options.adminPrice,
        rowCount: websites.length
      });
    } else {
      await bulkEditPage.submitBulkEdit();
    }
  });

  await test.step('Step 13: Verify success toast message is displayed', async () => {
    await bulkEditPage.verifySuccessToast();
  });

  const verifyPattern =
    bulkEditPage._lastBulkEditVerifyPattern ||
    buildVerifyPattern(selectedValue || value, options);

  await test.step('Step 14: Refresh page and verify field update persisted', async () => {
    await bulkEditPage.verifyPersistenceAfterRefresh(websites, fieldName, verifyPattern);
  });

  await runPostUpdateAuditSteps(bulkEditPage, { fieldName, websites, verifyPattern });

  return { websites, selectedValue: selectedValue || value };
}

test.describe('Bulk Edit Publisher Website @regression', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.setTimeout(envConfig.bulkEditTestTimeout);
    testInfo.annotations.push({ type: 'feature', description: 'Bulk Edit Publisher Website' });
  });

  test.describe('TC01 - Bulk Edit Status Publish', () => {
    test('Select Status → Publish → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.STATUS, 'Publish');
    });
  });

  test.describe('TC02 - Bulk Edit Status Disable', () => {
    test('Select Status → Disable → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.STATUS, 'Disable');
    });
  });

  test.describe('TC03 - Bulk Edit Link Type', () => {
    test('Select Link Type → dropdown value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.LINK_TYPE, /.*/, { pickFirst: true });
    });
  });

  test.describe('TC04 - Bulk Edit Link Validity', () => {
    test('Select Link Validity → dropdown value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.LINK_VALIDITY, /.*/, { pickFirst: true });
    });
  });

  test.describe('TC05 - Bulk Edit Estimated Days', () => {
    test('Select Estimated Days → numeric value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.ESTIMATED_DAYS, null);
    });
  });

  test.describe('TC06 - Bulk Edit Backlinks', () => {
    test('Select Backlinks → numeric value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.BACKLINKS, null);
    });
  });

  test.describe('TC07 - Bulk Edit Primary Language', () => {
    test('Select Primary Language → dropdown value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.PRIMARY_LANGUAGE, /.*/, { pickFirst: true });
    });
  });

  test.describe('TC08 - Bulk Edit Tags', () => {
    test('Select Tags → enter tag → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      const tagValue = `regression-${Date.now().toString(36).replace(/[^a-z0-9-]/g, '').slice(-12)}`;
      await runFieldUpdateFlow(bulkEditPage, FIELDS.TAGS, null, {
        tagValue,
        stepValueLabel: `tag: ${tagValue}`
      });
    });
  });

  test.describe('TC09 - Bulk Edit Price', () => {
    test('Select Price → numeric value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.PRICE, null);
    });
  });

  test.describe('TC10 - Bulk Edit Vendor Name', () => {
    test('Select Vendor Name → dropdown value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.VENDOR_NAME, /.*/, { pickFirst: true });
    });
  });

  test.describe('TC11 - Bulk Edit Only Link Insertion Allowed', () => {
    test('Select Only Link Insertion Allowed → toggle → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.ONLY_LINK_INSERTION, null);
    });
  });

  test.describe('TC12 - Bulk Edit Writing Service Not Allowed', () => {
    test('Select Writing Service Not Allowed → toggle → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.WRITING_SERVICE_NOT_ALLOWED, null);
    });
  });

  test.describe('TC13 - Bulk Edit Foreign Anchor Text Allowed', () => {
    test('Select Foreign Anchor Text Allowed → toggle → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.FOREIGN_ANCHOR_TEXT, null);
    });
  });

  test.describe('TC14 - Bulk Edit Is Discourage Search Engines', () => {
    test('Select Is Discourage Search Engines → toggle → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.DISCOURAGE_SEARCH_ENGINES, null);
    });
  });

  test.describe('TC15 - Bulk Edit Article Min Max Length', () => {
    test('Select Article Min Max Length → min/max values → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.ARTICLE_MIN_MAX, null);
    });
  });

  test.describe('TC16 - Bulk Edit Article Min Length', () => {
    test('Select Article Min Length → numeric value → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.ARTICLE_MIN, null);
    });
  });

  test.describe('TC17 - Bulk Edit Article Max Length', () => {
    test('Select Article Max Length → numeric value → Submit → Confirm Submit', async ({
      bulkEditPage
    }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.ARTICLE_MAX, null);
    });
  });

  test.describe('TC18 - Bulk Edit Rules', () => {
    test('Select Rules → rich text value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.RULES, null, {
        rulesText: `Auto bulk rules ${Date.now()}`
      });
    });
  });

  test.describe('TC19 - Bulk Edit Website Note', () => {
    test('Select Website Note → text value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.WEBSITE_NOTE, null, {
        textValue: `Auto website note ${Date.now()}`
      });
    });
  });

  test.describe('TC20 - Bulk Edit Blacklisted', () => {
    test('Select Blacklisted → dropdown value → Submit → Confirm Submit', async ({ bulkEditPage }) => {
      await runFieldUpdateFlow(bulkEditPage, FIELDS.BLACKLISTED, /.*/, { pickFirst: true });
    });
  });
});
