/*
 * FILE:      vitest.config.js
 * CREATED:   2026-11-19 21:52 +03
 * TASK:      #1564
 * AUTHOR:    M Alhassoun
 * WHAT:      Vitest config used by `fdk unit-test` (manifest script fdk-unit-test).
 * WHY:       Freshworks Marketplace requires fdk unit-test coverage >= 80% (statements,
 *            branches, functions, lines) and `fdk test` (mocha) is deprecated.
 * USAGE:     fdk unit-test   (or: npx vitest run --coverage)
 * DEPENDS:   vitest, @vitest/coverage-v8
 */
// 2026-11-19 22:08 +03: CommonJS config (package.json has no type: module), #1564
const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./vitest.setup.js'],
    include: ['tests/**/*.test.js'],
    exclude: ['node_modules/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage/unit',
      // 2026-11-19 21:52 +03: only the shipped serverless file is measured, tests/lib is test-only, #1564
      include: ['server/server.js']
    }
  }
});
