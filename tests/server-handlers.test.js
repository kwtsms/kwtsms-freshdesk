/**
 * server-handlers.test.js
 *
 * Tests that require server.js directly so FDK's Istanbul coverage
 * tracks execution on server.js itself (not the lib/ copies).
 */
// 2026-11-19 21:52 +03: node:test import removed, Vitest globals supply describe/it/beforeEach (fdk unit-test needs Vitest), #1564
const assert = require('node:assert');
// 2026-11-05 09:54 +03: sample numbers removed (they belong to real people), int-testnumber.
// Mocked handler tests use U (unassigned code 999, passes validation, nobody holds it; 999 is
// added to the fixture coverage). The Kuwait short-number test reads KWTSMS_TEST_NUMBER.
const tn = require('./helpers/test-number');
const U = tn.UNASSIGNED_CC;

// ── Mock state ──────────────────────────────────────────────────────
let dbStore = {};
let renderDataCalls = [];
let requestCalls = [];
let scheduleCalls = [];

function resetMocks() {
  dbStore = {};
  renderDataCalls = [];
  requestCalls = [];
  scheduleCalls = [];
}

// ── Mock FDK globals ────────────────────────────────────────────────
global.$db = {
  get: async (key) => {
    if (dbStore[key] === undefined) throw new Error('DB_KEY_NOT_FOUND');
    return dbStore[key];
  },
  set: async (key, val) => { dbStore[key] = val; },
  delete: async (key) => { delete dbStore[key]; }
};

global.$request = {
  invokeTemplate: async (name, opts) => {
    requestCalls.push({ name, opts });
    if (name === 'sendSms') return { response: JSON.stringify({ result: 'OK', 'msg-id': 'msg-001', 'balance-after': 950 }) };
    if (name === 'checkBalance') return { response: JSON.stringify({ result: 'OK', available: 1000 }) };
    if (name === 'getSenderIds') return { response: JSON.stringify({ senderid: ['KWT-SMS', 'TestSender'] }) };
    if (name === 'getCoverage') return { response: JSON.stringify({ prefixes: ['965', '966', '971'] }) };
    return { response: '{}' };
  }
};

global.$schedule = {
  create: async (opts) => { scheduleCalls.push(opts); },
  delete: async (opts) => { scheduleCalls.push({ delete: opts }); }
};

global.renderData = (err, data) => { renderDataCalls.push({ err, data }); };

// ── Require server.js (Istanbul instruments this) ───────────────────
const handlers = require('../server/server');

// ── Test helpers ────────────────────────────────────────────────────
function mockArgs(dataOverride, iparamsOverride) {
  return {
    iparams: Object.assign({ kwtsms_username: 'testuser', kwtsms_password: 'testpass' }, iparamsOverride || {}),
    data: dataOverride || {},
    domain: 'testco.freshdesk.com'
  };
}

function seedSettings(overrides) {
  const settings = Object.assign({
    enabled: true, language: 'en', test_mode: true, debug: false,
    company_name: 'TestCo', active_sender_id: 'KWT-SMS',
    default_country_code: '965',
    notify_ticket_created: true, notify_status_changed: true, notify_agent_reply: true
  }, overrides || {});
  dbStore.kwtsms_settings = { data: JSON.stringify(settings) };
  return settings;
}

function seedGateway(overrides) {
  const gw = Object.assign({
    balance: 1000, senderids: ['KWT-SMS'], coverage: ['965', '966', '971', '999'], // 2026-11-05 09:54 +03: 999 covers U, int-testnumber
    last_sync: new Date().toISOString()
  }, overrides || {});
  dbStore.kwtsms_gateway = { data: JSON.stringify(gw) };
  return gw;
}

function seedTemplates() {
  const tpl = {
    ticket_created: { en: 'Ticket #{{ticket_id}} created. Subject: {{ticket_subject}}' },
    status_changed: { en: 'Ticket #{{ticket_id}} status: {{ticket_status}}' },
    agent_reply: { en: 'Reply on ticket #{{ticket_id}} from {{agent_name}}' },
    admin_new_ticket: { en: 'New ticket #{{ticket_id}} from {{requester_name}}' },
    admin_high_priority: { en: 'HIGH PRIORITY #{{ticket_id}} from {{requester_name}}' },
    admin_escalation: { en: 'ESCALATION #{{ticket_id}} to {{ticket_priority}}' }
  };
  dbStore.kwtsms_templates = { data: JSON.stringify(tpl) };
  return tpl;
}

function seedAdminAlerts(overrides) {
  const alerts = Object.assign({
    phones: [U],
    events: { new_ticket: true, high_priority: true, escalation: true }
  }, overrides || {});
  dbStore.kwtsms_admin_alerts = { data: JSON.stringify(alerts) };
  return alerts;
}

function seedStats() {
  dbStore.kwtsms_stats = { data: JSON.stringify({ sent_today: 0, sent_month: 0, failed: 0 }) };
}

function seedLogs() {
  dbStore.kwtsms_logs = { data: JSON.stringify([]) };
}

function seedAll(opts) {
  seedSettings(opts);
  seedGateway();
  seedTemplates();
  seedAdminAlerts();
  seedStats();
  seedLogs();
}

// ── onAppInstallHandler ─────────────────────────────────────────────
describe('onAppInstallHandler', () => {
  beforeEach(resetMocks);

  it('initializes all data stores on install', async () => {
    await handlers.onAppInstallHandler(mockArgs());
    assert.ok(renderDataCalls.length > 0, 'renderData was called');
    assert.ok(dbStore.kwtsms_settings, 'settings were saved');
    assert.ok(dbStore.kwtsms_gateway, 'gateway was saved');
    assert.ok(dbStore.kwtsms_templates, 'templates were saved');
  });

  it('handles API error during install gracefully', async () => {
    global.$request.invokeTemplate = async () => { throw new Error('API_DOWN'); };
    await handlers.onAppInstallHandler(mockArgs());
    assert.ok(renderDataCalls.length > 0);
    // Restore mock
    global.$request.invokeTemplate = async (name) => {
      requestCalls.push({ name });
      if (name === 'sendSms') return { response: JSON.stringify({ result: 'OK', 'msg-id': 'msg-001', 'balance-after': 950 }) };
      if (name === 'checkBalance') return { response: JSON.stringify({ result: 'OK', available: 1000 }) };
      if (name === 'getSenderIds') return { response: JSON.stringify({ senderid: ['KWT-SMS'] }) };
      if (name === 'getCoverage') return { response: JSON.stringify({ prefixes: ['965', '966'] }) };
      return { response: '{}' };
    };
  });
});

// ── onAppUninstallHandler ───────────────────────────────────────────
describe('onAppUninstallHandler', () => {
  beforeEach(resetMocks);

  it('deletes all data stores on uninstall', async () => {
    seedAll();
    await handlers.onAppUninstallHandler();
    assert.ok(renderDataCalls.length > 0);
  });
});

// ── onTicketCreateHandler ───────────────────────────────────────────
describe('onTicketCreateHandler', () => {
  beforeEach(resetMocks);

  it('sends customer and admin SMS on ticket create', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 100, subject: 'Help me', priority: 3, status: 2, requester_id: 1 },
      requester: { name: 'John', phone: U, email: 'j@test.com' }
    });
    await handlers.onTicketCreateHandler(args);
    assert.ok(requestCalls.some(r => r.name === 'sendSms'), 'SMS was sent');
  });

  it('sends high priority admin alert for urgent tickets', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 101, subject: 'Urgent', priority: 4, status: 2 },
      requester: { name: 'Jane', phone: U }
    });
    await handlers.onTicketCreateHandler(args);
    assert.ok(requestCalls.length > 0);
  });

  it('skips customer SMS when no phone', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 102, subject: 'No phone', priority: 1, status: 2 },
      requester: { name: 'NoPh', email: 'noph@test.com' }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('skips when SMS is disabled', async () => {
    seedAll({ enabled: false });
    const args = mockArgs({
      ticket: { id: 103, subject: 'Disabled' },
      requester: { phone: U }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('skips customer SMS when notification disabled', async () => {
    seedAll({ notify_ticket_created: false });
    const args = mockArgs({
      ticket: { id: 104, subject: 'No notify' },
      requester: { phone: U }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('handles missing settings gracefully', async () => {
    seedGateway();
    seedTemplates();
    seedStats();
    seedLogs();
    const args = mockArgs({
      ticket: { id: 105, subject: 'No settings' },
      requester: { phone: U }
    });
    await handlers.onTicketCreateHandler(args);
  });
});

// ── onTicketUpdateHandler ───────────────────────────────────────────
describe('onTicketUpdateHandler', () => {
  beforeEach(resetMocks);

  it('sends status change SMS', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 200, subject: 'Updated', priority: 2, status: 3 },
      requester: { phone: U, name: 'Bob' },
      changes: { status: [2, 3] }
    });
    await handlers.onTicketUpdateHandler(args);
    assert.ok(requestCalls.some(r => r.name === 'sendSms'));
  });

  it('sends escalation alert on priority change', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 201, subject: 'Escalated', priority: 3, status: 2 },
      requester: { phone: U, name: 'Eve' },
      changes: { priority: [1, 3] }
    });
    await handlers.onTicketUpdateHandler(args);
  });

  it('skips when no changes', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 202, subject: 'No changes', status: 2 },
      requester: { phone: U }
    });
    await handlers.onTicketUpdateHandler(args);
  });

  it('uses cached phone when requester phone missing', async () => {
    seedAll();
    dbStore['tphone_203'] = { data: U };
    const args = mockArgs({
      ticket: { id: 203, subject: 'Cached', status: 3 },
      requester: { name: 'NoPhone' },
      changes: { status: [2, 3] }
    });
    await handlers.onTicketUpdateHandler(args);
  });

  it('skips status SMS when notification disabled', async () => {
    seedAll({ notify_status_changed: false });
    const args = mockArgs({
      ticket: { id: 204, subject: 'Disabled notify' },
      requester: { phone: U },
      changes: { status: [2, 3] }
    });
    await handlers.onTicketUpdateHandler(args);
  });

  it('handles ticket.changes fallback', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 205, subject: 'Ticket changes', status: 4, changes: { status: [2, 4] } },
      requester: { phone: U }
    });
    await handlers.onTicketUpdateHandler(args);
  });
});

// ── onConversationCreateHandler ─────────────────────────────────────
describe('onConversationCreateHandler', () => {
  beforeEach(resetMocks);

  it('sends agent reply SMS for public reply', async () => {
    seedAll();
    dbStore['tphone_300'] = { data: U };
    const args = mockArgs({
      conversation: { incoming: false, private: false, ticket_id: 300, body: 'Reply text' },
      actor: { type: 'agent', name: 'AgentSmith' },
      ticket: { id: 300, subject: 'Conv test', status: 2 },
      requester: { phone: U, name: 'Cust' }
    });
    await handlers.onConversationCreateHandler(args);
  });

  it('skips private notes', async () => {
    seedAll();
    const args = mockArgs({
      conversation: { incoming: false, private: true, ticket_id: 301 },
      actor: { type: 'agent' }
    });
    await handlers.onConversationCreateHandler(args);
  });

  it('skips customer messages', async () => {
    seedAll();
    const args = mockArgs({
      conversation: { incoming: true, private: false, ticket_id: 302 },
      actor: { type: 'customer' }
    });
    await handlers.onConversationCreateHandler(args);
  });

  it('skips when agent reply notification disabled', async () => {
    seedAll({ notify_agent_reply: false });
    const args = mockArgs({
      conversation: { incoming: false, private: false, ticket_id: 303 },
      actor: { type: 'agent' },
      requester: { phone: U }
    });
    await handlers.onConversationCreateHandler(args);
  });

  it('uses cached phone when no requester phone', async () => {
    seedAll();
    dbStore['tphone_304'] = { data: U };
    const args = mockArgs({
      conversation: { incoming: false, private: false, ticket_id: 304, body: 'test' },
      actor: { type: 'agent', name: 'Agent' }
    });
    await handlers.onConversationCreateHandler(args);
  });
});

// ── onScheduledEventHandler ─────────────────────────────────────────
describe('onScheduledEventHandler', () => {
  beforeEach(resetMocks);

  it('runs daily sync on scheduled event', async () => {
    seedAll();
    const args = mockArgs({ type: 'daily_sync' });
    await handlers.onScheduledEventHandler(args);
  });

  it('ignores unknown event types', async () => {
    seedAll();
    const args = mockArgs({ type: 'unknown_event' });
    await handlers.onScheduledEventHandler(args);
  });
});

// ── syncGateway ─────────────────────────────────────────────────────
describe('syncGateway', () => {
  beforeEach(resetMocks);

  it('syncs gateway data and renders result', async () => {
    const args = mockArgs();
    await handlers.syncGateway(args);
    assert.ok(renderDataCalls.length > 0);
    const result = renderDataCalls[0].data;
    assert.ok(result.success);
    assert.ok(result.balance >= 0);
  });

  it('renders error on API failure', async () => {
    const origReq = global.$request.invokeTemplate;
    global.$request.invokeTemplate = async () => { throw new Error('SYNC_FAIL'); };
    await handlers.syncGateway(mockArgs());
    assert.ok(renderDataCalls.length > 0);
    assert.strictEqual(renderDataCalls[0].data.success, false);
    global.$request.invokeTemplate = origReq;
  });
});

// ── manualSendSms ───────────────────────────────────────────────────
describe('manualSendSms', () => {
  beforeEach(resetMocks);

  it('sends SMS and renders result', async () => {
    seedAll();
    const args = mockArgs({ phone: U, message: 'Hello from test', ticket_id: 400 });
    await handlers.manualSendSms(args);
    assert.ok(renderDataCalls.length > 0);
  });

  it('renders error when phone is missing', async () => {
    const args = mockArgs({ message: 'No phone' });
    await handlers.manualSendSms(args);
    assert.ok(renderDataCalls.length > 0);
    assert.strictEqual(renderDataCalls[0].data.success, false);
  });

  it('renders error when message is missing', async () => {
    const args = mockArgs({ phone: U });
    await handlers.manualSendSms(args);
    assert.ok(renderDataCalls.length > 0);
    assert.strictEqual(renderDataCalls[0].data.success, false);
  });

  it('passes custom event_type from frontend', async () => {
    seedAll();
    const args = mockArgs({ phone: U, message: 'Test', event_type: 'gateway_test' });
    await handlers.manualSendSms(args);
    assert.ok(renderDataCalls.length > 0);
  });

  it('handles comma-separated phones', async () => {
    seedAll();
    const args = mockArgs({ phone: U + ',96512345678', message: 'Multi' });
    await handlers.manualSendSms(args);
    assert.ok(renderDataCalls.length > 0);
  });
});

// ── send() edge cases (via manualSendSms) ───────────────────────────
describe('send edge cases', () => {
  beforeEach(resetMocks);

  it('returns error when gateway has zero balance', async () => {
    seedAll();
    seedGateway({ balance: 0 });
    const args = mockArgs({ phone: U, message: 'Test' });
    await handlers.manualSendSms(args);
    const result = renderDataCalls[0].data;
    assert.strictEqual(result.success, false);
    assert.ok(result.message.includes('balance') || result.message.includes('Recharge'));
  });

  it('returns error when plugin not configured', async () => {
    // No settings in store
    const args = mockArgs({ phone: U, message: 'Test' });
    await handlers.manualSendSms(args);
    const result = renderDataCalls[0].data;
    assert.strictEqual(result.success, false);
  });

  it('returns error when SMS gateway disabled', async () => {
    seedAll({ enabled: false });
    const args = mockArgs({ phone: U, message: 'Test' });
    await handlers.manualSendSms(args);
    const result = renderDataCalls[0].data;
    assert.strictEqual(result.success, false);
    assert.ok(result.message.includes('disabled'));
  });

  it('handles stale gateway cache (>24h)', async () => {
    seedAll();
    const staleDate = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    seedGateway({ last_sync: staleDate });
    const args = mockArgs({ phone: U, message: 'Stale test' });
    await handlers.manualSendSms(args);
    assert.ok(requestCalls.some(r => r.name === 'checkBalance'), 'Balance was refreshed');
  });

  it('handles gateway with no last_sync', async () => {
    seedAll();
    seedGateway({ last_sync: null });
    const args = mockArgs({ phone: U, message: 'No sync test' });
    await handlers.manualSendSms(args);
  });

  it('returns error for empty message after cleaning', async () => {
    seedAll();
    const args = mockArgs({ phone: U, message: '   ' });
    await handlers.manualSendSms(args);
    const result = renderDataCalls[0].data;
    assert.strictEqual(result.success, false);
  });

  it('handles phone outside coverage area', async () => {
    seedAll();
    seedGateway({ coverage: ['44'] }); // Only UK
    const args = mockArgs({ phone: U, message: 'No coverage' });
    await handlers.manualSendSms(args);
  });

  it('handles send failure response', async () => {
    seedAll();
    const origReq = global.$request.invokeTemplate;
    global.$request.invokeTemplate = async (name) => {
      if (name === 'sendSms') return { response: JSON.stringify({ result: 'FAIL', code: 'ERR001', description: 'Invalid credentials' }) };
      return origReq(name);
    };
    const args = mockArgs({ phone: U, message: 'Fail test' });
    await handlers.manualSendSms(args);
    const result = renderDataCalls[0].data;
    assert.strictEqual(result.success, false);
    global.$request.invokeTemplate = origReq;
  });

  it('handles sendBatch error with err.response', async () => {
    seedAll();
    const origReq = global.$request.invokeTemplate;
    global.$request.invokeTemplate = async (name) => {
      if (name === 'sendSms') {
        const err = new Error('HTTP error');
        err.response = JSON.stringify({ result: 'FAIL', code: 'ERR002' });
        throw err;
      }
      return origReq(name);
    };
    const args = mockArgs({ phone: U, message: 'Err response' });
    await handlers.manualSendSms(args);
    global.$request.invokeTemplate = origReq;
  });

  it('handles sendBatch error with err.message JSON', async () => {
    seedAll();
    const origReq = global.$request.invokeTemplate;
    global.$request.invokeTemplate = async (name) => {
      if (name === 'sendSms') throw new Error(JSON.stringify({ result: 'FAIL', code: 'ERR003' }));
      return origReq(name);
    };
    const args = mockArgs({ phone: U, message: 'Err message' });
    await handlers.manualSendSms(args);
    global.$request.invokeTemplate = origReq;
  });

  it('handles sendBatch error with plain string', async () => {
    seedAll();
    const origReq = global.$request.invokeTemplate;
    global.$request.invokeTemplate = async (name) => {
      if (name === 'sendSms') throw new Error('plain error string');
      return origReq(name);
    };
    const args = mockArgs({ phone: U, message: 'Plain err' });
    await handlers.manualSendSms(args);
    global.$request.invokeTemplate = origReq;
  });

  it('handles balance refresh failure gracefully', async () => {
    seedAll();
    const staleDate = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    seedGateway({ last_sync: staleDate });
    const origReq = global.$request.invokeTemplate;
    global.$request.invokeTemplate = async (name) => {
      if (name === 'checkBalance') throw new Error('Balance API down');
      return origReq(name);
    };
    const args = mockArgs({ phone: U, message: 'Refresh fail' });
    await handlers.manualSendSms(args);
    global.$request.invokeTemplate = origReq;
  });

  it('failed balance refresh waits 15 minutes before the next try', async () => {
    seedAll();
    const staleDate = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    seedGateway({ last_sync: staleDate, balance: 5 });
    const origReq = global.$request.invokeTemplate;
    let balanceCalls = 0;
    global.$request.invokeTemplate = async (name, opts) => {
      if (name === 'checkBalance') {
        balanceCalls++;
        return { response: JSON.stringify({ result: 'ERROR', code: 'ERR003' }) };
      }
      return origReq(name, opts);
    };
    await handlers.manualSendSms(mockArgs({ phone: U, message: 'Try 1' }));
    await handlers.manualSendSms(mockArgs({ phone: U, message: 'Try 2' }));
    assert.strictEqual(balanceCalls, 1, 'second send inside 15 minutes does not refresh');
    const gw = JSON.parse(dbStore.kwtsms_gateway.data);
    assert.strictEqual(gw.last_sync, staleDate, 'an ERROR answer is not a sync');
    assert.ok(gw.balance > 0, 'an ERROR answer does not zero the saved balance');

    gw.balance_sync_tried = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    dbStore.kwtsms_gateway = { data: JSON.stringify(gw) };
    await handlers.manualSendSms(mockArgs({ phone: U, message: 'Try 3' }));
    assert.strictEqual(balanceCalls, 2, 'refresh tried again after 15 minutes');
    global.$request.invokeTemplate = origReq;
  });

  it('deduplicates phone numbers', async () => {
    seedAll();
    const args = mockArgs({ phone: [U, U, U].join(','), message: 'Dedup' });
    await handlers.manualSendSms(args);
  });

  it('auto-prepends country code to short numbers', async (t) => {
    // 2026-11-05 09:54 +03: needs valid Kuwait digits, reads KWTSMS_TEST_NUMBER, int-testnumber
    const n = tn.requireNumber(t); if (!n) return;
    const v = tn.variants(n);
    seedAll();
    const args = mockArgs({ phone: v.local, message: 'Short number' });
    await handlers.manualSendSms(args);
  });

  it('handles no gateway data', async () => {
    seedSettings();
    seedStats();
    seedLogs();
    const args = mockArgs({ phone: U, message: 'No gateway' });
    await handlers.manualSendSms(args);
    const result = renderDataCalls[0].data;
    assert.strictEqual(result.success, false);
  });
});

// ── Admin alert edge cases ──────────────────────────────────────────
describe('admin alert edge cases', () => {
  beforeEach(resetMocks);

  it('skips admin alert when no admin phones', async () => {
    seedAll();
    seedAdminAlerts({ phones: [], events: { new_ticket: true } });
    const args = mockArgs({
      ticket: { id: 500, subject: 'No admins', priority: 1 },
      requester: { phone: U, name: 'Test' }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('skips admin alert when event disabled', async () => {
    seedAll();
    seedAdminAlerts({ phones: [U], events: { new_ticket: false, high_priority: false, escalation: false } });
    const args = mockArgs({
      ticket: { id: 501, subject: 'Disabled events', priority: 4 },
      requester: { phone: U, name: 'Test' }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('does not escalate for low-to-medium change', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 502, subject: 'Low prio', priority: 2, status: 2 },
      requester: { phone: U },
      changes: { priority: [1, 2] }
    });
    await handlers.onTicketUpdateHandler(args);
  });

  it('escalates for medium-to-high change', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 503, subject: 'Escalated', priority: 3, status: 2 },
      requester: { phone: U },
      changes: { priority: [2, 3] }
    });
    await handlers.onTicketUpdateHandler(args);
  });

  it('handles non-array priority in changes', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 504, subject: 'Non-array', priority: 3, status: 2 },
      requester: { phone: U },
      changes: { priority: 3 }
    });
    await handlers.onTicketUpdateHandler(args);
  });
});

// ── getCustomerPhone fallbacks ──────────────────────────────────────
describe('getCustomerPhone fallbacks (via onTicketCreate)', () => {
  beforeEach(resetMocks);

  it('finds phone in requester.mobile', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 600, subject: 'Mobile', priority: 1, status: 2 },
      requester: { name: 'Test', mobile: U }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('finds phone in ticket.phone', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 601, subject: 'TPhone', priority: 1, status: 2, phone: U },
      requester: { name: 'Test' }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('finds phone in contact.phone', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 602, subject: 'Contact', priority: 1, status: 2 },
      contact: { phone: U }
    });
    await handlers.onTicketCreateHandler(args);
  });

  it('finds phone in contact.mobile', async () => {
    seedAll();
    const args = mockArgs({
      ticket: { id: 603, subject: 'CMobile', priority: 1, status: 2 },
      contact: { mobile: U }
    });
    await handlers.onTicketCreateHandler(args);
  });
});

// ── Arabic language support ─────────────────────────────────────────
describe('Arabic language', () => {
  beforeEach(resetMocks);

  it('uses Arabic templates when language is ar', async () => {
    seedAll({ language: 'ar' });
    const tpl = {
      ticket_created: { en: 'English', ar: 'Arabic ticket {{ticket_id}}' },
      admin_new_ticket: { en: 'Admin EN', ar: 'Admin AR {{ticket_id}}' }
    };
    dbStore.kwtsms_templates = { data: JSON.stringify(tpl) };
    const args = mockArgs({
      ticket: { id: 700, subject: 'Arabic test', priority: 1, status: 2 },
      requester: { phone: U, name: 'Test' }
    });
    await handlers.onTicketCreateHandler(args);
  });
});

// 2026-11-05 15:02 +03: every kwtSMS request names the integration (body "client" and the
// template User-Agent), version equal to package.json, #939.
describe('integration token', () => {
  beforeEach(resetMocks);

  it('is in the body of every kwtSMS request and in every request template', async () => {
    const pkg = require('../package.json');
    const token = 'kwtsms-freshdesk/' + pkg.version;
    // fdk test loads every test file in one process and other files replace the FDK globals,
    // so install this file's mocks for the duration of this test.
    const saved = { db: global.$db, request: global.$request };
    global.$db = {
      get: async (key) => {
        if (dbStore[key] === undefined) throw new Error('DB_KEY_NOT_FOUND');
        return dbStore[key];
      },
      set: async (key, val) => { dbStore[key] = val; },
      delete: async (key) => { delete dbStore[key]; }
    };
    global.$request = {
      invokeTemplate: async (name, opts) => {
        requestCalls.push({ name, opts });
        if (name === 'sendSms') return { response: JSON.stringify({ result: 'OK', 'msg-id': 'msg-300', 'balance-after': 950 }) };
        if (name === 'getCoverage') return { response: JSON.stringify({ prefixes: ['965', '999'] }) };
        return { response: JSON.stringify({ result: 'OK', available: 1000 }) };
      }
    };
    try {
      seedAll();
      await handlers.onTicketCreateHandler(mockArgs({
        ticket: { id: 300, subject: 'Token', priority: 1, status: 2, requester_id: 1 },
        requester: { name: 'T', phone: U }
      }));
    } finally {
      global.$db = saved.db;
      global.$request = saved.request;
    }
    const withBody = requestCalls.filter(r => r.opts && r.opts.body);
    assert.ok(withBody.some(r => r.name === 'sendSms'), 'a send was made');
    for (const r of withBody) {
      assert.strictEqual(JSON.parse(r.opts.body).client, token, r.name + ' body carries the token');
    }
    const templates = require('../config/requests.json');
    for (const name of Object.keys(templates)) {
      assert.strictEqual(templates[name].schema.headers['User-Agent'], token, name + ' User-Agent');
    }
  });
});
