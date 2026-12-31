/*
 * Store-level regression: edits and deletes go through the real store.js
 * (with an in-memory stand-in for localStorage), then a fresh load checks
 * what was persisted and whether the saved proposal is still feasible.
 * Run from the project folder:  node tests/store.test.js
 */
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var passed = 0;
var failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (err) { failed++; console.log('  FAIL ' + name + '\n       ' + err.message); }
}
function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error((msg || 'value') + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}

function memoryStorage(initial) {
  var data = Object.assign({}, initial || {});
  return {
    data: data,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; }
  };
}

/** Load rules, seed and store into a fresh browser-like context sharing `storage`. */
function boot(storage) {
  var win = { localStorage: storage, addEventListener: function () {} };
  win.window = win;
  var ctx = vm.createContext(win);
  ['rules.js', 'seed.js', 'store.js'].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
  });
  win.PopUp.store.load();
  return win.PopUp;
}

function feasibility(P, proposal) {
  var s = P.store;
  return P.rules.proposalFeasibility(proposal, s.getOpportunity(proposal.venueId), s.getOpportunity(proposal.activityId), s.state.settings);
}

test('first load writes the demo: 8 opportunities, 1 feasible proposal', function () {
  var storage = memoryStorage(); var P = boot(storage);
  eq(P.store.state.opportunities.length, 8); eq(P.store.state.proposals.length, 1);
  eq(feasibility(P, P.store.state.proposals[0]).ok, true);
  eq(Object.keys(storage.data).join(), 'popup-engine:v1');
});

test('editing an activity persists and flags the saved proposal after reload', function () {
  var storage = memoryStorage(); var P = boot(storage);
  var prop = P.store.state.proposals[0];
  var act = JSON.parse(JSON.stringify(P.store.getOpportunity(prop.activityId)));
  act.minGroup = 13; act.offerTitle = 'Sourdough shaping (edited)';
  P.store.saveOpportunity(act);

  var Q = boot(storage); // simulate a reload
  var reAct = Q.store.getOpportunity(prop.activityId);
  eq(reAct.minGroup, 13); eq(reAct.offerTitle, 'Sourdough shaping (edited)');
  var p2 = Q.store.getProposal(prop.id);
  eq(p2.attendees, 12, 'saved draft untouched'); eq(p2.status, prop.status); eq(p2.notes, prop.notes);
  var f = feasibility(Q, p2);
  eq(f.ok, false); eq(f.termIssues[0].field, 'attendees');
});

test('creating and deleting an activity round-trips through storage', function () {
  var storage = memoryStorage(); var P = boot(storage);
  var base = JSON.parse(JSON.stringify(P.store.state.opportunities.filter(function (o) { return o.kind === 'activity'; })[0]));
  delete base.id; base.businessName = 'Test Studio';
  var errs = P.rules.validateOpportunity(base);
  eq(Object.keys(errs).length, 0, 'new activity is valid');
  var saved = P.store.saveOpportunity(base);
  eq(boot(storage).store.getOpportunity(saved.id).businessName, 'Test Studio');
  P.store.deleteOpportunity(saved.id);
  eq(boot(storage).store.getOpportunity(saved.id), null);
});

test('invalid activity edits are rejected by validation', function () {
  var P = boot(memoryStorage());
  var act = JSON.parse(JSON.stringify(P.store.state.opportunities.filter(function (o) { return o.kind === 'activity'; })[0]));
  act.minGroup = act.maxGroup + 1;
  if (!Object.keys(P.rules.validateOpportunity(act)).length) throw new Error('min above max accepted');
});

test('venue losing a facility flags the proposal as a pair failure, not a term issue', function () {
  var storage = memoryStorage(); var P = boot(storage);
  var prop = P.store.state.proposals[0];
  var v = JSON.parse(JSON.stringify(P.store.getOpportunity(prop.venueId)));
  v.facilities = v.facilities.filter(function (k) { return k !== 'sink'; });
  P.store.saveOpportunity(v);
  var f = feasibility(boot(storage), prop);
  eq(f.ok, false); eq(f.pairFails[0].id, 'facilities'); eq(f.termIssues.length, 0);
});

test('deleting the activity keeps the proposal and reports it removed', function () {
  var storage = memoryStorage(); var P = boot(storage);
  var prop = P.store.state.proposals[0];
  P.store.deleteOpportunity(prop.activityId);
  var Q = boot(storage);
  eq(Q.store.state.proposals.length, 1);
  var f = feasibility(Q, Q.store.getProposal(prop.id));
  eq(f.ok, false); eq(f.removed, true);
});

test('hire rounding setting persists', function () {
  var storage = memoryStorage(); var P = boot(storage);
  var s = JSON.parse(JSON.stringify(P.store.state.settings)); s.hireRoundingMin = 60;
  eq(Object.keys(P.rules.validateSettings(s)).length, 0);
  P.store.saveSettings(s);
  eq(boot(storage).store.state.settings.hireRoundingMin, 60);
});

test('restore demo resets edits', function () {
  var storage = memoryStorage(); var P = boot(storage);
  P.store.deleteOpportunity(P.store.state.opportunities[0].id);
  P.store.restoreDemo();
  var Q = boot(storage);
  eq(Q.store.state.opportunities.length, 8); eq(Q.store.state.proposals.length, 1);
  eq(feasibility(Q, Q.store.state.proposals[0]).ok, true);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exitCode = 1;
