/*
 * FILE:      vitest.setup.js
 * CREATED:   2026-11-19 21:52 +03
 * TASK:      #1564
 * AUTHOR:    M Alhassoun
 * WHAT:      Runs before each test file. Intentionally empty: tests/server-handlers.test.js
 *            installs its own $db, $request, $schedule and renderData mocks.
 * WHY:       vitest.config.js lists a setup file; the FDK runtime globals are mocked per test file.
 * USAGE:     loaded by Vitest automatically
 * DEPENDS:   nothing
 */

// 2026-11-19 21:56 +03: node:test auto-restored t.mock spies; Vitest needs an explicit restore, #1564
afterEach(() => { vi.restoreAllMocks(); });
