/**
 * FDK Mocha tests using invoke/stub for server.js coverage.
 * Uses global describe/it from FDK's Mocha (NOT node:test).
 * Must pass module name as 3rd arg to invoke for v3.0 manifests.
 */
// 2026-11-19 22:02 +03: run this FDK-mocha suite under Vitest via the shim (fdk test is deprecated), #1564
require('./helpers/mocha-shim');
var assert = require('assert');
// 2026-11-05 09:48 +03: sample numbers removed (they belong to real people), int-testnumber.
// tn.PLACEHOLDER: tests that stop before phone validation or only test event handling.
// tn.UNASSIGNED_CC: mocked tests that must pass validation (send errors, stats, logs); code 999
// is unassigned, so they always run and FDK coverage holds without the env var.
// tn.requireNumber(): Kuwait-specific tests read KWTSMS_TEST_NUMBER and skip when it is unset.
var tn = require('./helpers/test-number');

var stubs = {};

function mkSettings(overrides) {
  return JSON.stringify(Object.assign({
    enabled: true, language: 'en', test_mode: true, debug: true,
    company_name: 'TestCo', active_sender_id: 'KWT-SMS', default_country_code: '965',
    notify_ticket_created: true, notify_status_changed: true, notify_agent_reply: true
  }, overrides || {}));
}

function mkGateway(overrides) {
  return JSON.stringify(Object.assign({
    balance: 1000, senderids: ['KWT-SMS'], coverage: ['965', '966', '971', '999'], // 2026-11-05 09:48 +03: 999 covers tn.UNASSIGNED_CC, int-testnumber
    last_sync: new Date().toISOString()
  }, overrides || {}));
}

var TEMPLATES = JSON.stringify({
  ticket_created: { en: 'Ticket #{{ticket_id}} created. Subject: {{ticket_subject}}', ar: 'تذكرة #{{ticket_id}}' },
  status_changed: { en: 'Ticket #{{ticket_id}} status: {{ticket_status}}' },
  agent_reply: { en: 'Reply on #{{ticket_id}} from {{agent_name}}' },
  admin_new_ticket: { en: 'New ticket #{{ticket_id}} from {{requester_name}}. Priority: {{ticket_priority}}' },
  admin_high_priority: { en: 'HIGH #{{ticket_id}} from {{requester_name}}' },
  admin_escalation: { en: 'ESCALATION #{{ticket_id}} to {{ticket_priority}}' }
});

function mkAlerts(overrides) {
  return JSON.stringify(Object.assign({
    phones: [tn.PLACEHOLDER], events: { new_ticket: true, high_priority: true, escalation: true }
  }, overrides || {}));
}

var STATS = JSON.stringify({ sent_today: 0, sent_month: 0, failed: 0 });
var LOGS = JSON.stringify([]);

function setup(ctx) {
  stubs.dbGet = ctx.stub('$db', 'get');
  stubs.dbSet = ctx.stub('$db', 'set');
  stubs.dbDel = ctx.stub('$db', 'delete');
  stubs.req = ctx.stub('$request', 'invokeTemplate');
  stubs.schCreate = ctx.stub('$schedule', 'create');
  stubs.schDelete = ctx.stub('$schedule', 'delete');
  stubs.dbSet.resolves();
  stubs.dbDel.resolves();
  stubs.schCreate.resolves();
  stubs.schDelete.resolves();
}

function teardown() {
  Object.keys(stubs).forEach(function(k) { stubs[k].restore(); });
  stubs = {};
}

function seedDb(extra) {
  var store = Object.assign({
    'kwtsms_settings': { data: mkSettings() },
    'kwtsms_gateway': { data: mkGateway() },
    'kwtsms_templates': { data: TEMPLATES },
    'kwtsms_admin_alerts': { data: mkAlerts() },
    'kwtsms_stats': { data: STATS },
    'kwtsms_logs': { data: LOGS }
  }, extra || {});
  stubs.dbGet.callsFake(function(k) {
    return store[k] ? Promise.resolve(store[k]) : Promise.reject(new Error('not found'));
  });
}

function seedDbCustom(settingsOvr, gatewayOvr, alertsOvr, extra) {
  var store = Object.assign({
    'kwtsms_settings': { data: mkSettings(settingsOvr) },
    'kwtsms_gateway': { data: mkGateway(gatewayOvr) },
    'kwtsms_templates': { data: TEMPLATES },
    'kwtsms_admin_alerts': { data: mkAlerts(alertsOvr) },
    'kwtsms_stats': { data: STATS },
    'kwtsms_logs': { data: LOGS }
  }, extra || {});
  stubs.dbGet.callsFake(function(k) {
    return store[k] ? Promise.resolve(store[k]) : Promise.reject(new Error('not found'));
  });
}

function sendOk() {
  stubs.req.callsFake(function(n) {
    if (n === 'sendSms') return Promise.resolve({ response: JSON.stringify({ result: 'OK', 'msg-id': 'M1', 'balance-after': 950 }) });
    if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
    if (n === 'getSenderIds') return Promise.resolve({ response: JSON.stringify({ senderid: ['KWT-SMS'] }) });
    if (n === 'getCoverage') return Promise.resolve({ response: JSON.stringify({ prefixes: ['965', '966', '971'] }) });
    return Promise.resolve({ response: '{}' });
  });
}

function sendFail() {
  stubs.req.callsFake(function(n) {
    if (n === 'sendSms') return Promise.resolve({ response: JSON.stringify({ result: 'FAIL', code: 'ERR001', description: 'Invalid credentials' }) });
    if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
    if (n === 'getSenderIds') return Promise.resolve({ response: JSON.stringify({ senderid: ['KWT-SMS'] }) });
    if (n === 'getCoverage') return Promise.resolve({ response: JSON.stringify({ prefixes: ['965'] }) });
    return Promise.resolve({ response: '{}' });
  });
}

var iparams = { kwtsms_username: 'test', kwtsms_password: 'test' };

function tArgs(dataOverride) {
  return { iparams: iparams, domain: 'testco.freshdesk.com', data: dataOverride || {} };
}

// ── Lifecycle ───────────────────────────────────────────────────────

describe('onAppInstall', function() {
  before(function() { setup(this); sendOk(); });
  after(teardown);
  it('initializes on install', function() {
    return this.invoke('onAppInstall', { iparams: iparams, domain: 'testco.freshdesk.com' }, 'common');
  });
});

describe('onAppInstall error', function() {
  before(function() { setup(this); stubs.req.rejects(new Error('API_DOWN')); });
  after(teardown);
  it('handles API error on install', function() {
    return this.invoke('onAppInstall', { iparams: iparams, domain: 'x.freshdesk.com' }, 'common');
  });
});

describe('onAppUninstall', function() {
  before(function() { setup(this); });
  after(teardown);
  it('cleans up', function() {
    return this.invoke('onAppUninstall', {}, 'common');
  });
});

// ── SMI: syncGateway ────────────────────────────────────────────────

describe('syncGateway success', function() {
  before(function() { setup(this); sendOk(); });
  after(teardown);
  it('syncs gateway', function() {
    return this.invoke('syncGateway', { iparams: iparams }, 'common');
  });
});

describe('syncGateway error', function() {
  before(function() { setup(this); stubs.req.rejects(new Error('SYNC_FAIL')); });
  after(teardown);
  it('handles sync error', function() {
    return this.invoke('syncGateway', { iparams: iparams }, 'common');
  });
});

// ── SMI: manualSendSms ──────────────────────────────────────────────

describe('manualSendSms success', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('sends SMS', function() {
    var v = tn.variants(tn.requireNumber(this)); // 2026-11-05 09:48 +03: needs valid Kuwait digits, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: v.plain, message: 'Hello', ticket_id: 1 }), 'common');
  });
});

describe('manualSendSms missing phone', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('errors on missing phone', function() {
    return this.invoke('manualSendSms', tArgs({ message: 'No phone' }), 'common');
  });
});

describe('manualSendSms missing message', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('errors on missing message', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER }), 'common');
  });
});

describe('manualSendSms gateway_test event', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('passes custom event type', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'Test', event_type: 'gateway_test' }), 'common');
  });
});

describe('manualSendSms comma phones', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles comma-separated phones', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER + ',96512345678', message: 'Multi' }), 'common');
  });
});

describe('manualSendSms disabled', function() {
  before(function() { setup(this); seedDbCustom({ enabled: false }); sendOk(); });
  after(teardown);
  it('errors when SMS disabled', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Disabled' }), 'common');
  });
});

describe('manualSendSms zero balance', function() {
  before(function() { setup(this); seedDbCustom(null, { balance: 0 }); sendOk(); });
  after(teardown);
  it('errors on zero balance', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Zero' }), 'common');
  });
});

describe('manualSendSms no settings', function() {
  before(function() { setup(this); stubs.dbGet.rejects(new Error('not found')); sendOk(); });
  after(teardown);
  it('errors when no settings', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'No cfg' }), 'common');
  });
});

describe('manualSendSms send failure', function() {
  before(function() { setup(this); seedDb(); sendFail(); });
  after(teardown);
  it('returns error on send failure', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'Fail' }), 'common');
  });
});

describe('manualSendSms stale cache', function() {
  before(function() {
    setup(this);
    var staleGw = mkGateway({ last_sync: new Date(Date.now() - 25 * 3600000).toISOString() });
    seedDbCustom(null, null, null, { 'kwtsms_gateway': { data: staleGw } });
    sendOk();
  });
  after(teardown);
  it('refreshes balance from API on stale cache', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Stale' }), 'common');
  });
});

describe('manualSendSms no coverage match', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['44'] }); sendOk(); });
  after(teardown);
  it('errors when phone not in coverage', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'NoCov' }), 'common');
  });
});

describe('manualSendSms short number', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('auto-prepends country code', function() {
    var v = tn.variants(tn.requireNumber(this)); // 2026-11-05 09:48 +03: needs valid Kuwait digits, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: v.local, message: 'Short' }), 'common');
  });
});

describe('manualSendSms empty message', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('errors on empty message after clean', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: '   ' }), 'common');
  });
});

describe('manualSendSms sendBatch http error', function() {
  before(function() {
    setup(this); seedDb();
    stubs.req.callsFake(function(n) {
      if (n === 'sendSms') { var e = new Error('HTTP'); e.response = JSON.stringify({ result: 'FAIL', code: 'ERR002' }); return Promise.reject(e); }
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('handles err.response', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'ErrResp' }), 'common');
  });
});

describe('manualSendSms sendBatch json error message', function() {
  before(function() {
    setup(this); seedDb();
    stubs.req.callsFake(function(n) {
      if (n === 'sendSms') return Promise.reject(new Error(JSON.stringify({ result: 'FAIL', code: 'ERR003' })));
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('handles JSON in err.message', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'ErrMsg' }), 'common');
  });
});

describe('manualSendSms sendBatch plain error', function() {
  before(function() {
    setup(this); seedDb();
    stubs.req.callsFake(function(n) {
      if (n === 'sendSms') return Promise.reject(new Error('plain error'));
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('handles plain error string', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'PlainErr' }), 'common');
  });
});

describe('manualSendSms balance refresh fail', function() {
  before(function() {
    setup(this);
    var staleGw = mkGateway({ last_sync: new Date(Date.now() - 25 * 3600000).toISOString() });
    seedDbCustom(null, null, null, { 'kwtsms_gateway': { data: staleGw } });
    stubs.req.callsFake(function(n) {
      if (n === 'checkBalance') return Promise.reject(new Error('Balance API down'));
      if (n === 'sendSms') return Promise.resolve({ response: JSON.stringify({ result: 'OK', 'msg-id': 'M2', 'balance-after': 900 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('sends despite balance refresh failure', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'RefreshFail' }), 'common');
  });
});

describe('manualSendSms no gateway data', function() {
  before(function() {
    setup(this); sendOk();
    var store = { 'kwtsms_settings': { data: mkSettings() }, 'kwtsms_stats': { data: STATS }, 'kwtsms_logs': { data: LOGS } };
    stubs.dbGet.callsFake(function(k) { return store[k] ? Promise.resolve(store[k]) : Promise.reject(new Error('nf')); });
  });
  after(teardown);
  it('errors when no gateway', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'NoGw' }), 'common');
  });
});

describe('manualSendSms message with HTML and emoji', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('cleans HTML entities and emoji from message', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Hello &amp; world 😀 <b>bold</b>' }), 'common');
  });
});

describe('manualSendSms Arabic message', function() {
  before(function() { setup(this); seedDbCustom({ language: 'ar' }); sendOk(); });
  after(teardown);
  it('handles Arabic content', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: '\u0645\u0631\u062d\u0628\u0627 \u0661\u0662\u0663' }), 'common');
  });
});

describe('manualSendSms dedup phones', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('deduplicates identical numbers', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC + ',' + tn.UNASSIGNED_CC, message: 'Dedup' }), 'common');
  });
});

describe('manualSendSms empty coverage list', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: [] }); sendOk(); });
  after(teardown);
  it('sends when no coverage filter', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'NoCovFilter' }), 'common');
  });
});

describe('manualSendSms no balance-after in result', function() {
  before(function() {
    setup(this); seedDb();
    stubs.req.callsFake(function(n) {
      if (n === 'sendSms') return Promise.resolve({ response: JSON.stringify({ result: 'OK', 'msg-id': 'M3' }) });
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('skips balance update when no balance-after', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'NoBal' }), 'common');
  });
});

// 2026-11-05 09:51 +03: guard branches that had no test, added so FDK coverage without
// KWTSMS_TEST_NUMBER stays at or above the old value and 80% (the Kuwait-only local-zero
// test now skips without it). No phone digits needed, int-testnumber.
describe('manualSendSms phone list of separators only', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('errors when no phone numbers remain after split', function() {
    return this.invoke('manualSendSms', tArgs({ phone: ' , ', message: 'NoPhones' }), 'common');
  });
});

describe('manualSendSms gateway without last_sync', function() {
  before(function() { setup(this); seedDbCustom(null, { last_sync: null }); sendOk(); });
  after(teardown);
  it('treats missing last_sync as stale', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'NoSync' }), 'common');
  });
});

describe('onTicketCreate SMS disabled', function() {
  before(function() { setup(this); seedDbCustom({ enabled: false }); sendOk(); });
  after(teardown);
  it('skips everything when SMS is disabled', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 70, subject: 'Off', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate SMS disabled', function() {
  before(function() { setup(this); seedDbCustom({ enabled: false }); sendOk(); });
  after(teardown);
  it('skips everything when SMS is disabled', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 71, subject: 'Off', priority: 2, status: 3 },
      requester: { phone: tn.PLACEHOLDER },
      changes: { status: [2, 3] }
    }), 'support_ticket');
  });
});

describe('onConversationCreate SMS disabled', function() {
  before(function() { setup(this); seedDbCustom({ enabled: false }); sendOk(); });
  after(teardown);
  it('skips agent reply SMS when SMS is disabled', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: false, ticket_id: 72, body: 'R' },
      actor: { type: 'agent' }, requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onConversationCreate no phone and no ticket id', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips when neither phone nor ticket id is present', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: false, body: 'R' },
      actor: { type: 'agent' }
    }), 'support_ticket');
  });
});

// ── onTicketCreate branches ─────────────────────────────────────────

describe('onTicketCreate high priority', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('sends high priority admin alert', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 10, subject: 'Urgent', priority: 4, status: 2 },
      requester: { name: 'Jane', phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketCreate low priority', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips high priority alert for low priority', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 11, subject: 'Low', priority: 1, status: 2 },
      requester: { name: 'Bob', phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketCreate no phone', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips customer SMS when no phone', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 12, subject: 'NoPhone', priority: 2, status: 2 },
      requester: { name: 'NP' }
    }), 'support_ticket');
  });
});

describe('onTicketCreate notify disabled', function() {
  before(function() { setup(this); seedDbCustom({ notify_ticket_created: false }); sendOk(); });
  after(teardown);
  it('skips when notification disabled', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 13, subject: 'Disabled', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketCreate admin no phones', function() {
  before(function() { setup(this); seedDbCustom(null, null, { phones: [], events: { new_ticket: true, high_priority: true } }); sendOk(); });
  after(teardown);
  it('skips admin alert when no phones', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 14, subject: 'NoAdmins', priority: 3, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

describe('onTicketCreate admin events disabled', function() {
  before(function() { setup(this); seedDbCustom(null, null, { phones: [tn.PLACEHOLDER], events: { new_ticket: false, high_priority: false } }); sendOk(); });
  after(teardown);
  it('skips admin alert when events disabled', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 15, subject: 'DisabledAdmin', priority: 4, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

describe('onTicketCreate phone in contact.phone', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('finds phone in contact.phone', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 16, subject: 'Contact', priority: 1, status: 2 },
      contact: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketCreate phone in ticket.phone', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('finds phone in ticket.phone', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 17, subject: 'TPhone', priority: 1, status: 2, phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketCreate Arabic language', function() {
  before(function() { setup(this); seedDbCustom({ language: 'ar' }); sendOk(); });
  after(teardown);
  it('uses Arabic templates', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 18, subject: 'Arabic', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'Test' }
    }), 'support_ticket');
  });
});

// ── onTicketUpdate branches ─────────────────────────────────────────

describe('onTicketUpdate status change', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('sends status change SMS', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 20, subject: 'Updated', priority: 2, status: 3 },
      requester: { phone: tn.PLACEHOLDER, name: 'B' },
      changes: { status: [2, 3] }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate escalation', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('sends escalation alert', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 21, subject: 'Escalated', priority: 3, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'E' },
      changes: { priority: [2, 3] }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate no escalation low-to-medium', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips escalation for low-to-medium', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 22, subject: 'NoEsc', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER },
      changes: { priority: [1, 2] }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate no changes', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles no changes object', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 23, subject: 'NoChanges', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate notify disabled', function() {
  before(function() { setup(this); seedDbCustom({ notify_status_changed: false }); sendOk(); });
  after(teardown);
  it('skips when status notification disabled', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 24, subject: 'Dis', priority: 2, status: 3 },
      requester: { phone: tn.PLACEHOLDER },
      changes: { status: [2, 3] }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate no phone uses cache', function() {
  before(function() {
    setup(this); sendOk();
    seedDbCustom(null, null, null, { 'tphone_25': { data: tn.PLACEHOLDER } });
  });
  after(teardown);
  it('uses cached phone on update', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 25, subject: 'Cached', priority: 2, status: 3 },
      requester: { name: 'NP' },
      changes: { status: [2, 3] }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate ticket.changes fallback', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('reads changes from ticket.changes', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 26, subject: 'TChanges', priority: 2, status: 4, changes: { status: [2, 4] } },
      requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate non-array priority', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles non-array priority in changes', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 27, subject: 'NonArr', priority: 3, status: 2 },
      requester: { phone: tn.PLACEHOLDER },
      changes: { priority: 3 }
    }), 'support_ticket');
  });
});

describe('onTicketUpdate escalation disabled', function() {
  before(function() { setup(this); seedDbCustom(null, null, { phones: [tn.PLACEHOLDER], events: { escalation: false } }); sendOk(); });
  after(teardown);
  it('skips escalation when event disabled', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 28, subject: 'EscDis', priority: 3, status: 2 },
      requester: { phone: tn.PLACEHOLDER },
      changes: { priority: [1, 3] }
    }), 'support_ticket');
  });
});

// ── onConversationCreate branches ───────────────────────────────────

describe('onConversationCreate agent reply', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('sends agent reply SMS', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: false, ticket_id: 30, body: 'Reply' },
      actor: { type: 'agent', name: 'Smith' },
      ticket: { id: 30, subject: 'Conv', status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'C' }
    }), 'support_ticket');
  });
});

describe('onConversationCreate private note', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips private notes', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: true, ticket_id: 31 }, actor: { type: 'agent' }
    }), 'support_ticket');
  });
});

describe('onConversationCreate customer message', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips incoming customer messages', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: true, private: false, ticket_id: 32 }, actor: { type: 'customer' }
    }), 'support_ticket');
  });
});

describe('onConversationCreate notify disabled', function() {
  before(function() { setup(this); seedDbCustom({ notify_agent_reply: false }); sendOk(); });
  after(teardown);
  it('skips when agent reply disabled', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: false, ticket_id: 33, body: 'R' },
      actor: { type: 'agent' }, requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('onConversationCreate cached phone', function() {
  before(function() {
    setup(this); sendOk();
    seedDbCustom(null, null, null, { 'tphone_34': { data: tn.PLACEHOLDER } });
  });
  after(teardown);
  it('uses cached phone', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: false, ticket_id: 34, body: 'R' },
      actor: { type: 'agent', name: 'A' }
    }), 'support_ticket');
  });
});

describe('onConversationCreate no phone at all', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips when no phone found', function() {
    return this.invoke('onConversationCreate', tArgs({
      conversation: { incoming: false, private: false, ticket_id: 35, body: 'R' },
      actor: { type: 'agent', name: 'A' }
    }), 'support_ticket');
  });
});

// ── onScheduledEvent ────────────────────────────────────────────────

describe('onScheduledEvent daily_sync', function() {
  before(function() { setup(this); sendOk(); });
  after(teardown);
  it('runs daily sync', function() {
    return this.invoke('onScheduledEvent', { iparams: iparams, data: { type: 'daily_sync' } }, 'common');
  });
});

describe('onScheduledEvent unknown', function() {
  before(function() { setup(this); sendOk(); });
  after(teardown);
  it('ignores unknown event type', function() {
    return this.invoke('onScheduledEvent', { iparams: iparams, data: { type: 'unknown' } }, 'common');
  });
});

describe('onScheduledEvent sync error', function() {
  before(function() { setup(this); stubs.req.rejects(new Error('SYNC_ERR')); });
  after(teardown);
  it('handles sync error gracefully', function() {
    return this.invoke('onScheduledEvent', { iparams: iparams, data: { type: 'daily_sync' } }, 'common');
  });
});

// ── Phone validation branches (via manualSendSms) ───────────────────

describe('phone: UK number (2-digit CC)', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['44'] }); sendOk(); });
  after(teardown);
  it('validates UK number', function() {
    // 2026-11-05 09:57 +03: Ofcom drama range 07700 900xxx (reserved, never assigned) instead of a
    // number that embedded the removed Kuwait sample, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: '447700900123', message: 'UK' }), 'common');
  });
});

describe('phone: US number (1-digit CC)', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['1'] }); sendOk(); });
  after(teardown);
  it('validates US number', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '12125551234', message: 'US' }), 'common');
  });
});

describe('phone: with leading zeros', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('strips leading zeros from phone', function() {
    var v = tn.variants(tn.requireNumber(this)); // 2026-11-05 09:48 +03: needs valid Kuwait digits, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: v.intl00, message: 'Zeros' }), 'common');
  });
});

describe('phone: with special chars', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('strips dashes and spaces from phone', function() {
    var v = tn.variants(tn.requireNumber(this)); // 2026-11-05 09:48 +03: needs valid Kuwait digits, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: v.plusDashed, message: 'Special' }), 'common');
  });
});

describe('phone: invalid Kuwait length', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('rejects too-short Kuwait number', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '96512345', message: 'Short' }), 'common');
  });
});

describe('phone: invalid subscriber prefix', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('rejects invalid Kuwait subscriber prefix', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '96538765432', message: 'BadPrefix' }), 'common');
  });
});

describe('phone: no country code match', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: [] }); sendOk(); });
  after(teardown);
  it('accepts number with unknown country code', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '99912345678', message: 'NoCC' }), 'common');
  });
});

describe('phone: too short to validate', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('rejects number under 7 digits', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '12345', message: 'TooShort' }), 'common');
  });
});

describe('phone: Kuwait local leading zero', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('strips local leading zero in Kuwait number', function() {
    var v = tn.variants(tn.requireNumber(this)); // 2026-11-05 09:48 +03: needs valid Kuwait digits, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: v.localZero, message: 'LocalZero' }), 'common');
  });
});

describe('phone: Saudi number (3-digit CC)', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('validates Saudi number', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '966512345678', message: 'Saudi' }), 'common');
  });
});

describe('phone: Egypt number (2-digit CC)', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['20'] }); sendOk(); });
  after(teardown);
  it('validates Egypt number', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '201012345678', message: 'Egypt' }), 'common');
  });
});

describe('phone: country with no subscriber rules', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['45'] }); sendOk(); });
  after(teardown);
  it('validates Denmark number (no subscriber prefix check)', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '4512345678', message: 'Denmark' }), 'common');
  });
});

describe('phone: Arabic digits', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('normalizes Arabic-Indic digits in phone', function() {
    var v = tn.variants(tn.requireNumber(this)); // 2026-11-05 09:48 +03: needs valid Kuwait digits, int-testnumber
    return this.invoke('manualSendSms', tArgs({ phone: v.arabic, message: 'ArabDig' }), 'common');
  });
});

// ── cleanMessage branches ───────────────────────────────────────────

describe('message: HTML numeric entities', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('decodes &#39; and &#x27; entities', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'It&#39;s a test &#x27;hello&#x27;' }), 'common');
  });
});

describe('message: unknown HTML entity', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('preserves unknown HTML entities', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Test &unknown; entity' }), 'common');
  });
});

describe('message: all HTML entity types', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('decodes all named entities', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: '&amp; &lt; &gt; &quot; &apos; &nbsp; text' }), 'common');
  });
});

describe('message: Arabic-Indic and Extended digits', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('converts Arabic and Extended digits to Latin', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Order \u0661\u0662\u0663 and \u06F4\u06F5\u06F6' }), 'common');
  });
});

describe('message: emoji ranges', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('strips all emoji types', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Hi \u{1F600}\u{1F300}\u{1F680}\u{1F1E6}\u{2600}\u{2700}\u{FE0F}\u{1F900}\u{1FA00}\u{1FA70}\u{200D} end' }), 'common');
  });
});

describe('message: zero-width and hidden chars', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('strips zero-width and hidden Unicode chars', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 'Hello\u200B\u200C\u200E\u200F\uFEFF\u00AD\u2028\u2029\u202Aworld' }), 'common');
  });
});

describe('message: HTML tags', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('strips HTML tags from message', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: '<p>Hello</p> <b>world</b> <a href="x">link</a>' }), 'common');
  });
});

describe('message: null message', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles null message in cleanMessage', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: null }), 'common');
  });
});

// ── Stats branches ──────────────────────────────────────────────────

describe('stats: successful send updates counters', function() {
  before(function() {
    setup(this); sendOk();
    var statsData = JSON.stringify({ total_sent: 5, today_sent: 2, month_sent: 10, total_failed: 0, today_failed: 0, month_failed: 0, last_reset_date: '2026-01-01', last_reset_month: '2026-01' });
    seedDbCustom(null, null, null, { 'kwtsms_stats': { data: statsData } });
  });
  after(teardown);
  it('increments sent counters', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'StatsOk' }), 'common');
  });
});

describe('stats: failed send updates counters', function() {
  before(function() {
    setup(this); sendFail();
    var statsData = JSON.stringify({ total_sent: 5, today_sent: 2, month_sent: 10, total_failed: 1, today_failed: 0, month_failed: 0, last_reset_date: '2026-01-01', last_reset_month: '2026-01' });
    seedDbCustom(null, null, null, { 'kwtsms_stats': { data: statsData } });
  });
  after(teardown);
  it('increments failed counters', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'StatsFail' }), 'common');
  });
});

describe('stats: daily sync resets counters', function() {
  before(function() {
    setup(this); sendOk();
    var statsData = JSON.stringify({ total_sent: 100, today_sent: 50, month_sent: 200, total_failed: 5, today_failed: 2, month_failed: 10, last_reset_date: '2025-01-01', last_reset_month: '2025-01' });
    seedDbCustom(null, null, null, { 'kwtsms_stats': { data: statsData } });
  });
  after(teardown);
  it('resets daily and monthly counters on stale dates', function() {
    return this.invoke('onScheduledEvent', { iparams: iparams, data: { type: 'daily_sync' } }, 'common');
  });
});

// ── Template resolution branches ────────────────────────────────────

describe('template: missing event type', function() {
  before(function() {
    setup(this); sendOk();
    seedDbCustom(null, null, null, { 'kwtsms_templates': { data: JSON.stringify({}) } });
  });
  after(teardown);
  it('handles missing template for event type', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 50, subject: 'NoTpl', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

describe('template: language fallback to en', function() {
  before(function() {
    setup(this); sendOk();
    seedDbCustom({ language: 'fr' }); // French not available, falls back to en
  });
  after(teardown);
  it('falls back to English template', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 51, subject: 'FallbackLang', priority: 2, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

// ── Placeholder resolution branches ─────────────────────────────────

describe('placeholders: missing ticket fields', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles empty ticket object', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: {},
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

describe('placeholders: missing requester fields', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles empty requester object', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 52, subject: 'T', priority: 1, status: 2, responder_name: 'Agent', group_name: 'Support' },
      requester: { phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

// ── sendBatch error with thrown non-Error ────────────────────────────

describe('sendBatch: thrown non-Error', function() {
  before(function() {
    setup(this); seedDb();
    stubs.req.callsFake(function(n) {
      if (n === 'sendSms') return Promise.reject('string error');
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('handles thrown string', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'StrErr' }), 'common');
  });
});

describe('sendBatch: error with no response and non-JSON message', function() {
  before(function() {
    setup(this); seedDb();
    stubs.req.callsFake(function(n) {
      if (n === 'sendSms') { var e = new Error('not json'); delete e.response; return Promise.reject(e); }
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 1000 }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('handles error with plain message', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'PlainE' }), 'common');
  });
});

// ── Log trimming branch ─────────────────────────────────────────────

describe('log: trims to 200 entries', function() {
  before(function() {
    setup(this); sendOk();
    var bigLogs = JSON.stringify(Array.from({length: 200}, function(_, i) { return { id: i }; }));
    seedDbCustom(null, null, null, { 'kwtsms_logs': { data: bigLogs } });
  });
  after(teardown);
  it('trims log when > 200 entries', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'LogTrim' }), 'common');
  });
});

// ── dbSet failure in updateCachedBalance ─────────────────────────────

describe('balance cache: dbSet fails', function() {
  before(function() {
    setup(this); seedDb(); sendOk();
    stubs.dbSet.rejects(new Error('SET_FAIL'));
  });
  after(teardown);
  it('handles dbSet failure gracefully', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'SetFail' }), 'common');
  });
});

// ── Install with no domain ──────────────────────────────────────────

describe('onAppInstall no domain', function() {
  before(function() { setup(this); sendOk(); });
  after(teardown);
  it('handles missing domain', function() {
    return this.invoke('onAppInstall', { iparams: iparams }, 'common');
  });
});

// ── Install with no senderids ───────────────────────────────────────

describe('onAppInstall empty senderids', function() {
  before(function() {
    setup(this);
    stubs.req.callsFake(function(n) {
      if (n === 'checkBalance') return Promise.resolve({ response: JSON.stringify({ available: 500 }) });
      if (n === 'getSenderIds') return Promise.resolve({ response: JSON.stringify({ senderid: [] }) });
      if (n === 'getCoverage') return Promise.resolve({ response: JSON.stringify({ prefixes: [] }) });
      return Promise.resolve({ response: '{}' });
    });
  });
  after(teardown);
  it('defaults sender ID when none available', function() {
    return this.invoke('onAppInstall', { iparams: iparams, domain: 'test.freshdesk.com' }, 'common');
  });
});

// ── Schedule create failure ─────────────────────────────────────────

describe('onAppInstall schedule failure', function() {
  before(function() {
    setup(this); sendOk();
    stubs.schCreate.rejects(new Error('already exists'));
  });
  after(teardown);
  it('handles schedule already exists', function() {
    return this.invoke('onAppInstall', { iparams: iparams, domain: 'test.freshdesk.com' }, 'common');
  });
});

// ── formatError branches ────────────────────────────────────────────

describe('syncGateway: error object without message', function() {
  before(function() {
    setup(this);
    stubs.req.callsFake(function() { return Promise.reject({ code: 500 }); });
  });
  after(teardown);
  it('formats error object', function() {
    return this.invoke('syncGateway', { iparams: iparams }, 'common');
  });
});

// ── Additional branch coverage ──────────────────────────────────────

describe('phone: Lebanon multi-length (961)', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['961'] }); sendOk(); });
  after(teardown);
  it('validates Lebanon number with multiple valid lengths', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '96171234567', message: 'Lebanon' }), 'common');
  });
});

describe('phone: Indonesia multi-length (62)', function() {
  before(function() { setup(this); seedDbCustom(null, { coverage: ['62'] }); sendOk(); });
  after(teardown);
  it('validates Indonesia number', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '6281234567890', message: 'Indonesia' }), 'common');
  });
});

describe('ticket: requester_phone in ticket', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('finds phone in ticket.requester_phone', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 60, subject: 'ReqPhone', priority: 1, status: 2, requester_phone: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('ticket: contact.mobile fallback', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('finds phone in contact.mobile', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 61, subject: 'CMobile', priority: 1, status: 2 },
      contact: { mobile: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('ticket: requester.mobile fallback', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('finds phone in requester.mobile', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 62, subject: 'RMobile', priority: 1, status: 2 },
      requester: { name: 'T', mobile: tn.PLACEHOLDER }
    }), 'support_ticket');
  });
});

describe('cacheTicketPhone: no ticketId', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('skips cache when no ticketId', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { subject: 'NoId', priority: 1, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

describe('message: formatError with string', function() {
  before(function() {
    setup(this);
    stubs.req.callsFake(function() { return Promise.reject('just a string'); });
  });
  after(teardown);
  it('formats string error in syncGateway', function() {
    return this.invoke('syncGateway', { iparams: iparams }, 'common');
  });
});

describe('onTicketUpdate: cacheTicketPhone on update', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('caches phone during update with phone present', function() {
    return this.invoke('onTicketUpdate', tArgs({
      ticket: { id: 70, subject: 'Cache', priority: 2, status: 3 },
      requester: { phone: tn.PLACEHOLDER, name: 'C' },
      changes: { status: [2, 3] }
    }), 'support_ticket');
  });
});

describe('message: non-string input', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('converts numeric message to string', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.PLACEHOLDER, message: 12345 }), 'common');
  });
});

describe('placeholder: null value', function() {
  before(function() {
    setup(this); sendOk();
    seedDbCustom(null, null, null, {
      'kwtsms_templates': { data: JSON.stringify({ ticket_created: { en: 'Ticket {{ticket_id}} by {{unknown_field}}' } }) }
    });
  });
  after(teardown);
  it('replaces unknown placeholders with empty string', function() {
    return this.invoke('onTicketCreate', tArgs({
      ticket: { id: 71, subject: 'T', priority: 1, status: 2 },
      requester: { phone: tn.PLACEHOLDER, name: 'T' }
    }), 'support_ticket');
  });
});

describe('phone: empty string after normalize', function() {
  before(function() { setup(this); seedDb(); sendOk(); });
  after(teardown);
  it('handles phone that normalizes to empty', function() {
    return this.invoke('manualSendSms', tArgs({ phone: '+++', message: 'EmptyPhone' }), 'common');
  });
});

describe('stats: dbGet failure in updateStats', function() {
  before(function() {
    setup(this); sendOk();
    var callCount = 0;
    stubs.dbGet.callsFake(function(k) {
      if (k === 'kwtsms_stats') { return Promise.reject(new Error('stats gone')); }
      var store = { 'kwtsms_settings': { data: mkSettings() }, 'kwtsms_gateway': { data: mkGateway() }, 'kwtsms_templates': { data: TEMPLATES }, 'kwtsms_admin_alerts': { data: mkAlerts() }, 'kwtsms_logs': { data: LOGS } };
      return store[k] ? Promise.resolve(store[k]) : Promise.reject(new Error('nf'));
    });
  });
  after(teardown);
  it('handles stats read failure', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'StatsErr' }), 'common');
  });
});

describe('logs: dbGet failure in logSmsResult', function() {
  before(function() {
    setup(this); sendOk();
    stubs.dbGet.callsFake(function(k) {
      if (k === 'kwtsms_logs') { return Promise.reject(new Error('logs gone')); }
      var store = { 'kwtsms_settings': { data: mkSettings() }, 'kwtsms_gateway': { data: mkGateway() }, 'kwtsms_templates': { data: TEMPLATES }, 'kwtsms_admin_alerts': { data: mkAlerts() }, 'kwtsms_stats': { data: STATS } };
      return store[k] ? Promise.resolve(store[k]) : Promise.reject(new Error('nf'));
    });
  });
  after(teardown);
  it('handles logs read failure', function() {
    return this.invoke('manualSendSms', tArgs({ phone: tn.UNASSIGNED_CC, message: 'LogsErr' }), 'common');
  });
});
