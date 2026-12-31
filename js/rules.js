/*
 * Pop-Up Engine — matching rules and estimates.
 *
 * Pure functions only: no DOM, no storage. Everything the app shows about a
 * match is computed here from the current data, so the same code runs in the
 * browser (window.PopUp.rules) and in Node tests (module.exports).
 *
 * Money is always held as integer minor units (pence/cents). One app-wide
 * currency is used for every figure; it is a label, never a conversion.
 */
(function (root) {
  'use strict';

  var DAYS = [
    { id: 'mon', short: 'Mon', long: 'Monday' },
    { id: 'tue', short: 'Tue', long: 'Tuesday' },
    { id: 'wed', short: 'Wed', long: 'Wednesday' },
    { id: 'thu', short: 'Thu', long: 'Thursday' },
    { id: 'fri', short: 'Fri', long: 'Friday' },
    { id: 'sat', short: 'Sat', long: 'Saturday' },
    { id: 'sun', short: 'Sun', long: 'Sunday' }
  ];

  // Fictional town of Larkfield. Coordinates are km east/north of the old
  // market cross. Distances between areas are measured centre to centre.
  var DISTRICTS = [
    { id: 'old-market', name: 'Old Market', x: 0, y: 0 },
    { id: 'canal-quarter', name: 'Canal Quarter', x: 1.2, y: 0.8 },
    { id: 'harbourside', name: 'Harbourside', x: 2.6, y: -0.6 },
    { id: 'millbrook', name: 'Millbrook', x: -1.8, y: 1.5 },
    { id: 'northgate', name: 'Northgate', x: 0.3, y: 3.2 },
    { id: 'elm-park', name: 'Elm Park', x: -3.0, y: -2.0 },
    { id: 'station-road', name: 'Station Road', x: 0.9, y: -1.4 }
  ];

  var FACILITIES = [
    { id: 'seating', label: 'Tables and seating' },
    { id: 'power', label: 'Power sockets' },
    { id: 'sink', label: 'Sink with running water' },
    { id: 'kitchen', label: 'Kitchen or oven' },
    { id: 'open-floor', label: 'Clear floor space' },
    { id: 'screen', label: 'Screen or projector' },
    { id: 'step-free', label: 'Step-free access' },
    { id: 'storage', label: 'Lockable storage' }
  ];

  var CURRENCIES = [
    { code: 'GBP', label: 'Pound sterling (£)' },
    { code: 'EUR', label: 'Euro (€)' },
    { code: 'USD', label: 'US dollar ($)' },
    { code: 'INR', label: 'Indian rupee (₹)' }
  ];

  var STATUSES = [
    { id: 'draft', label: 'Draft' },
    { id: 'reviewing', label: 'Reviewing terms' },
    { id: 'ready', label: 'Ready to discuss' },
    { id: 'agreed', label: 'Agreed in principle' },
    { id: 'shelved', label: 'Shelved' }
  ];

  var DEFAULT_SETTINGS = {
    currency: 'GBP',
    fillRatePct: 70,          // share of planned places expected to sell
    roadFactor: 1.3,          // straight line × this ≈ local travel distance
    travelCostPerKm: 45,      // minor units per km, charged for a round trip
    hireRoundingMin: 30       // venue hire is billed in blocks of this many minutes
  };

  var LIMITS = {
    capacityMax: 500,
    sessionMin: 30,
    sessionMax: 480,
    prepMax: 120,
    travelMin: 0.5,
    travelMax: 50,
    moneyMax: 10000000 // 100,000.00 in major units
  };

  // ---------- small helpers ----------

  function toMinutes(hhmm) {
    if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return NaN;
    var h = Number(hhmm.slice(0, 2));
    var m = Number(hhmm.slice(3, 5));
    if (h > 23 || m > 59) return NaN;
    return h * 60 + m;
  }

  function fromMinutes(total) {
    var h = Math.floor(total / 60);
    var m = total % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function formatDuration(min) {
    var h = Math.floor(min / 60);
    var m = min % 60;
    if (h && m) return h + ' h ' + m + ' min';
    if (h) return h + ' h';
    return m + ' min';
  }

  function districtById(id) {
    for (var i = 0; i < DISTRICTS.length; i++) if (DISTRICTS[i].id === id) return DISTRICTS[i];
    return null;
  }

  function facilityLabel(id) {
    for (var i = 0; i < FACILITIES.length; i++) if (FACILITIES[i].id === id) return FACILITIES[i].label;
    return id;
  }

  function dayLabel(id, long) {
    for (var i = 0; i < DAYS.length; i++) if (DAYS[i].id === id) return long ? DAYS[i].long : DAYS[i].short;
    return id;
  }

  function sortDays(ids) {
    var order = DAYS.map(function (d) { return d.id; });
    return ids.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  /** Straight-line km between two district centres. */
  function straightLineKm(aId, bId) {
    var a = districtById(aId);
    var b = districtById(bId);
    if (!a || !b) return NaN;
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** Estimated one-way travel km = straight line × road factor, 1 dp. */
  function travelKm(aId, bId, settings) {
    var s = withDefaults(settings);
    return round1(straightLineKm(aId, bId) * s.roadFactor);
  }

  function withDefaults(settings) {
    var out = {};
    for (var k in DEFAULT_SETTINGS) out[k] = DEFAULT_SETTINGS[k];
    if (settings) for (var j in settings) if (settings[j] !== undefined && settings[j] !== null) out[j] = settings[j];
    return out;
  }

  /** Total minutes the activity occupies the room: setup + session + pack-down. */
  function requiredMinutes(activity) {
    return (activity.setupMin || 0) + activity.sessionMin + (activity.packdownMin || 0);
  }

  /** Shared days and the common time window. Windows that only touch do not overlap. */
  function timeOverlap(venue, activity) {
    var shared = sortDays(venue.days.filter(function (d) { return activity.days.indexOf(d) !== -1; }));
    var start = Math.max(toMinutes(venue.start), toMinutes(activity.start));
    var end = Math.min(toMinutes(venue.end), toMinutes(activity.end));
    var minutes = Math.max(0, end - start);
    return { days: shared, start: start, end: end, minutes: shared.length ? minutes : 0, windowMinutes: minutes };
  }

  // ---------- cost estimate ----------

  /**
   * One cost model, used by both matches and proposals.
   * input: { hourlyRate, venueFlatFee, hostFee, materialsPerPerson,
   *          ticketPrice, attendees, bookedMinutes, travelKmOneWay,
   *          venueSharePct } — money in minor units.
   */
  function estimateCosts(input, settings) {
    var s = withDefaults(settings);
    var block = s.hireRoundingMin > 0 ? s.hireRoundingMin : 30;
    var billedMinutes = Math.ceil(input.bookedMinutes / block) * block;
    var hire = Math.round(input.hourlyRate * billedMinutes / 60) + (input.venueFlatFee || 0);
    var travelKmRound = round1(input.travelKmOneWay * 2);
    var travel = Math.round(travelKmRound * s.travelCostPerKm);
    var materials = input.materialsPerPerson * input.attendees;
    var host = input.hostFee || 0;
    var fixedCosts = hire + travel + host;
    var totalCosts = fixedCosts + materials;
    var revenue = input.ticketPrice * input.attendees;
    var net = revenue - totalCosts;
    var marginPerHead = input.ticketPrice - input.materialsPerPerson;
    var breakEven = marginPerHead > 0 ? Math.ceil(fixedCosts / marginPerHead) : null;
    var share = typeof input.venueSharePct === 'number' ? input.venueSharePct : 50;
    // Split: each side first recovers its own costs, then shares what is left.
    var venueTake = null;
    var activityTake = null;
    if (net >= 0) {
      venueTake = Math.round(net * share / 100);
      activityTake = net - venueTake;
    }
    return {
      billedMinutes: billedMinutes,
      lines: [
        { id: 'hire', label: 'Venue hire', amount: hire, note: formatDuration(billedMinutes) + ' billed' + (input.venueFlatFee ? ' plus flat fee' : '') },
        { id: 'host', label: 'Host fee', amount: host, note: 'Fixed fee from the activity' },
        { id: 'travel', label: 'Travel', amount: travel, note: travelKmRound + ' km round trip' },
        { id: 'materials', label: 'Materials', amount: materials, note: input.attendees + ' people' }
      ],
      fixedCosts: fixedCosts,
      totalCosts: totalCosts,
      revenue: revenue,
      net: net,
      breakEven: breakEven,
      attendees: input.attendees,
      venueSharePct: share,
      venueTake: venueTake,
      activityTake: activityTake
    };
  }

  // ---------- pair evaluation ----------

  /**
   * Evaluate one venue × activity pair. Returns every rule with actual vs
   * required values, a plain-language detail, and a fix hint on failure.
   */
  function evaluatePair(venue, activity, settings) {
    var s = withDefaults(settings);
    var checks = [];
    var ov = timeOverlap(venue, activity);
    var need = requiredMinutes(activity);

    // 1. Shared day
    if (ov.days.length) {
      checks.push({ id: 'days', label: 'Shared day', status: 'pass',
        detail: 'Both are free on ' + ov.days.map(function (d) { return dayLabel(d, true); }).join(', ') + '.' });
    } else {
      checks.push({ id: 'days', label: 'Shared day', status: 'fail',
        detail: 'Venue is free ' + sortDays(venue.days).map(function (d) { return dayLabel(d); }).join(', ') +
          '; activity runs ' + sortDays(activity.days).map(function (d) { return dayLabel(d); }).join(', ') + '. No day in common.',
        fix: 'Add a shared day to either availability.' });
    }

    // 2. Time overlap long enough
    var timeDetail;
    if (ov.windowMinutes <= 0) {
      timeDetail = 'Venue ' + venue.start + '–' + venue.end + ' and activity ' + activity.start + '–' + activity.end + ' do not overlap.';
      checks.push({ id: 'time', label: 'Time overlap', status: 'fail', detail: timeDetail,
        fix: 'Shift one window so they overlap by at least ' + formatDuration(need) + '.' });
    } else if (ov.windowMinutes < need) {
      checks.push({ id: 'time', label: 'Time overlap', status: 'fail',
        detail: 'Overlap ' + fromMinutes(ov.start) + '–' + fromMinutes(ov.end) + ' is ' + formatDuration(ov.windowMinutes) +
          '; needs ' + formatDuration(need) + ' (setup ' + activity.setupMin + ' + session ' + activity.sessionMin + ' + pack-down ' + activity.packdownMin + ' min).',
        fix: 'Find ' + formatDuration(need - ov.windowMinutes) + ' more overlap, or shorten setup, session or pack-down.' });
    } else {
      var slack = ov.windowMinutes - need;
      checks.push({ id: 'time', label: 'Time overlap', status: 'pass',
        detail: 'Overlap ' + fromMinutes(ov.start) + '–' + fromMinutes(ov.end) + ' (' + formatDuration(ov.windowMinutes) +
          ') fits the ' + formatDuration(need) + ' needed' + (slack ? ', with ' + formatDuration(slack) + ' to spare.' : ' exactly, with no slack.') });
    }

    // 3. Capacity
    var planned = Math.min(venue.capacity, activity.maxGroup);
    if (venue.capacity < activity.minGroup) {
      checks.push({ id: 'capacity', label: 'Capacity', status: 'fail',
        detail: 'Venue holds ' + venue.capacity + '; the activity needs at least ' + activity.minGroup + ' participants to run.',
        fix: 'Lower the activity minimum to ' + venue.capacity + ' or choose a larger room.' });
    } else if (venue.capacity < activity.maxGroup) {
      checks.push({ id: 'capacity', label: 'Capacity', status: 'pass',
        detail: 'Venue holds ' + venue.capacity + ', inside the activity range of ' + activity.minGroup + '–' + activity.maxGroup +
          '. Places capped at ' + planned + '.' });
    } else {
      checks.push({ id: 'capacity', label: 'Capacity', status: 'pass',
        detail: 'Venue holds ' + venue.capacity + ', enough for the activity maximum of ' + activity.maxGroup + '. Plan ' + planned + ' places.' });
    }

    // 4. Facilities
    var missing = (activity.needs || []).filter(function (n) { return (venue.facilities || []).indexOf(n) === -1; });
    if (missing.length) {
      checks.push({ id: 'facilities', label: 'Facilities', status: 'fail',
        detail: 'Missing: ' + missing.map(facilityLabel).join(', ').toLowerCase() + '.',
        fix: 'Confirm the venue can provide it, or drop the requirement if it is optional.' });
    } else {
      checks.push({ id: 'facilities', label: 'Facilities', status: 'pass',
        detail: (activity.needs && activity.needs.length)
          ? 'Venue has everything needed: ' + activity.needs.map(facilityLabel).join(', ').toLowerCase() + '.'
          : 'The activity lists no special facilities.' });
    }

    // 5. Distance
    var km = travelKm(venue.district, activity.district, s);
    var straight = round1(straightLineKm(venue.district, activity.district));
    if (km > activity.maxTravelKm) {
      checks.push({ id: 'distance', label: 'Travel distance', status: 'fail',
        detail: 'About ' + km + ' km each way (' + straight + ' km straight line × ' + s.roadFactor + '); the activity travels up to ' + activity.maxTravelKm + ' km.',
        fix: 'Raise the travel limit to ' + km + ' km or pair with a closer venue.' });
    } else {
      checks.push({ id: 'distance', label: 'Travel distance', status: 'pass',
        detail: 'About ' + km + ' km each way (' + straight + ' km straight line × ' + s.roadFactor + '), within the ' + activity.maxTravelKm + ' km limit.' });
    }

    // Estimate (only advisory; can warn, never fails a pair)
    var expected = Math.max(0, Math.round(planned * s.fillRatePct / 100));
    var est = estimateCosts({
      hourlyRate: venue.hourlyRate,
      venueFlatFee: venue.flatFee,
      hostFee: activity.hostFee,
      materialsPerPerson: activity.materialsPerPerson,
      ticketPrice: activity.ticketPrice,
      attendees: expected,
      bookedMinutes: need,
      travelKmOneWay: km,
      venueSharePct: 50
    }, s);

    var warnings = [];
    if (expected < activity.minGroup) {
      warnings.push('At ' + s.fillRatePct + '% fill you would expect ' + expected + ' people, below the minimum of ' + activity.minGroup + '.');
    }
    if (est.net < 0) {
      warnings.push('Estimated loss at ' + s.fillRatePct + '% fill. Break-even needs ' +
        (est.breakEven === null ? 'a ticket price above materials cost' : est.breakEven + ' tickets') + '.');
    } else if (est.breakEven !== null && est.breakEven > planned) {
      warnings.push('Break-even needs ' + est.breakEven + ' tickets but only ' + planned + ' places are planned.');
    }
    checks.push({ id: 'money', label: 'Estimated money', status: warnings.length ? 'warn' : 'pass',
      detail: warnings.length ? warnings.join(' ') : 'Estimated to cover costs at ' + s.fillRatePct + '% fill (' + expected + ' of ' + planned + ' places).' });

    var fails = checks.filter(function (c) { return c.status === 'fail'; }).length;
    var warns = checks.filter(function (c) { return c.status === 'warn'; }).length;

    return {
      key: venue.id + '|' + activity.id,
      venueId: venue.id,
      activityId: activity.id,
      checks: checks,
      failCount: fails,
      warnCount: warns,
      verdict: fails === 0 ? 'workable' : (fails === 1 ? 'near' : 'unworkable'),
      overlap: ov,
      requiredMinutes: need,
      plannedPlaces: planned,
      expectedAttendees: expected,
      travelKm: km,
      estimate: est
    };
  }

  /** Every venue × activity pair, best first: fewer fails, fewer warnings, then higher net. */
  function evaluateAll(opportunities, settings) {
    var venues = opportunities.filter(function (o) { return o.kind === 'venue'; });
    var acts = opportunities.filter(function (o) { return o.kind === 'activity'; });
    var out = [];
    venues.forEach(function (v) {
      acts.forEach(function (a) { out.push(evaluatePair(v, a, settings)); });
    });
    out.sort(function (a, b) {
      if (a.failCount !== b.failCount) return a.failCount - b.failCount;
      if (a.warnCount !== b.warnCount) return a.warnCount - b.warnCount;
      return b.estimate.net - a.estimate.net;
    });
    return out;
  }

  // ---------- validation ----------

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function isMoney(n) { return isInt(n) && n >= 0 && n <= LIMITS.moneyMax; }
  function trimLen(s) { return typeof s === 'string' ? s.trim().length : 0; }

  /** Returns { field: message } for an opportunity. Empty object = valid. */
  function validateOpportunity(o) {
    var e = {};
    if (!trimLen(o.businessName)) e.businessName = 'Enter the business name.';
    else if (o.businessName.trim().length > 60) e.businessName = 'Keep the business name to 60 characters or fewer.';
    if (!trimLen(o.offerTitle)) e.offerTitle = o.kind === 'venue' ? 'Describe the space on offer.' : 'Name the activity.';
    else if (o.offerTitle.trim().length > 80) e.offerTitle = 'Keep this to 80 characters or fewer.';
    if (o.description && o.description.length > 280) e.description = 'Keep the description to 280 characters or fewer.';
    if (!districtById(o.district)) e.district = 'Choose an area of Larkfield.';
    if (o.locationNote && o.locationNote.length > 80) e.locationNote = 'Keep the location note to 80 characters or fewer.';
    if (!o.days || !o.days.length) e.days = 'Pick at least one day.';

    var s = toMinutes(o.start);
    var en = toMinutes(o.end);
    if (isNaN(s)) e.start = 'Enter a start time.';
    if (isNaN(en)) e.end = 'Enter an end time.';
    if (!isNaN(s) && !isNaN(en)) {
      if (en <= s) e.end = 'End must be after start. Overnight windows are not supported.';
      else if (en - s < 30) e.end = 'The window must be at least 30 minutes long.';
    }

    if (o.kind === 'venue') {
      if (!isInt(o.capacity) || o.capacity < 1 || o.capacity > LIMITS.capacityMax) e.capacity = 'Enter a whole number of people from 1 to ' + LIMITS.capacityMax + '.';
      if (!isMoney(o.hourlyRate)) e.hourlyRate = 'Enter an hourly rate of 0 or more.';
      if (!isMoney(o.flatFee)) e.flatFee = 'Enter a flat fee of 0 or more.';
    } else if (o.kind === 'activity') {
      if (!isInt(o.sessionMin) || o.sessionMin < LIMITS.sessionMin || o.sessionMin > LIMITS.sessionMax) e.sessionMin = 'Enter a session length from ' + LIMITS.sessionMin + ' to ' + LIMITS.sessionMax + ' minutes.';
      if (!isInt(o.setupMin) || o.setupMin < 0 || o.setupMin > LIMITS.prepMax) e.setupMin = 'Enter setup time from 0 to ' + LIMITS.prepMax + ' minutes.';
      if (!isInt(o.packdownMin) || o.packdownMin < 0 || o.packdownMin > LIMITS.prepMax) e.packdownMin = 'Enter pack-down time from 0 to ' + LIMITS.prepMax + ' minutes.';
      if (!isInt(o.minGroup) || o.minGroup < 1 || o.minGroup > LIMITS.capacityMax) e.minGroup = 'Enter a whole number from 1 to ' + LIMITS.capacityMax + '.';
      if (!isInt(o.maxGroup) || o.maxGroup < 1 || o.maxGroup > LIMITS.capacityMax) e.maxGroup = 'Enter a whole number from 1 to ' + LIMITS.capacityMax + '.';
      else if (isInt(o.minGroup) && o.maxGroup < o.minGroup) e.maxGroup = 'Maximum must be at least the minimum (' + o.minGroup + ').';
      if (typeof o.maxTravelKm !== 'number' || !isFinite(o.maxTravelKm) || o.maxTravelKm < LIMITS.travelMin || o.maxTravelKm > LIMITS.travelMax) e.maxTravelKm = 'Enter a distance from ' + LIMITS.travelMin + ' to ' + LIMITS.travelMax + ' km.';
      if (!isMoney(o.hostFee)) e.hostFee = 'Enter a host fee of 0 or more.';
      if (!isMoney(o.materialsPerPerson)) e.materialsPerPerson = 'Enter a materials cost of 0 or more.';
      if (!isMoney(o.ticketPrice)) e.ticketPrice = 'Enter a ticket price of 0 or more.';
      if (!e.sessionMin && !e.setupMin && !e.packdownMin && !e.end && !isNaN(s) && !isNaN(en)) {
        var needed = requiredMinutes(o);
        if (en - s < needed) e.end = 'This window is ' + formatDuration(en - s) + ' but setup, session and pack-down need ' + formatDuration(needed) + '.';
      }
    } else {
      e.kind = 'Choose venue or activity.';
    }
    return e;
  }

  /** Validate proposal terms against the live venue and activity. */
  function validateProposal(p, venue, activity) {
    var e = {};
    if (!trimLen(p.title)) e.title = 'Give the proposal a title.';
    else if (p.title.trim().length > 90) e.title = 'Keep the title to 90 characters or fewer.';
    if (p.notes && p.notes.length > 1000) e.notes = 'Keep notes to 1,000 characters or fewer.';
    if (!STATUSES.some(function (s) { return s.id === p.status; })) e.status = 'Choose a status.';
    if (!venue || !activity) return e; // source removed: only text fields can be checked
    var ov = timeOverlap(venue, activity);
    if (ov.days.indexOf(p.day) === -1) e.day = 'Choose a day both sides are free.';
    var st = toMinutes(p.start);
    var need = requiredMinutes(activity);
    if (isNaN(st)) e.start = 'Enter a start time.';
    else if (st < ov.start || st + need > ov.end) {
      var latest = ov.end - need;
      e.start = latest >= ov.start
        ? 'Start between ' + fromMinutes(ov.start) + ' and ' + fromMinutes(latest) + ' so the ' + formatDuration(need) + ' booking fits the overlap.'
        : 'The overlap is too short for the ' + formatDuration(need) + ' booking.';
    }
    var planned = Math.min(venue.capacity, activity.maxGroup);
    if (!isInt(p.attendees) || p.attendees < 1) e.attendees = 'Enter a whole number of expected people.';
    else if (p.attendees > planned) e.attendees = 'At most ' + planned + ' (the smaller of venue capacity and activity maximum).';
    else if (p.attendees < activity.minGroup) e.attendees = 'At least ' + activity.minGroup + ' (the activity\u2019s minimum group).';
    if (!isMoney(p.ticketPrice)) e.ticketPrice = 'Enter a ticket price of 0 or more.';
    if (!isInt(p.venueSharePct) || p.venueSharePct < 0 || p.venueSharePct > 100) e.venueSharePct = 'Enter a whole percentage from 0 to 100.';
    return e;
  }

  /**
   * Is a proposal feasible against the current venue and activity?
   * Combines the pair's hard rules (day, time, capacity, facilities, distance)
   * with the proposal's own terms (day, start, attendees). Only when ok is true
   * may an estimate be shown or the proposal be presented as workable.
   *   pairFails  - failing pair checks; the proposal form cannot fix these
   *   termIssues - plain-language problems with the saved terms; the form can
   */
  function proposalFeasibility(p, venue, activity, settings) {
    if (!venue || !activity) return { ok: false, removed: true, pairFails: [], termIssues: [] };
    var m = evaluatePair(venue, activity, settings);
    var pairFails = m.checks.filter(function (c) { return c.status === 'fail'; });
    var errs = validateProposal(p, venue, activity);
    var planned = Math.min(venue.capacity, activity.maxGroup);
    var termIssues = [];
    if (errs.day) termIssues.push({ field: 'day', text: dayLabel(p.day, true) + ' is no longer a day both sides are free.' });
    else if (errs.start) termIssues.push({ field: 'start', text: 'The booked time (' + p.start + ') no longer fits: ' + errs.start.charAt(0).toLowerCase() + errs.start.slice(1) });
    if (errs.attendees) {
      termIssues.push({ field: 'attendees', text: isInt(p.attendees) && p.attendees < activity.minGroup
        ? 'Expected people (' + p.attendees + ') is below the activity\u2019s minimum group of ' + activity.minGroup + ', so the session would not run.'
        : 'Expected people (' + p.attendees + ') is more than the ' + planned + ' places now available.' });
    }
    return { ok: !pairFails.length && !termIssues.length, removed: false, pairFails: pairFails, termIssues: termIssues, match: m };
  }

  /** Estimate for saved proposal terms. */
  function estimateProposal(p, venue, activity, settings) {
    return estimateCosts({
      hourlyRate: venue.hourlyRate,
      venueFlatFee: venue.flatFee,
      hostFee: activity.hostFee,
      materialsPerPerson: activity.materialsPerPerson,
      ticketPrice: p.ticketPrice,
      attendees: p.attendees,
      bookedMinutes: requiredMinutes(activity),
      travelKmOneWay: travelKm(venue.district, activity.district, settings),
      venueSharePct: p.venueSharePct
    }, settings);
  }

  function validateSettings(s) {
    var e = {};
    if (!CURRENCIES.some(function (c) { return c.code === s.currency; })) e.currency = 'Choose a currency.';
    if (!isInt(s.fillRatePct) || s.fillRatePct < 10 || s.fillRatePct > 100) e.fillRatePct = 'Enter a whole percentage from 10 to 100.';
    if (typeof s.roadFactor !== 'number' || !isFinite(s.roadFactor) || s.roadFactor < 1 || s.roadFactor > 3) e.roadFactor = 'Enter a factor from 1.0 to 3.0.';
    if (!isMoney(s.travelCostPerKm) || s.travelCostPerKm > 100000) e.travelCostPerKm = 'Enter a cost of 0 or more.';
    if ([15, 30, 60].indexOf(s.hireRoundingMin) === -1) e.hireRoundingMin = 'Choose 15, 30 or 60 minutes.';
    return e;
  }

  var api = {
    DAYS: DAYS,
    DISTRICTS: DISTRICTS,
    FACILITIES: FACILITIES,
    CURRENCIES: CURRENCIES,
    STATUSES: STATUSES,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    LIMITS: LIMITS,
    proposalFeasibility: proposalFeasibility,
    toMinutes: toMinutes,
    fromMinutes: fromMinutes,
    formatDuration: formatDuration,
    districtById: districtById,
    facilityLabel: facilityLabel,
    dayLabel: dayLabel,
    sortDays: sortDays,
    straightLineKm: straightLineKm,
    travelKm: travelKm,
    withDefaults: withDefaults,
    requiredMinutes: requiredMinutes,
    timeOverlap: timeOverlap,
    estimateCosts: estimateCosts,
    evaluatePair: evaluatePair,
    evaluateAll: evaluateAll,
    validateOpportunity: validateOpportunity,
    validateProposal: validateProposal,
    estimateProposal: estimateProposal,
    validateSettings: validateSettings
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.PopUp = root.PopUp || {}; root.PopUp.rules = api; }
})(typeof window !== 'undefined' ? window : this);
