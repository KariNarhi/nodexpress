/**
 * @file Throwaway databases with fixed names, dropped by the tests.
 * The app's own database (nodexpressDB) is never used.
 */

/** Used by the Vitest integration tests. */
export const INTEGRATION_DATABASE = "mongodb://localhost:27017/nodexpress_test";
/** Used by the Playwright tests. */
export const BROWSER_DATABASE = "mongodb://localhost:27017/nodexpress_e2e";
