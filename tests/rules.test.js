/*
 * Dependency-free tests for the matching rules and seed data.
 * Run from the project folder:  node tests/rules.test.js
 */
'use strict';
var R = require('../js/rules.js');
var seed = require('../js/seed.js');

var passed = 0;
var failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (err) { failed++; console.log('  FAIL ' + name + '\n       ' + err.message); }
}
function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error((msg || 'value') + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}
function check(m, id) { return m.checks.filter(function (c) { return c.id === id; })[0]; }

function venue(over) {
  return Object.assign({ id: 'v', kind: 'venue', businessName: 'V', offerTitle: 'Room', district: 'old-market',
    days: ['tue'], start: '14:00', end: '17:00', capacity: 20, facilities: ['seating', 'power'],
    hourlyRate: 1000, flatFee: 0 }, over || {});
}
function activity(over) {
  return Object.assign({ id: 'a', kind: 'activity', businessName: 'A', offerTitle: 'Class', district: 'old-market',
    days: ['tue'], start: '14:00', end: '17:00', sessionMin: 60, setupMin: 15, packdownMin: 15,
    minGroup: 5, maxGroup: 10, needs: ['seating'], maxTravelKm: 3, hostFee: 2000, materialsPerPerson: 200,
    ticketPrice: 1500 }, over || {});
}

console.log('Time rules');
test('windows that only touch do not overlap', function () {
  var m = R.evaluatePair(venue({ start: '10:00', end: '14:00' }), activity({ start: '14:00', end: '18:00' }));
  eq(check(m, 'time').status, 'fail');
  eq(m.overlap.windowMinutes, 0, 'overlap minutes');
});
test('overlap exactly equal to setup + session + pack-down passes', function () {
  var m = R.evaluatePair(venue({ start: '14:00', end: '15:30' }), activity());
  eq(m.requiredMinutes, 90);
  eq(check(m, 'time').status, 'pass');
});
test('overlap one minute short fails with the gap in the fix', function () {
  var m = R.evaluatePair(venue({ start: '14:00', end: '15:29' }), activity());
  eq(check(m, 'time').status, 'fail');
  if (check(m, 'time').fix.indexOf('1 min') === -1) throw new Error('fix should mention 1 min');
});
test('no shared day fails the day rule', function () {
  var m = R.evaluatePair(venue({ days: ['mon'] }), activity({ days: ['tue'] }));
  eq(check(m, 'days').status, 'fail');
  eq(m.overlap.minutes, 0);
});

console.log('Capacity rules');
test('capacity equal to activity minimum passes', function () {
  var m = R.evaluatePair(venue({ capacity: 5 }), activity());
  eq(check(m, 'capacity').status, 'pass');
  eq(m.plannedPlaces, 5);
});
test('capacity one below minimum fails', function () {
  eq(check(R.evaluatePair(venue({ capacity: 4 }), activity()), 'capacity').status, 'fail');
});
test('planned places capped at activity maximum', function () {
  eq(R.evaluatePair(venue({ capacity: 40 }), activity()).plannedPlaces, 10);
});

console.log('Facilities and distance');
test('missing facility fails and names it', function () {
  var c = check(R.evaluatePair(venue({ facilities: ['power'] }), activity()), 'facilities');
  eq(c.status, 'fail');
  if (c.detail.indexOf('tables and seating') === -1) throw new Error('should name the missing facility');
});
test('distance uses straight line × road factor', function () {
  // Old Market (0,0) to Canal Quarter (1.2,0.8): 1.442 km × 1.3 = 1.9
  eq(R.travelKm('old-market', 'canal-quarter', R.DEFAULT_SETTINGS), 1.9);
});
test('distance exactly at the limit passes; just over fails', function () {
  var at = R.evaluatePair(venue({ district: 'canal-quarter' }), activity({ maxTravelKm: 1.9 }));
  eq(check(at, 'distance').status, 'pass');
  var over = R.evaluatePair(venue({ district: 'canal-quarter' }), activity({ maxTravelKm: 1.8 }));
  eq(check(over, 'distance').status, 'fail');
});

console.log('Cost estimate');
test('hire is billed in 30-minute blocks and totals add up', function () {
  var e = R.estimateCosts({ hourlyRate: 1800, venueFlatFee: 1500, hostFee: 6000, materialsPerPerson: 450,
    ticketPrice: 3200, attendees: 11, bookedMinutes: 170, travelKmOneWay: 1.9, venueSharePct: 50 }, R.DEFAULT_SETTINGS);
  eq(e.billedMinutes, 180);
  eq(e.lines[0].amount, 5400 + 1500, 'hire');
  eq(e.lines[2].amount, Math.round(3.8 * 45), 'travel');
  eq(e.lines[3].amount, 4950, 'materials');
  eq(e.totalCosts, 6900 + 6000 + 171 + 4950, 'total');
  eq(e.revenue, 35200);
  eq(e.net, 35200 - e.totalCosts);
  eq(e.venueTake + e.activityTake, e.net, 'split adds to net');
  eq(e.breakEven, Math.ceil((6900 + 6000 + 171) / (3200 - 450)));
});
test('no break-even when ticket does not exceed materials', function () {
  var e = R.estimateCosts({ hourlyRate: 0, venueFlatFee: 0, hostFee: 100, materialsPerPerson: 500,
    ticketPrice: 500, attendees: 3, bookedMinutes: 60, travelKmOneWay: 0 }, R.DEFAULT_SETTINGS);
  eq(e.breakEven, null);
  eq(e.venueTake, null, 'no split on a loss');
});

console.log('Validation');
test('end before start is rejected', function () {
  var e = R.validateOpportunity(venue({ start: '15:00', end: '14:00' }));
  if (!e.end) throw new Error('expected end error');
});
test('activity window shorter than its booking is rejected', function () {
  var e = R.validateOpportunity(activity({ start: '14:00', end: '15:00' }));
  if (!e.end) throw new Error('expected end error');
});
test('max group below min group is rejected', function () {
  if (!R.validateOpportunity(activity({ minGroup: 8, maxGroup: 6 })).maxGroup) throw new Error('expected maxGroup error');
});
test('fractional money is rejected (must be whole minor units)', function () {
  if (!R.validateOpportunity(venue({ hourlyRate: 10.5 })).hourlyRate) throw new Error('expected hourlyRate error');
});
test('valid seed opportunities pass validation', function () {
  seed.opportunities().forEach(function (o) {
    var e = R.validateOpportunity(o);
    if (Object.keys(e).length) throw new Error(o.id + ': ' + JSON.stringify(e));
  });
});
test('proposal start must fit booking inside overlap', function () {
  var v = venue(); var a = activity();
  var ok = R.validateProposal({ title: 'x', status: 'draft', day: 'tue', start: '15:30', attendees: 5, ticketPrice: 100, venueSharePct: 50 }, v, a);
  eq(Object.keys(ok).length, 0, 'errors at latest start');
  var late = R.validateProposal({ title: 'x', status: 'draft', day: 'tue', start: '15:31', attendees: 5, ticketPrice: 100, venueSharePct: 50 }, v, a);
  if (!late.start) throw new Error('expected start error');
  var many = R.validateProposal({ title: 'x', status: 'draft', day: 'tue', start: '14:00', attendees: 11, ticketPrice: 100, venueSharePct: 50 }, v, a);
  if (!many.attendees) throw new Error('expected attendees error');
});

console.log('Seed outcomes');
var ops = seed.opportunities();
var all = R.evaluateAll(ops, R.DEFAULT_SETTINGS);
function find(v, a) { return all.filter(function (m) { return m.venueId === v && m.activityId === a; })[0]; }
test('15 pairs generated from 3 venues × 5 activities', function () { eq(all.length, 15); });
test('café × baker is workable', function () { eq(find('seed-venue-kettle', 'seed-act-hearth').verdict, 'workable'); });
test('loft × breathwork is workable', function () { eq(find('seed-venue-loft', 'seed-act-stillwater').verdict, 'workable'); });
test('hall × letterpress is a near miss on distance only', function () {
  var m = find('seed-venue-ferris', 'seed-act-pressed');
  eq(m.verdict, 'near'); eq(check(m, 'distance').status, 'fail'); eq(check(m, 'time').status, 'pass');
});
test('café × quiz is a near miss on capacity only', function () {
  var m = find('seed-venue-kettle', 'seed-act-quiz');
  eq(m.verdict, 'near'); eq(check(m, 'capacity').status, 'fail');
});
test('café × cookery is a near miss on facilities only', function () {
  var m = find('seed-venue-kettle', 'seed-act-pippan');
  eq(m.verdict, 'near'); eq(check(m, 'facilities').status, 'fail');
});
test('loft × baker is not workable', function () { eq(find('seed-venue-loft', 'seed-act-hearth').verdict, 'unworkable'); });
test('every hard rule fails somewhere in the seed set', function () {
  ['days', 'time', 'capacity', 'facilities', 'distance'].forEach(function (id) {
    if (!all.some(function (m) { return check(m, id).status === 'fail'; })) throw new Error(id + ' never fails');
  });
});
test('seed proposal terms are valid', function () {
  var p = seed.proposals()[0];
  var v = ops.filter(function (o) { return o.id === p.venueId; })[0];
  var a = ops.filter(function (o) { return o.id === p.activityId; })[0];
  eq(Object.keys(R.validateProposal(p, v, a)).length, 0);
});

// ---------- saved proposal feasibility after source edits ----------
// Uses the seed café + baker proposal, then changes one input at a time.
function seedPair() {
  var p = seed.proposals()[0];
  var o = seed.opportunities();
  return { p: p, v: o.filter(function (x) { return x.id === p.venueId; })[0], a: o.filter(function (x) { return x.id === p.activityId; })[0] };
}
var S = R.withDefaults({});
test('seed proposal is feasible as saved', function () {
  var x = seedPair(); var f = R.proposalFeasibility(x.p, x.v, x.a, S);
  eq(f.ok, true); eq(f.pairFails.length, 0); eq(f.termIssues.length, 0);
});
test('venue losing a needed facility makes the proposal infeasible, terms untouched', function () {
  var x = seedPair(); var before = JSON.stringify(x.p);
  x.v.facilities = x.v.facilities.filter(function (k) { return k !== 'sink'; });
  var f = R.proposalFeasibility(x.p, x.v, x.a, S);
  eq(f.ok, false); eq(f.pairFails.map(function (c) { return c.id; }).join(), 'facilities');
  eq(f.termIssues.length, 0, 'the form alone cannot fix it');
  eq(JSON.stringify(x.p), before, 'proposal object not modified');
});
test('activity travel limit below the distance makes the proposal infeasible', function () {
  var x = seedPair(); x.a.maxTravelKm = 1;
  var f = R.proposalFeasibility(x.p, x.v, x.a, S);
  eq(f.ok, false); eq(f.pairFails[0].id, 'distance');
});
test('a higher road factor can push the same pair over the travel limit', function () {
  var x = seedPair(); x.a.maxTravelKm = 3; // 1.4 km straight line
  eq(R.proposalFeasibility(x.p, x.v, x.a, S).ok, true, 'at the default 1.3 road factor');
  var f = R.proposalFeasibility(x.p, x.v, x.a, R.withDefaults({ roadFactor: 3 }));
  eq(f.ok, false); eq(f.pairFails[0].id, 'distance');
});
test('raising the activity minimum group above saved attendees flags too few people', function () {
  var x = seedPair(); eq(x.p.attendees, 12); x.a.minGroup = 13;
  var f = R.proposalFeasibility(x.p, x.v, x.a, S);
  eq(f.ok, false); eq(f.pairFails.length, 0, 'pair rules still pass');
  eq(f.termIssues.length, 1); eq(f.termIssues[0].field, 'attendees');
  if (!/below the activity.s minimum group of 13/.test(f.termIssues[0].text)) throw new Error(f.termIssues[0].text);
  if (!/At least 13/.test(R.validateProposal(x.p, x.v, x.a).attendees)) throw new Error('form error missing');
});
test('minimum group equal to attendees is still feasible', function () {
  var x = seedPair(); x.a.minGroup = 12; eq(R.proposalFeasibility(x.p, x.v, x.a, S).ok, true);
});
test('a deleted venue or activity reports removed, never ok', function () {
  var x = seedPair();
  var f1 = R.proposalFeasibility(x.p, null, x.a, S), f2 = R.proposalFeasibility(x.p, x.v, null, S);
  eq(f1.ok, false); eq(f1.removed, true); eq(f2.ok, false); eq(f2.removed, true);
  eq(Object.keys(R.validateProposal(x.p, null, null)).length, 0, 'text fields still savable');
});
test('venue capacity below attendees is both a term issue and visible', function () {
  var x = seedPair(); x.v.capacity = 6;
  var f = R.proposalFeasibility(x.p, x.v, x.a, S);
  eq(f.ok, false); eq(f.termIssues[0].field, 'attendees');
});
test('hire rounding setting changes venue hire and is validated', function () {
  var x = seedPair(); x.a.sessionMin -= 40; // booking becomes 2 h 10 min
  function hire(min) { var e = R.estimateProposal(x.p, x.v, x.a, R.withDefaults({ hireRoundingMin: min })); return e.lines.filter(function (l) { return l.id === 'hire'; })[0].amount; }
  var h15 = hire(15), h60 = hire(60);
  eq(R.estimateProposal(x.p, x.v, x.a, R.withDefaults({ hireRoundingMin: 15 })).billedMinutes, 135);
  eq(R.estimateProposal(x.p, x.v, x.a, R.withDefaults({ hireRoundingMin: 60 })).billedMinutes, 180);
  if (!(h60 > h15)) throw new Error('expected 60-min blocks to cost more: ' + h15 + ' vs ' + h60);
  eq(R.validateSettings(R.withDefaults({ hireRoundingMin: 45 })).hireRoundingMin, 'Choose 15, 30 or 60 minutes.');
  eq(Object.keys(R.validateSettings(R.withDefaults({ hireRoundingMin: 60 }))).length, 0);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exitCode = 1;
