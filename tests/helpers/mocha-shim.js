/**
 * FILE:      tests/helpers/mocha-shim.js
 * CREATED:   2026-11-19 22:02 +03
 * TASK:      #1564
 * AUTHOR:    M Alhassoun
 * WHAT:      Lets the old FDK-mocha tests (this.invoke / this.stub / before / after) run
 *            under Vitest without rewriting their bodies.
 * WHY:       `fdk test` is deprecated; `fdk unit-test` runs Vitest only. The mocha suite
 *            drives every event and SMI handler in server/server.js, so it carries most of
 *            the coverage and is reused as is.
 * USAGE:     require('./helpers/mocha-shim') as the first line of the test file.
 * DEPENDS:   vitest globals (globals: true in vitest.config.js), server/server.js
 */
'use strict';

// FDK sandbox globals that the handlers use; spied on by ctx.stub().
global.$db = global.$db || { get() {}, set() {}, delete() {} };
global.$request = global.$request || { invokeTemplate() {} };
global.$schedule = global.$schedule || { create() {}, delete() {} };

const handlers = require('../../server/server');
const realDescribe = global.describe;
const realIt = global.it;
const ctx = {};

// sinon-like stub over vi.spyOn
ctx.stub = function (obj, prop) {
  const target = typeof obj === 'string' ? global[obj] : obj; // FDK stub() takes the global's name
  const spy = vi.spyOn(target, prop);
  return {
    resolves: (v) => spy.mockResolvedValue(v),
    rejects: (e) => spy.mockRejectedValue(e),
    callsFake: (fn) => spy.mockImplementation(fn),
    restore: () => spy.mockRestore()
  };
};

// Same contract as FDK mocha invoke: run the handler, capture renderData, never throw on a handler error.
ctx.invoke = async function (name, args) {
  let rendered;
  global.renderData = (err, data) => { rendered = { err, data }; };
  // manifest maps event names to <event>Handler functions (FDK invoke resolves this)
  const fn = handlers[name] || handlers[name + 'Handler'];
  const out = await fn(args);
  return rendered || out;
};

global.before = (fn) => beforeAll(() => fn.call(ctx));
global.after = (fn) => afterAll(() => fn.call(ctx));
global.describe = (name, fn) => realDescribe(name, () => fn.call(ctx));
global.it = (name, fn) => realIt(name, (tc) => {
  ctx.skip = (reason) => tc.skip(reason);
  return fn.call(ctx);
});
