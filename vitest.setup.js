/*
 * FILE:      vitest.setup.js
 * AUTHOR:    M Alhassoun
 * WHAT:      Runs before each test file. Intentionally empty: tests/server-handlers.test.js
 *            installs its own $db, $request, $schedule and renderData mocks.
 * WHY:       vitest.config.js lists a setup file; the FDK runtime globals are mocked per test file.
 * USAGE:     loaded by Vitest automatically
 * DEPENDS:   nothing
 */

// node:test auto-restored t.mock spies; Vitest needs an explicit restore
afterEach(() => { vi.restoreAllMocks(); });
