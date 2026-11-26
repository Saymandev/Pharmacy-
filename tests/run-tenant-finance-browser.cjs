/* eslint @typescript-eslint/no-require-imports: "off" -- Shop Finance runs against the real Next BFF. */
process.env.TENANT_FINANCE_TEST='1';require('./tenant-workspace.browser.cjs');
