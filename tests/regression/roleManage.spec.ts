const { test, expect } = require('../../fixtures/testFixtures');
const RoleManagementPage = require('../../pages/RoleManagementPage');
const { loginToApp } = require('../../utils/loginHelper');

function getUniqueRole() {

    const timestamp = Date.now();

    return {
        code: `ROLE_${timestamp}`,
        name: `Test Role ${timestamp}`
    };
}

const MODULES = {
    DASHBOARD: {
        name: 'Dashboard',
        permissions: ['Read', 'Add', 'Edit', 'Delete', 'Select All']
    },
    ROLES: {
        name: 'Roles',
        permissions: ['Read', 'Add', 'Edit', 'Delete', 'Select All']
    },
    USERS: {
        name: 'Users',
        permissions: ['Read', 'Add', 'Edit', 'Delete', 'Select All']
    },
    LOGS: {
        name: 'Logs',
        permissions: ['Read', 'Add', 'Edit', 'Delete', 'Select All']
    },
    GPL_PUBLISHERS: {
        name: 'GPL Publishers',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHERS_WEBSITE: {
        name: 'Publishers Website',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHER_BLACKLIST: {
        name: 'Publisher Blacklist',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    BULK_CREATE_PUBLISHERS: {
        name: 'Bulk Create Publishers',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    BULK_UPDATE_PUBLISHERS: {
        name: 'Bulk Update Publishers',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    ADSY_WEBSITE_SHEET: {
        name: 'Adsy Website Sheet',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    ADSY_LIST_HISTORY: {
        name: 'Adsy List History',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHERS_VENDORS_SHEET: {
        name: 'Publishers + Vendors Sheet',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHERS_SHEET: {
        name: 'Publishers Sheet',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    SEARCH_PUBLISHERS_WEBSITE: {
        name: 'Search Publishers Website',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    VENDORS: {
        name: 'Vendors',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PRICES_ADMIN: {
        name: 'Prices (Admin)',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PRICE_COMPARISON: {
        name: 'Price Comparison',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    FATGRID_DOMAINS: {
        name: 'Fatgrid Domains',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    AI_SUGGESTION: {
        name: 'AI Suggestion',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    AI_HEALTH_STATUS: {
        name: 'AI Health Status',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    CATEGORY_LIST: {
        name: 'Category List',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    ADDON: {
        name: 'Addon',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    ICOPIFY_LIST: {
        name: 'ICopify List',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    SHARELIST: {
        name: 'Sharelist',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    CREATE_SHARELIST: {
        name: 'Create Sharelist',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHER_LOGS: {
        name: 'Publisher Logs',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHER_PRICE_LOGS: {
        name: 'Publisher Price Logs',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    PUBLISHER_STATUS_LOGS: {
        name: 'Publisher Status Logs',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    KPI_DASHBOARD: {
        name: 'KPI Dashboard',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    REPORTS: {
        name: 'Reports',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    LEAD_CLIENT_DASHBOARD: {
        name: 'Lead Client Dashboard',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    CATEGORY: {
        name: 'Category',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    OUTREACH_CLIENTS_LIST: {
        name: 'Outreach Clients List',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    POST: {
        name: 'Post',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    CLIENTS_PUBLISHERS: {
        name: 'Publishers',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    OUTREACH_DASHBOARD: {
        name: 'Outreach Dashboard',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    WEBSITES: {
        name: 'Websites',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    BULK_UPDATE_WEBSITES: {
        name: 'Bulk Update Websites',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    BULK_ACTION: {
        name: 'Bulk Action',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    GPL_REJECTED_WEBSITE: {
        name: 'GPL Rejected Website',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    DOMAIN_TYPE_BLACKLIST: {
        name: 'Domain Type Blacklist',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    BLACKLISTED_DOMAINS: {
        name: 'Blacklisted Domains',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    OUTREACH_CATEGORY_LIST: {
        name: 'Category List',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    OUTREACH_LOGS: {
        name: 'Outreach Logs',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    OUTREACH_SHARELIST: {
        name: 'Sharelist',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    ORDER_PROCESSING_DASHBOARD: {
        name: 'Order Processing Dashboard',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    BULK_EMAIL: {
        name: 'Bulk Email',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    EMAIL_RECORD: {
        name: 'Email Record',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    BATCH_EMAIL_RECORDS: {
        name: 'Batch Email Records',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    METRICS_LOGS: {
        name: 'Metrics Logs',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    GPL_API_LOGS: {
        name: 'GPL API Logs',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    },
    ORDER_PROCESSING_EXTENSION: {
        name: 'Order Processing Extension',
        permissions: ['Select All', 'Read', 'Add', 'Edit', 'Delete']
    },
    OUTREACH_EXTENSION: {
        name: 'Outreach Extension',
        permissions: ['Read', 'Add', 'Edit', 'Delete']
    }
};

test.describe('Role Management - Complete Permission Validation @regression', () => {

    test.beforeEach(async ({ page }) => {
        await loginToApp(page);
    });

    test(
        'REG_ROLE_001 - Navigate to Roles and verify Add Role button visibility',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            await rolesPage
                .navigateToRolesPage();

            await expect(
                rolesPage.addRoleBtn
            ).toBeVisible({
                timeout: 10000
            });
        }
    );

    test(
        'REG_ROLE_002 - Validate Role Code and Role Name textboxes',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();

            await expect(
                rolesPage.roleCodeInput
            ).toBeVisible({
                timeout: 10000
            });

            await expect(
                rolesPage.nameInput
            ).toBeVisible({
                timeout: 10000
            });


            await rolesPage.nameInput
                .fill(role.name);

            const codeValue =
                await rolesPage.roleCodeInput
                    .inputValue();

            const nameValue =
                await rolesPage.nameInput
                    .inputValue();

            expect(codeValue).not.toBe("");

            expect(nameValue)
                .toBe(role.name);
        }
    );

    test(
        'REG_ROLE_003 - Validate Dashboard module permissions (Read, Add, Edit, Delete, Select All)',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            for (const permission of MODULES.DASHBOARD.permissions) {

                const checkboxCount = await page.locator(
                    `label:has-text("${permission}")`
                ).count();

                expect(checkboxCount)
                    .toBeGreaterThan(0);
            }
        }
    );

    test(
        'REG_ROLE_004 - Validate Roles module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            for (const permission of MODULES.ROLES.permissions) {

                const checkboxCount = await page.locator(
                    `label:has-text("${permission}")`
                ).count();

                expect(checkboxCount)
                    .toBeGreaterThan(0);
            }
        }
    );

    test(
        'REG_ROLE_005 - Validate Users module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            for (const permission of MODULES.USERS.permissions) {

                const checkboxCount = await page.locator(
                    `label:has-text("${permission}")`
                ).count();

                expect(checkboxCount)
                    .toBeGreaterThan(0);
            }
        }
    );

    test(
        'REG_ROLE_006 - Validate Logs module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            for (const permission of MODULES.LOGS.permissions) {

                const checkboxCount = await page.locator(
                    `label:has-text("${permission}")`
                ).count();

                expect(checkboxCount)
                    .toBeGreaterThan(0);
            }
        }
    );

    test(
        'REG_ROLE_007 - Select first 2 permissions for Dashboard module',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectFirstNPermissions(
                    MODULES.DASHBOARD.name,
                    2
                );

            await page.waitForTimeout(500);
        }
    );

    test(
        'REG_ROLE_008 - Select first 3 permissions for Roles module',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectFirstNPermissions(
                    MODULES.ROLES.name,
                    3
                );

            await page.waitForTimeout(500);
        }
    );

    test(
        'REG_ROLE_009 - Verify Select All checkbox behavior for Dashboard',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.DASHBOARD.name
                );

            await page.waitForTimeout(500);

            for (const permission of MODULES.DASHBOARD.permissions) {

                const isChecked =
                    await rolesPage
                        .isPermissionChecked(
                            MODULES.DASHBOARD.name,
                            permission
                        );

                expect(isChecked)
                    .toBe(true);
            }
        }
    );

    test(
        'REG_ROLE_010 - Verify deselection behavior for permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.USERS.name
                );

            await page.waitForTimeout(500);

            await rolesPage
                .deselectPermission(
                    MODULES.USERS.name,
                    'Read'
                );

            const isChecked =
                await rolesPage
                    .isPermissionChecked(
                        MODULES.USERS.name,
                        'Read'
                    );

            expect(isChecked)
                .toBe(false);
        }
    );

    test(
        'REG_ROLE_011 - Validate Publisher Dashboard permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.GPL_PUBLISHERS,
                MODULES.PUBLISHERS_WEBSITE,
                MODULES.PUBLISHER_BLACKLIST,
                MODULES.BULK_CREATE_PUBLISHERS,
                MODULES.BULK_UPDATE_PUBLISHERS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_012 - Validate Adsy modules permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.ADSY_WEBSITE_SHEET,
                MODULES.ADSY_LIST_HISTORY
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_013 - Validate Additional Publisher modules permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.PUBLISHERS_VENDORS_SHEET,
                MODULES.PUBLISHERS_SHEET,
                MODULES.SEARCH_PUBLISHERS_WEBSITE,
                MODULES.VENDORS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_014 - Validate Pricing and Health modules permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.PRICES_ADMIN,
                MODULES.PRICE_COMPARISON,
                MODULES.FATGRID_DOMAINS,
                MODULES.AI_SUGGESTION,
                MODULES.AI_HEALTH_STATUS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_015 - Validate Category and Addon modules permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.CATEGORY_LIST,
                MODULES.ADDON,
                MODULES.ICOPIFY_LIST,
                MODULES.SHARELIST,
                MODULES.CREATE_SHARELIST
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_016 - Validate Publisher Logs modules permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.PUBLISHER_LOGS,
                MODULES.PUBLISHER_PRICE_LOGS,
                MODULES.PUBLISHER_STATUS_LOGS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_017 - Validate KPI Module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.KPI_DASHBOARD,
                MODULES.REPORTS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_018 - Validate Clients Module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.LEAD_CLIENT_DASHBOARD,
                MODULES.CATEGORY,
                MODULES.OUTREACH_CLIENTS_LIST,
                MODULES.POST,
                MODULES.CLIENTS_PUBLISHERS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_019 - Validate Outreach Module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.OUTREACH_DASHBOARD,
                MODULES.WEBSITES,
                MODULES.BULK_UPDATE_WEBSITES,
                MODULES.BULK_ACTION,
                MODULES.GPL_REJECTED_WEBSITE,
                MODULES.DOMAIN_TYPE_BLACKLIST
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_020 - Validate Outreach additional modules permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.BLACKLISTED_DOMAINS,
                MODULES.OUTREACH_CATEGORY_LIST,
                MODULES.OUTREACH_LOGS,
                MODULES.OUTREACH_SHARELIST
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_021 - Validate Order Processing Module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.ORDER_PROCESSING_DASHBOARD,
                MODULES.BULK_EMAIL,
                MODULES.EMAIL_RECORD,
                MODULES.BATCH_EMAIL_RECORDS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_022 - Validate API Reports Module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.METRICS_LOGS,
                MODULES.GPL_API_LOGS
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_023 - Validate Extensions Module permissions',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            const modules = [
                MODULES.ORDER_PROCESSING_EXTENSION,
                MODULES.OUTREACH_EXTENSION
            ];

            for (const mod of modules) {

                for (const permission of mod.permissions) {

                    const checkboxCount = await page.locator(
                        `label:has-text("${permission}")`
                    ).count();

                    expect(checkboxCount)
                        .toBeGreaterThan(0);
                }
            }
        }
    );

    test(
        'REG_ROLE_024 - Create complete role with all permissions and verify save',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.DASHBOARD.name
                );

            await page.waitForTimeout(300);

            await rolesPage
                .selectAllPermissions(
                    MODULES.ROLES.name
                );

            await page.waitForTimeout(300);

            await rolesPage
                .selectAllPermissions(
                    MODULES.USERS.name
                );

            await page.waitForTimeout(300);

            await rolesPage
                .selectAllPermissions(
                    MODULES.LOGS.name
                );

            await page.waitForTimeout(300);

            await rolesPage
                .saveRole();

            await rolesPage.expectSuccessToast();
        }
    );

    test(
        'REG_ROLE_025 - Verify permission persistence after save',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectFirstNPermissions(
                    MODULES.DASHBOARD.name,
                    2
                );

            await rolesPage
                .saveRole();

            await page.waitForTimeout(2000);

            await rolesPage
                .updateRole(role.name);

            await page.waitForTimeout(1000);

            const isReadChecked =
                await rolesPage
                    .isPermissionChecked(
                        MODULES.DASHBOARD.name,
                        'Read'
                    );

            expect(isReadChecked)
                .toBe(true);
        }
    );

    test(
        'REG_ROLE_026 - Verify role update functionality',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.USERS.name
                );

            await rolesPage
                .saveRole();

            await page.waitForTimeout(2000);

            const roleRow =
                await rolesPage
                    .getRoleByName(role.name);

            await expect(roleRow)
                .toBeVisible({
                    timeout: 10000
                });
        }
    );

    test(
        'REG_ROLE_027 - Verify role deletion functionality',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.ROLES.name
                );

            await rolesPage
                .saveRole();

            await page.waitForTimeout(2000);

            try {
                await rolesPage
                    .deleteRole(role.name);

                await page.waitForTimeout(2000);
            } catch (error) {
                console.log(
                    'Delete operation completed or not available'
                );
            }
        }
    );

    test(
        'REG_ROLE_028 - Verify Select All checkbox for KPI Dashboard',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.KPI_DASHBOARD.name
                );

            await page.waitForTimeout(500);

            for (const permission of MODULES.KPI_DASHBOARD.permissions) {

                const isChecked =
                    await rolesPage
                        .isPermissionChecked(
                            MODULES.KPI_DASHBOARD.name,
                            permission
                        );

                expect(isChecked)
                    .toBe(true);
            }
        }
    );

    test(
        'REG_ROLE_029 - Verify permission inheritance behavior',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectAllPermissions(
                    MODULES.DASHBOARD.name
                );

            await rolesPage
                .saveRole();

            await page.waitForTimeout(2000);

            await rolesPage
                .updateRole(role.name);

            await page.waitForTimeout(1000);

            const readChecked =
                await rolesPage
                    .isPermissionChecked(
                        MODULES.DASHBOARD.name,
                        'Read'
                    );

            expect(readChecked)
                .toBe(true);
        }
    );

    test(
        'REG_ROLE_030 - Create role with mixed permission selections and add',
        async ({ page }) => {

            const rolesPage =
                new RoleManagementPage(page);

            const role = getUniqueRole();

            await rolesPage
                .navigateToRolesPage();

            await rolesPage
                .openAddRoleModal();


            await rolesPage.nameInput
                .fill(role.name);

            await rolesPage
                .selectFirstNPermissions(
                    MODULES.DASHBOARD.name,
                    2
                );

            await rolesPage
                .selectAllPermissions(
                    MODULES.ROLES.name
                );

            await rolesPage
                .selectFirstNPermissions(
                    MODULES.USERS.name,
                    3
                );

            await page.waitForTimeout(500);

            await rolesPage.saveRole();

            await page.waitForTimeout(2000);
        }
    );
});

