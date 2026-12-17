/*
 * FILE:      vitest.config.js
 * AUTHOR:    M Alhassoun
 * WHAT:      Vitest config used by `fdk unit-test` (manifest script fdk-unit-test).
 * WHY:       Freshworks Marketplace requires fdk unit-test coverage >= 80% (statements,
 *            branches, functions, lines) and `fdk test` (mocha) is deprecated.
 * USAGE:     fdk unit-test   (or: npx vitest run --coverage)
 * DEPENDS:   vitest, @vitest/coverage-v8
 */
// CommonJS config (package.json has no type: module)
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
      // only the shipped serverless file is measured, tests/lib is test-only
      include: ['server/server.js']
    }
  }
});
