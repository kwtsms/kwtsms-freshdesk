#!/usr/bin/env python3
"""
FILE:      tests/simulate-coverage.py
CREATED:   2026-11-19 22:30 +03
TASK:      #1564
AUTHOR:    M Alhassoun
WHAT:      Drives `fdk run` (local simulator, http://localhost:10001) through every event
           and SMI function so the local simulation coverage passes the Marketplace
           minimum (50%), then stops the simulator so it writes the coverage summary
           that `fdk pack` reads.
WHY:       Freshworks Marketplace (rules since 2026-07-31) rejects an app whose `fdk run`
           coverage is below 50% or whose `fdk unit-test` coverage is below 80%.
USAGE:     source ~/.nvm/nvm.sh && nvm use 24.11
           python3 -I tests/simulate-coverage.py        (from the app folder; starts and stops fdk run)
SAFETY:    No real credentials and no real phone numbers: fake iparams, destination numbers
           in the unassigned country code 999, settings test_mode=true (every send body
           carries test=1). A request that reaches the kwtSMS host fails authentication.
DEPENDS:   fdk 10.1.x on PATH, python3 stdlib only.
"""
import json, os, signal, subprocess, sys, time, urllib.request, urllib.error

B = 'http://localhost:10001'
APP = os.getcwd()
TD = os.path.join(APP, 'server', 'test_data')
PHONE = '99912345678'      # unassigned country code 999, never routable
ADMIN = '99987654321'


def call(method, path, body=None, headers=None, timeout=90):
    data = json.dumps(body).encode() if body is not None else None
    h = {'content-type': 'application/json'}
    h.update(headers or {})
    req = urllib.request.Request(B + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def db_store(key, value):
    # server code reads { data: <json string> }
    s, _ = call('POST', '/dprouter', {'action': 'store', 'dbKey': key, 'data': {'data': json.dumps(value)}, 'options': {}},
                {'mkp-route': 'db'})
    return s


def smi(name, params):
    return call('POST', '/dprouter', {'methodName': name, 'methodParams': params, 'action': 'invoke', 'isV2Action': True},
                {'mkp-route': 'smi'})


def fire(event, module, payload):
    call('POST', '/web/events/%s?module=%s' % (event, module), payload)
    return call('POST', '/event/execute?name=%s&module=%s' % (event, module))


def load(event):
    with open(os.path.join(TD, event + '.json')) as f:
        return json.load(f)


def with_phone(p, phone=PHONE):
    p['data']['requester']['phone'] = phone
    return p


def main():
    proc = subprocess.Popen(['fdk', 'run', '-c'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                            start_new_session=True)
    for _ in range(60):
        try:
            urllib.request.urlopen(B + '/web/test', timeout=2)
            break
        except Exception:
            time.sleep(1)
    else:
        sys.exit('fdk run did not start')
    time.sleep(3)
    # fake installation parameters (the .fdk folder is git-ignored)
    call('POST', '/custom_configs/store?product=modules', {'kwtsms_username': 'simuser', 'kwtsms_password': 'simpass'})

    settings = {'enabled': True, 'test_mode': True, 'debug': True, 'language': 'en', 'active_sender_id': 'KWT-SMS',
                'default_country_code': '965', 'company_name': 'SimCo', 'notify_ticket_created': True,
                'notify_status_changed': True, 'notify_agent_reply': True, 'schema_version': 1}
    templates = {
        'ticket_created': {'en': 'Ticket #{{ticket_id}} created. Subject: {{ticket_subject}} - {{company_name}}', 'ar': 'x #{{ticket_id}}'},
        'status_changed': {'en': 'Ticket #{{ticket_id}} status: {{ticket_status}}'},
        'agent_reply': {'en': 'Reply on #{{ticket_id}} from {{agent_name}}'},
        'admin_new_ticket': {'en': 'New ticket #{{ticket_id}} from {{requester_name}}. Priority: {{ticket_priority}}'},
        'admin_high_priority': {'en': 'HIGH #{{ticket_id}} from {{requester_name}}'},
        'admin_escalation': {'en': 'ESCALATION #{{ticket_id}} to {{ticket_priority}}'}}
    seed = {
        'kwtsms_settings': settings,
        'kwtsms_gateway': {'balance': 1000, 'senderids': ['KWT-SMS'], 'coverage': ['965', '999'], 'last_sync': '2026-11-19T00:00:00.000Z'},
        'kwtsms_templates': templates,
        'kwtsms_admin_alerts': {'phones': [ADMIN], 'events': {'new_ticket': True, 'high_priority': True, 'escalation': True}},
        'kwtsms_stats': {'total_sent': 0, 'total_failed': 0, 'today_sent': 0, 'today_failed': 0},
        'kwtsms_logs': []}
    for k, v in seed.items():
        db_store(k, v)

    # lifecycle and scheduled events
    for ev in ('onAppInstall', 'onScheduledEvent', 'onAppUninstall'):
        fire(ev, 'common', load(ev))
    for k, v in seed.items():       # uninstall may clear the store; seed again
        db_store(k, v)

    # ticket created: normal, high priority, no phone, notifications disabled
    base = with_phone(load('onTicketCreate'))
    fire('onTicketCreate', 'support_ticket', base)
    hi = with_phone(load('onTicketCreate')); hi['data']['ticket']['priority'] = 4; hi['data']['ticket']['id'] = 2001
    fire('onTicketCreate', 'support_ticket', hi)
    nop = load('onTicketCreate'); nop['data']['requester'].pop('phone'); nop['data']['ticket']['id'] = 2002
    fire('onTicketCreate', 'support_ticket', nop)
    # ticket updated: status change, priority escalation, no change
    up = with_phone(load('onTicketUpdate'))
    fire('onTicketUpdate', 'support_ticket', up)
    esc = with_phone(load('onTicketUpdate')); esc['data']['changes'] = {'priority': [1, 4]}; esc['data']['ticket']['id'] = 2003
    fire('onTicketUpdate', 'support_ticket', esc)
    nochg = with_phone(load('onTicketUpdate')); nochg['data']['changes'] = {}; nochg['data']['ticket']['id'] = 2004
    fire('onTicketUpdate', 'support_ticket', nochg)
    # conversation: public agent reply, private note, incoming
    cv = with_phone(load('onConversationCreate'))
    fire('onConversationCreate', 'support_ticket', cv)
    pv = with_phone(load('onConversationCreate')); pv['data']['conversation']['private'] = True
    fire('onConversationCreate', 'support_ticket', pv)
    inc = with_phone(load('onConversationCreate')); inc['data']['conversation']['incoming'] = True
    fire('onConversationCreate', 'support_ticket', inc)
    # SMI functions
    smi('syncGateway', {})
    smi('manualSendSms', {})
    smi('manualSendSms', {'data': {'phone': PHONE, 'message': 'sim test', 'ticket_id': 1}})
    smi('manualSendSms', {'data': {'phone': PHONE + ',' + ADMIN, 'message': 'sim test'}})
    smi('manualSendSms', {'data': {'phone': 'abc', 'message': 'sim test'}})
    smi('manualSendSms', {'data': {'phone': PHONE, 'message': 'sim test', 'event_type': 'gateway_test'}})

    # Ctrl-C makes fdk run write the simulation coverage
    os.killpg(proc.pid, signal.SIGINT)
    try:
        out, _ = proc.communicate(timeout=60)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGKILL)
        out = ''
    print(out[out.find('=== Local Simulation Coverage Summary'):])


main()
