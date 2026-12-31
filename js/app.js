/*
 * Pop-Up Engine — UI.
 * Renders views from the store, computes matches with PopUp.rules on every
 * render (nothing is hard-coded), and handles forms, dialogs and keyboard use.
 */
(function () {
  'use strict';

  var R = window.PopUp.rules;
  var store = window.PopUp.store;

  var VIEWS = ['story', 'matches', 'opportunities', 'proposals', 'rules'];
  var ui = {
    view: 'matches',
    matchFilter: 'workable',
    proposalFilter: 'all',
    dialogReturnId: null,
    dialogReturnFallback: null
  };

  var $panel = document.getElementById('panel');
  var $story = document.getElementById('story');
  var story = window.PopUp.story;
  var $dialog = document.getElementById('dialog');
  var $confirm = document.getElementById('confirm');
  var $toast = document.getElementById('toast');
  var $notice = document.getElementById('notice');

  // ---------- formatting ----------

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var fmtCache = {};
  function money(minor) {
    var code = store.state.settings.currency;
    if (!fmtCache[code]) {
      fmtCache[code] = new Intl.NumberFormat('en-GB', { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return fmtCache[code].format((minor || 0) / 100);
  }
  function signedMoney(minor) { return (minor < 0 ? '−' : '') + money(Math.abs(minor)); }
  function currencySymbol() {
    var parts = new Intl.NumberFormat('en-GB', { style: 'currency', currency: store.state.settings.currency }).formatToParts(0);
    for (var i = 0; i < parts.length; i++) if (parts[i].type === 'currency') return parts[i].value;
    return store.state.settings.currency;
  }
  function majorString(minor) { return (minor / 100).toFixed(2); }

  function daysText(ids) { return R.sortDays(ids).map(function (d) { return R.dayLabel(d); }).join(', '); }
  function windowText(o) { return daysText(o.days) + ', ' + o.start + '–' + o.end; }
  function districtName(id) { var d = R.districtById(id); return d ? d.name : 'Unknown area'; }
  function statusLabel(id) {
    for (var i = 0; i < R.STATUSES.length; i++) if (R.STATUSES[i].id === id) return R.STATUSES[i].label;
    return id;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  function initials(name) {
    var words = String(name || '').replace(/[^A-Za-z0-9\u00C0-\u024F ]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    return (words[0].charAt(0) + (words[1] ? words[1].charAt(0) : '')).toUpperCase();
  }

  function venues() { return store.state.opportunities.filter(function (o) { return o.kind === 'venue'; }); }
  function activities() { return store.state.opportunities.filter(function (o) { return o.kind === 'activity'; }); }
  function allMatches() { return R.evaluateAll(store.state.opportunities, store.state.settings); }

  // ---------- icons (inline, no external assets) ----------

  var ICONS = {
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16 14.6c2.4-.2 4 1.3 4.6 4.4"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2s1.1 1.7 2.8 2.1 2.9 1 2.9 2.2-1.3 2.1-2.9 2.1c-1.3 0-2.4-.6-2.9-1.5M12 6.3v1.5M12 16.2v1.5"/>',
    tools: '<path d="M14.5 6.5a3.5 3.5 0 0 0 4.6 4.6l-8.6 8.6a2 2 0 0 1-2.8-2.8l8.6-8.6"/><path d="M4 4l4 4"/>',
    route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h6"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.3v.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M15.5 5.5l3 3L9 18l-4 1 1-4z"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
    store: '<path d="M4 9l1.5-4.5h13L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/><path d="M5.5 11.5V20h13v-8.5M10 20v-4.5h4V20"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>'
  };
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }

  function monogram(o) {
    return '<span class="mono mono--' + o.kind + '" aria-hidden="true">' + esc(initials(o.businessName)) + '</span>';
  }

  // ---------- announcements ----------

  var toastTimer = null;
  function toast(text) {
    $toast.textContent = text;
    $toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $toast.classList.remove('is-visible'); }, 4000);
  }

  function showNotice(n) {
    if (!n) { $notice.innerHTML = ''; return; }
    $notice.innerHTML = '<div class="notice notice--' + esc(n.tone) + '" role="alert">' + icon('alert') + '<p>' + esc(n.text) +
      '</p><button type="button" class="btn btn--quiet btn--small" data-action="dismiss-notice">Dismiss</button></div>';
  }

  // ---------- routing & tabs ----------

  function setView(view, focusPanel) {
    if (VIEWS.indexOf(view) === -1) view = 'story';
    var changed = view !== ui.view;
    ui.view = view;
    if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
    render();
    if (changed) window.scrollTo(0, 0);
    if (focusPanel) activePanel().focus();
  }

  function activePanel() {
    return ui.view === 'story' ? (document.getElementById('story-h-0') || $story) : $panel;
  }

  function renderTabs(ms) {
    var tabs = document.querySelectorAll('[role="tab"]');
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var on = t.getAttribute('data-view') === ui.view;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && t.id !== 'tab-story') $panel.setAttribute('aria-labelledby', t.id);
      if (on) {
        var list = t.parentNode;
        if (list.scrollWidth > list.clientWidth) list.scrollLeft = Math.max(0, t.offsetLeft - 16);
      }
    }
    var workable = ms.filter(function (m) { return m.verdict === 'workable'; }).length;
    var cm = document.getElementById('count-matches');
    cm.textContent = workable ? String(workable) : '';
    cm.setAttribute('aria-label', plural(workable, 'workable match', 'workable matches'));
    document.getElementById('count-opportunities').textContent = store.state.opportunities.length ? String(store.state.opportunities.length) : '';
    document.getElementById('count-proposals').textContent = store.state.proposals.length ? String(store.state.proposals.length) : '';
  }

  document.getElementById('tablist').addEventListener('keydown', function (ev) {
    var keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (keys.indexOf(ev.key) === -1) return;
    ev.preventDefault();
    var i = VIEWS.indexOf(ui.view);
    if (ev.key === 'ArrowLeft') i = (i + VIEWS.length - 1) % VIEWS.length;
    if (ev.key === 'ArrowRight') i = (i + 1) % VIEWS.length;
    if (ev.key === 'Home') i = 0;
    if (ev.key === 'End') i = VIEWS.length - 1;
    setView(VIEWS[i]);
    document.getElementById('tab-' + VIEWS[i]).focus();
  });

  // ---------- render ----------

  function render() {
    var activeId = document.activeElement && document.activeElement.id;
    var ms = allMatches();
    renderTabs(ms);
    var html = '';
    var isStory = ui.view === 'story';
    $story.hidden = !isStory;
    $panel.hidden = isStory;
    if (isStory) story.update(storyModel(ms));
    story.setActive(isStory);
    if (isStory) html = '';
    else if (ui.view === 'matches') html = viewMatches(ms);
    else if (ui.view === 'opportunities') html = viewOpportunities(ms);
    else if (ui.view === 'proposals') html = viewProposals();
    else html = viewRules();
    $panel.innerHTML = html;
    document.body.setAttribute('data-view', ui.view);
    if (activeId) {
      var el = document.getElementById(activeId);
      if (el && el !== document.activeElement && !$dialog.open && !$confirm.open) el.focus();
    }
  }

  // ---------- shared match pieces ----------

  function verdictBadge(m) {
    if (m.verdict === 'workable') {
      return '<span class="verdict verdict--workable">' + icon('check') + (m.warnCount ? 'Workable, check money' : 'Workable') + '</span>';
    }
    if (m.verdict === 'near') return '<span class="verdict verdict--near">' + icon('alert') + 'Near miss: 1 rule fails</span>';
    return '<span class="verdict verdict--unworkable">' + icon('cross') + 'Not workable: ' + m.failCount + ' rules fail</span>';
  }

  var CHECK_SHORT = { days: 'Day', time: 'Time', capacity: 'Capacity', facilities: 'Facilities', distance: 'Distance', money: 'Money' };
  var CHECK_ICON = { days: 'calendar', time: 'clock', capacity: 'people', facilities: 'tools', distance: 'route', money: 'coin' };

  function rulePills(m) {
    return '<ul class="pills" aria-label="Rule results">' + m.checks.map(function (c) {
      var word = c.status === 'pass' ? 'passes' : (c.status === 'warn' ? 'needs a check' : 'fails');
      return '<li class="pill pill--' + c.status + '">' + icon(c.status === 'pass' ? 'check' : (c.status === 'warn' ? 'alert' : 'cross')) +
        '<span>' + esc(CHECK_SHORT[c.id]) + '<span class="sr-only"> ' + word + '</span></span></li>';
    }).join('') + '</ul>';
  }

  function weekStrip(v, a, shared) {
    return '<div class="week" aria-hidden="true">' + R.DAYS.map(function (d) {
      var hv = v.days.indexOf(d.id) !== -1, ha = a.days.indexOf(d.id) !== -1, sh = shared.indexOf(d.id) !== -1;
      return '<span class="week__day' + (sh ? ' is-shared' : '') + '"><span class="week__name">' + d.short.slice(0, 2) + '</span>' +
        '<span class="week__v' + (hv ? ' is-on' : '') + '"></span><span class="week__a' + (ha ? ' is-on' : '') + '"></span></span>';
    }).join('') + '</div>';
  }

  /** Signature element: both windows on one time axis, overlap column and the booking marked. */
  function timeline(v, a, m) {
    var vs = R.toMinutes(v.start), ve = R.toMinutes(v.end);
    var as = R.toMinutes(a.start), ae = R.toMinutes(a.end);
    var from = Math.floor(Math.min(vs, as) / 60) * 60;
    var to = Math.ceil(Math.max(ve, ae) / 60) * 60;
    if (to - from < 240) to = Math.min(24 * 60, from + 240);
    var span = to - from;
    function pct(min) { return ((min - from) / span * 100).toFixed(2) + '%'; }
    function width(a1, b1) { return ((b1 - a1) / span * 100).toFixed(2) + '%'; }

    var step = span > 600 ? 120 : 60;
    var grid = '', ticks = '';
    for (var t = from; t <= to; t += step) {
      grid += '<span class="tl__gl" style="left:' + pct(t) + '"></span>';
      ticks += '<span class="tl__tick" style="left:' + pct(t) + '">' + R.fromMinutes(t) + '</span>';
    }

    var ov = m.overlap;
    var shared = ov.days;
    var ovHtml = '', needHtml = '';
    if (ov.windowMinutes > 0) {
      ovHtml = '<span class="tl__ov' + (shared.length ? '' : ' is-dayless') + '" style="left:' + pct(ov.start) + ';width:' + width(ov.start, ov.end) + '"></span>';
      var fits = m.requiredMinutes <= ov.windowMinutes;
      var needEnd = Math.min(ov.start + m.requiredMinutes, to);
      needHtml = '<span class="tl__need' + (fits ? '' : ' is-over') + '" style="left:' + pct(ov.start) + ';width:' + width(ov.start, needEnd) + '">' +
        '<span>' + (fits ? 'Booking ' : 'Needs ') + R.formatDuration(m.requiredMinutes) + '</span></span>';
    }

    var text = 'Venue free ' + windowText(v) + '. Activity available ' + windowText(a) + '. ' +
      (shared.length && ov.windowMinutes > 0
        ? 'Overlap on ' + daysText(shared) + ' from ' + R.fromMinutes(ov.start) + ' to ' + R.fromMinutes(ov.end) + ' (' + R.formatDuration(ov.windowMinutes) + '). Booking needs ' + R.formatDuration(m.requiredMinutes) + '.'
        : 'No usable overlap.');

    return '<figure class="tl">' +
      '<figcaption class="sr-only">' + esc(text) + '</figcaption>' +
      '<div class="tl__top" aria-hidden="true">' + weekStrip(v, a, shared) +
        '<span class="tl__legend"><span class="key key--v"></span>Venue <span class="key key--a"></span>Activity <span class="key key--ov"></span>Overlap</span></div>' +
      '<div class="tl__plot" aria-hidden="true">' + grid + ovHtml +
        '<div class="tl__row"><span class="tl__bar tl__bar--v" style="left:' + pct(vs) + ';width:' + width(vs, ve) + '">' + esc(v.start + '–' + v.end) + '</span></div>' +
        '<div class="tl__row"><span class="tl__bar tl__bar--a" style="left:' + pct(as) + ';width:' + width(as, ae) + '">' + esc(a.start + '–' + a.end) + '</span></div>' +
        '<div class="tl__row tl__row--need">' + needHtml + '</div>' +
        '<div class="tl__axis">' + ticks + '</div>' +
      '</div>' +
    '</figure>';
  }

  function estimateTotals(est) {
    return '<dl class="totals">' +
      '<div><dt>Est. ticket income</dt><dd>' + money(est.revenue) + '</dd></div>' +
      '<div><dt>Est. costs</dt><dd>' + money(est.totalCosts) + '</dd></div>' +
      '<div class="totals__net ' + (est.net < 0 ? 'is-loss' : 'is-gain') + '"><dt>' + (est.net < 0 ? 'Est. shortfall' : 'Est. left to share') + '</dt><dd>' + signedMoney(est.net) + '</dd></div>' +
    '</dl>';
  }

  function breakdownTable(est) {
    var rows = est.lines.map(function (l) {
      return '<tr><th scope="row">' + esc(l.label) + '<span class="note">' + esc(l.note) + '</span></th><td>' + money(l.amount) + '</td></tr>';
    }).join('');
    return '<table class="breakdown"><caption class="sr-only">Estimated costs</caption><tbody>' + rows +
      '<tr class="breakdown__sum"><th scope="row">Total costs</th><td>' + money(est.totalCosts) + '</td></tr>' +
      '<tr><th scope="row">Ticket income</th><td>' + money(est.revenue) + '</td></tr>' +
      '<tr><th scope="row">Break-even</th><td>' + (est.breakEven === null ? 'Not reachable' : plural(est.breakEven, 'ticket')) + '</td></tr>' +
      '</tbody></table>' +
      '<p class="limits">' + icon('alert') + '<span>Estimate only. Excludes tax, card fees, insurance, licences, staff time, marketing and no-shows beyond the fill rate.</span></p>';
  }

  function matchActions(m, v, a, base, primaryClass) {
    var existing = store.findProposalForPair(v.id, a.id);
    var html = '';
    if (existing) {
      html += '<button type="button" class="btn ' + primaryClass + '" id="' + esc(base) + '-open" data-action="edit-proposal" data-id="' + esc(existing.id) + '">Open saved proposal</button>';
    } else if (m.verdict === 'workable') {
      html += '<button type="button" class="btn ' + primaryClass + '" id="' + esc(base) + '-draft" data-action="new-proposal" data-venue="' + esc(v.id) + '" data-activity="' + esc(a.id) + '">' + icon('plus') + 'Draft a proposal</button>';
    }
    html += '<button type="button" class="btn btn--quiet" id="' + esc(base) + '-ev" data-action="edit-opportunity" data-id="' + esc(v.id) + '">' + icon('edit') + 'Edit venue</button>';
    html += '<button type="button" class="btn btn--quiet" id="' + esc(base) + '-ea" data-action="edit-opportunity" data-id="' + esc(a.id) + '">' + icon('edit') + 'Edit activity</button>';
    return html;
  }

  // ---------- matches view ----------

  function ticketActions(m, v, a) {
    var base = 'hero-' + m.venueId + '-' + m.activityId;
    var existing = store.findProposalForPair(v.id, a.id);
    if (existing) return '<button type="button" class="btn btn--accent" id="' + esc(base) + '-open" data-action="edit-proposal" data-id="' + esc(existing.id) + '">Open saved proposal</button>' +
      '<a class="btn btn--quiet" href="#match-list" id="' + esc(base) + '-why">See every match</a>';
    if (m.verdict === 'workable') return '<button type="button" class="btn btn--accent" id="' + esc(base) + '-draft" data-action="new-proposal" data-venue="' + esc(v.id) + '" data-activity="' + esc(a.id) + '">' + icon('plus') + 'Draft a proposal</button>' +
      '<a class="btn btn--quiet" href="#match-list" id="' + esc(base) + '-why">See every match</a>';
    var fail = m.checks.filter(function (c) { return c.status === 'fail'; })[0];
    var target = (fail && (fail.id === 'capacity' || fail.id === 'facilities')) ? v : a;
    return '<button type="button" class="btn btn--accent" id="' + esc(base) + '-fix" data-action="edit-opportunity" data-id="' + esc(target.id) + '">' + icon('edit') + 'Edit ' + esc(target.businessName) + '</button>';
  }

  function heroTicket(m) {
    var v = store.getOpportunity(m.venueId);
    var a = store.getOpportunity(m.activityId);
    var fail = m.checks.filter(function (c) { return c.status === 'fail'; })[0];
    var ov = m.overlap;
    var est = m.estimate;
    var flag = m.verdict === 'workable' ? 'Best current match' : 'Closest to working';
    return '<article class="ticket" aria-labelledby="ticket-h">' +
      '<p class="ticket__flag">' + icon(m.verdict === 'workable' ? 'spark' : 'alert') + esc(flag) + '</p>' +
      '<h2 class="sr-only" id="ticket-h">' + esc(flag + ': ' + v.businessName + ' with ' + a.businessName) + '</h2>' +
      '<div class="ticket__halves">' +
        '<div class="ticket__half ticket__half--v">' + monogram(v) +
          '<p class="ticket__role">Spare space</p><p class="ticket__name">' + esc(v.businessName) + '</p><p class="ticket__offer">' + esc(v.offerTitle) + '</p></div>' +
        '<span class="ticket__join" aria-hidden="true">+</span>' +
        '<div class="ticket__half ticket__half--a">' + monogram(a) +
          '<p class="ticket__role">Activity</p><p class="ticket__name">' + esc(a.businessName) + '</p><p class="ticket__offer">' + esc(a.offerTitle) + '</p></div>' +
      '</div>' +
      '<div class="ticket__stub">' +
        (m.verdict === 'workable'
          ? '<dl class="ticket__facts">' +
              '<div><dt>' + icon('clock') + 'Overlap</dt><dd>' + esc(daysText(ov.days)) + ' ' + R.fromMinutes(ov.start) + '–' + R.fromMinutes(ov.end) + '</dd></div>' +
              '<div><dt>' + icon('people') + 'Places</dt><dd>' + m.plannedPlaces + '</dd></div>' +
              '<div><dt>' + icon('coin') + 'Est. left to share</dt><dd class="' + (est.net < 0 ? 'is-loss' : '') + '">' + signedMoney(est.net) + '</dd></div>' +
            '</dl>'
          : '<p class="ticket__fix"><strong>' + esc(fail.label) + ':</strong> ' + esc(fail.detail) + (fail.fix ? ' ' + esc(fail.fix) : '') + '</p>') +
        '<div class="ticket__actions">' + ticketActions(m, v, a) + '</div>' +
      '</div>' +
    '</article>';
  }

  function startSteps(vs, as, ms) {
    var workable = ms.filter(function (m) { return m.verdict === 'workable'; });
    var steps = [
      { done: vs.length > 0, title: 'Add spare space', text: 'A café, hall or studio with a quiet weekly window.', btn: '<button type="button" class="btn btn--small btn--primary" id="step-venue" data-action="new-opportunity" data-kind="venue">Add a venue</button>' },
      { done: as.length > 0, title: 'Add an activity', text: 'A maker or host who needs a room for a session.', btn: '<button type="button" class="btn btn--small btn--primary" id="step-activity" data-action="new-opportunity" data-kind="activity">Add an activity</button>' },
      { done: workable.length > 0, title: 'Find a workable match', text: 'Every pair is checked against five rules.', btn: '<a class="btn btn--small btn--primary" href="#match-list" id="step-review">Review matches</a>' },
      { done: store.state.proposals.length > 0, title: 'Save a proposal', text: 'Adjust the offer and track its status.', btn: store.state.proposals.length ? '<a class="btn btn--small btn--primary" href="#proposals" id="step-props">View proposals</a>' : workable.length ? '<button type="button" class="btn btn--small btn--primary" id="step-draft" data-action="new-proposal" data-venue="' + esc(workable[0].venueId) + '" data-activity="' + esc(workable[0].activityId) + '">Draft from best match</button>' : '' }
    ];
    var current = -1;
    for (var i = 0; i < steps.length; i++) if (!steps[i].done) { current = i; break; }
    return '<section class="steps-wrap" aria-labelledby="steps-h"><div class="wrap">' +
      '<h2 class="steps__title" id="steps-h">' + (current === -1 ? 'The flow in four steps' : 'Start here') + '</h2>' +
      '<ol class="steps">' + steps.map(function (s, idx) {
        var state = s.done ? 'done' : (idx === current ? 'current' : 'todo');
        return '<li class="step step--' + state + '"><span class="step__n" aria-hidden="true">' + (s.done ? icon('check') : (idx + 1)) + '</span>' +
          '<div class="step__body"><p class="step__title">' + esc(s.title) + (s.done ? '<span class="sr-only"> (done)</span>' : '') + '</p><p class="step__text">' + esc(s.text) + '</p>' +
          (s.btn && state !== 'todo' ? (state === 'current' ? s.btn : s.btn.replace('btn--primary', 'btn--quiet btn--link')) : '') + '</div></li>';
      }).join('') + '</ol></div></section>';
  }

  function matchCard(m) {
    var v = store.getOpportunity(m.venueId);
    var a = store.getOpportunity(m.activityId);
    var existing = store.findProposalForPair(v.id, a.id);
    var base = 'm-' + m.venueId + '-' + m.activityId;
    var fails = m.checks.filter(function (c) { return c.status !== 'pass'; });
    var why = m.checks.map(function (c) {
      return '<li class="why why--' + c.status + '">' + icon(CHECK_ICON[c.id], 'why__ico') +
        '<div><p class="why__title">' + esc(c.label) + ' <span class="why__state">' + (c.status === 'pass' ? 'Pass' : (c.status === 'warn' ? 'Check' : 'Fails')) + '</span></p>' +
        '<p class="why__detail">' + esc(c.detail) + '</p>' + (c.fix ? '<p class="why__fix">Could work if: ' + esc(c.fix) + '</p>' : '') + '</div></li>';
    }).join('');
    var problems = fails.length && m.verdict !== 'unworkable'
      ? '<ul class="problems">' + fails.map(function (c) {
          return '<li class="problem problem--' + c.status + '">' + icon(c.status === 'fail' ? 'cross' : 'alert') + '<p><strong>' + esc(c.label) + '.</strong> ' + esc(c.detail) + (c.fix ? ' <span class="problem__fix">Could work if: ' + esc(c.fix) + '</span>' : '') + '</p></li>';
        }).join('') + '</ul>'
      : '';

    return '<article class="match match--' + m.verdict + '" aria-labelledby="' + esc(base) + '-h">' +
      '<header class="match__head">' +
        '<div class="match__monos">' + monogram(v) + monogram(a) + '</div>' +
        '<div class="match__names">' +
          '<h3 class="match__title" id="' + esc(base) + '-h">' + esc(v.businessName) + '<span class="match__plus" aria-hidden="true"> + </span><span class="sr-only"> with </span>' + esc(a.businessName) + '</h3>' +
          '<p class="match__offers">' + esc(a.offerTitle) + ' <span class="muted">in</span> ' + esc(v.offerTitle.charAt(0).toLowerCase() + v.offerTitle.slice(1)) + '</p>' +
        '</div>' +
        verdictBadge(m) +
      '</header>' +
      timeline(v, a, m) +
      '<div class="match__summary">' + rulePills(m) +
        '<div class="match__money"><span class="tag">Estimate</span>' + estimateTotals(m.estimate) + '</div>' +
      '</div>' +
      problems +
      '<details class="match__why"><summary>See the reasoning and cost breakdown</summary>' +
        '<div class="why-grid"><ul class="why-list">' + why + '</ul>' +
        '<div class="why-money"><p class="why-money__cap">At ' + store.state.settings.fillRatePct + '% fill: ' + m.expectedAttendees + ' of ' + m.plannedPlaces + ' places sold. The profit split is set on a proposal.</p>' + breakdownTable(m.estimate) + '</div></div>' +
      '</details>' +
      (existing ? (proposalHealth(existing).ok
        ? '<p class="match__saved">' + icon('check') + 'Saved as “' + esc(existing.title) + '” (' + esc(statusLabel(existing.status)) + ')</p>'
        : '<p class="match__saved is-stale">' + icon('alert') + 'Saved proposal “' + esc(existing.title) + '” needs review: its terms no longer fit the current inputs.</p>') : '') +
      '<div class="match__actions">' + matchActions(m, v, a, base, 'btn--primary') + '</div>' +
    '</article>';
  }

  function viewMatches(ms) {
    var vs = venues(), as = activities();
    var counts = { workable: 0, near: 0, unworkable: 0 };
    ms.forEach(function (m) { counts[m.verdict]++; });

    var headline, sub;
    if (!vs.length || !as.length) {
      headline = 'Turn quiet hours into pop-ups';
      sub = PITCH + ' Add at least one venue and one activity to begin, or load the demo town.';
    } else if (counts.workable) {
      headline = plural(counts.workable, 'pop-up', 'pop-ups') + ' could run in Larkfield';
      sub = 'Found among ' + plural(vs.length, 'venue') + ' with spare space and ' + plural(as.length, 'local activity', 'local activities') + '. ' +
        (counts.near ? plural(counts.near, 'more pair is', 'more pairs are') + ' one change away.' : 'Every result explains itself.');
    } else {
      headline = 'No pop-up fits yet';
      sub = counts.near ? plural(counts.near, 'pair is', 'pairs are') + ' one change away. The closest is shown with what would fix it.' : 'Try widening a time window, a travel limit or a capacity.';
    }

    var featured = ms.filter(function (m) { return m.verdict !== 'unworkable'; })[0];
    var hero = '<section class="hero"><div class="wrap hero__grid">' +
      '<div class="hero__copy"><h1 class="hero__title">' + esc(headline) + '</h1><p class="hero__sub">' + esc(sub) + '</p>' +
        (vs.length && as.length
          ? '<dl class="hero__stats">' +
              '<div><dt>Workable</dt><dd>' + counts.workable + '</dd></div>' +
              '<div><dt>Near misses</dt><dd>' + counts.near + '</dd></div>' +
              '<div><dt>Pairs checked</dt><dd>' + ms.length + '</dd></div>' +
            '</dl>'
          : '<div class="hero__ctas"><button type="button" class="btn btn--accent" id="hero-restore" data-action="restore-demo">Load the demo town</button>' +
            '<button type="button" class="btn btn--ghost-dark" id="hero-add" data-action="new-opportunity" data-kind="' + (vs.length ? 'activity' : 'venue') + '">' + icon('plus') + (vs.length ? 'Add an activity' : 'Add a venue') + '</button></div>') +
      '</div>' +
      (featured ? heroTicket(featured)
        : '<div class="ticket ticket--empty" aria-hidden="true"><div class="ticket__halves"><div class="ticket__half ticket__half--v"><span class="mono mono--venue">?</span><p class="ticket__role">Spare space</p><p class="ticket__name">Your venue</p></div><span class="ticket__join">+</span><div class="ticket__half ticket__half--a"><span class="mono mono--activity">?</span><p class="ticket__role">Activity</p><p class="ticket__name">A local maker</p></div></div></div>') +
    '</div></section>';

    var steps = startSteps(vs, as, ms);

    if (!vs.length || !as.length) return hero + steps;

    var filters = [
      { id: 'workable', label: 'Workable', n: counts.workable },
      { id: 'near', label: 'Near misses', n: counts.near },
      { id: 'unworkable', label: 'Not workable', n: counts.unworkable },
      { id: 'all', label: 'All', n: ms.length }
    ];
    var radios = filters.map(function (f) {
      return '<label class="seg__opt"><input type="radio" name="match-filter" value="' + f.id + '" id="mf-' + f.id + '"' +
        (ui.matchFilter === f.id ? ' checked' : '') + '><span class="seg__face">' + esc(f.label) + ' <span class="seg__n">' + f.n + '</span></span></label>';
    }).join('');

    var shown = ui.matchFilter === 'all' ? ms : ms.filter(function (m) { return m.verdict === ui.matchFilter; });
    var list;
    if (!shown.length) {
      var msg = {
        workable: counts.near
          ? 'No pair passes every rule yet. ' + plural(counts.near, 'pair is', 'pairs are') + ' one change away.'
          : 'No pair passes every rule yet. Try widening a time window, a travel limit or a capacity.',
        near: 'No pair fails exactly one rule.',
        unworkable: 'No pair fails two or more rules.'
      }[ui.matchFilter] || 'No pairs.';
      list = '<div class="empty empty--inline"><p>' + esc(msg) + '</p>' +
        (ui.matchFilter === 'workable' && counts.near ? '<button type="button" class="btn" id="goto-near" data-action="match-filter" data-filter="near">Show near misses</button>' : '') +
        '</div>';
    } else {
      list = '<div class="matches">' + shown.map(matchCard).join('') + '</div>';
    }

    return hero + steps +
      '<section class="section" id="match-list" aria-labelledby="ml-h" tabindex="-1"><div class="wrap">' +
        '<div class="section__head"><div><h2 id="ml-h">All matches</h2><p class="section__sub">' + plural(vs.length, 'venue') + ' × ' + plural(as.length, 'activity', 'activities') + ', best first. Recalculated whenever anything changes.</p></div>' +
        '<fieldset class="seg"><legend class="sr-only">Show</legend>' + radios + '</fieldset></div>' +
        list +
      '</div></section>';
  }

  // ---------- opportunities view ----------

  function fact(ic, label, value) {
    return '<li class="fact">' + icon(ic) + '<span class="sr-only">' + esc(label) + ': </span><span>' + esc(value) + '</span></li>';
  }

  function oppCard(o, st) {
    st = st || { workable: 0, near: 0 };
    var isV = o.kind === 'venue';
    var facts = [
      fact('calendar', 'Days', daysText(o.days)),
      fact('clock', 'Time', o.start + '–' + o.end),
      fact('pin', 'Area', districtName(o.district) + (o.locationNote ? ', ' + o.locationNote : ''))
    ];
    var tags = isV ? o.facilities : o.needs;
    var money_;
    if (isV) {
      facts.push(fact('people', 'Capacity', plural(o.capacity, 'guest')));
      money_ = '<p class="opp__money"><span><strong>' + money(o.hourlyRate) + '</strong> per hour</span>' + (o.flatFee ? '<span><strong>' + money(o.flatFee) + '</strong> per booking</span>' : '') + '</p>';
    } else {
      facts.push(fact('people', 'Group size', o.minGroup + '–' + o.maxGroup + ' people'));
      facts.push(fact('route', 'Travel', 'Up to ' + o.maxTravelKm + ' km'));
      facts.push(fact('tools', 'Session', R.formatDuration(o.sessionMin) + ' + ' + (o.setupMin + o.packdownMin) + ' min prep'));
      money_ = '<p class="opp__money"><span><strong>' + money(o.ticketPrice) + '</strong> ticket</span><span><strong>' + money(o.hostFee) + '</strong> host fee</span><span><strong>' + money(o.materialsPerPerson) + '</strong> materials each</span></p>';
    }
    var stat = st.workable
      ? '<span class="opp__stat is-good">' + icon('check') + plural(st.workable, 'workable match', 'workable matches') + '</span>'
      : '<span class="opp__stat">' + (st.near ? plural(st.near, 'near miss', 'near misses') : 'No match yet') + '</span>';
    return '<article class="opp opp--' + o.kind + '" aria-labelledby="h-' + esc(o.id) + '">' +
      '<header class="opp__head">' + monogram(o) +
        '<div class="opp__names"><h3 class="opp__name" id="h-' + esc(o.id) + '">' + esc(o.businessName) + '</h3><p class="opp__offer">' + esc(o.offerTitle) + '</p></div>' +
      '</header>' +
      (o.description ? '<p class="opp__desc">' + esc(o.description) + '</p>' : '') +
      '<ul class="facts">' + facts.join('') + '</ul>' +
      '<p class="opp__tags"><span class="sr-only">' + (isV ? 'Facilities: ' : 'Needs: ') + '</span>' +
        (tags.length ? tags.map(function (t) { return '<span class="chip">' + esc(R.facilityLabel(t)) + '</span>'; }).join('') : '<span class="chip chip--none">' + (isV ? 'No facilities listed' : 'No special needs') + '</span>') + '</p>' +
      money_ +
      '<footer class="opp__foot">' + stat +
        '<div class="opp__actions">' +
          '<button type="button" class="btn btn--small btn--quiet" id="edit-' + esc(o.id) + '" data-action="edit-opportunity" data-id="' + esc(o.id) + '">' + icon('edit') + 'Edit<span class="sr-only"> ' + esc(o.businessName) + '</span></button>' +
          '<button type="button" class="btn btn--small btn--quiet btn--danger" id="del-' + esc(o.id) + '" data-action="delete-opportunity" data-id="' + esc(o.id) + '">' + icon('trash') + 'Delete<span class="sr-only"> ' + esc(o.businessName) + '</span></button>' +
        '</div>' +
      '</footer>' +
    '</article>';
  }

  function viewOpportunities(ms) {
    var stats = {};
    ms.forEach(function (m) {
      [m.venueId, m.activityId].forEach(function (id) {
        stats[id] = stats[id] || { workable: 0, near: 0 };
        if (m.verdict === 'workable') stats[id].workable++;
        if (m.verdict === 'near') stats[id].near++;
      });
    });
    function column(kind, title, intro, items) {
      var add = '<button type="button" class="btn ' + (kind === 'venue' ? 'btn--venue' : 'btn--activity') + '" id="add-' + kind + '" data-action="new-opportunity" data-kind="' + kind + '">' + icon('plus') + 'Add ' + (kind === 'venue' ? 'a venue' : 'an activity') + '</button>';
      var body = items.length
        ? '<div class="opp-list">' + items.map(function (o) { return oppCard(o, stats[o.id]); }).join('') + '</div>'
        : '<div class="empty empty--inline"><p>' + (kind === 'venue'
            ? 'No venues yet. Add a café, hall or studio with a quiet window it could lend out.'
            : 'No activities yet. Add a maker or host who needs a room: a workshop, class or tasting.') + '</p></div>';
      return '<section class="col col--' + kind + '" aria-labelledby="col-' + kind + '">' +
        '<div class="col__head"><div><h2 id="col-' + kind + '">' + title + ' <span class="col__n">' + items.length + '</span></h2><p class="col__intro">' + intro + '</p></div>' + add + '</div>' +
        body + '</section>';
    }
    return '<section class="page-head"><div class="wrap"><h1>Venues &amp; activities</h1>' +
      '<p class="page-head__sub">The inputs to matching. Venues lend a regular weekly window; activities need somewhere to run. Every entry is fictional, and every edit updates the matches.</p></div></section>' +
      '<div class="wrap"><div class="cols">' +
        column('venue', 'Spare space', 'Rooms, studios and halls with a quiet window.', venues()) +
        column('activity', 'Activities', 'Makers and hosts with a session to run.', activities()) +
      '</div></div>';
  }

  // ---------- proposals view ----------

  function proposalHealth(p) {
    var v = store.getOpportunity(p.venueId);
    var a = store.getOpportunity(p.activityId);
    if (!v || !a) {
      var gone = [];
      if (!v) gone.push(p.snapshot.venueName);
      if (!a) gone.push(p.snapshot.activityName);
      return { ok: false, removed: true, v: v, a: a, message: gone.join(' and ') + (gone.length > 1 ? ' were' : ' was') + ' deleted. The terms are kept from when this was last saved; the estimate cannot be recalculated.' };
    }
    // one shared check (rules.js) decides feasibility for cards, forms and tests
    var f = R.proposalFeasibility(p, v, a, store.state.settings);
    if (f.ok) return { ok: true, v: v, a: a, f: f };
    var problems = f.pairFails.map(function (c) { return c.label + ' fails: ' + c.detail; })
      .concat(f.termIssues.map(function (t) { return t.text; }));
    return { ok: false, removed: false, v: v, a: a, f: f, pairBlocked: f.pairFails.length > 0,
      message: 'The venue, activity or assumptions changed after this was saved, so these terms are not currently feasible. ' + problems.join(' ') };
  }

  function proposalCard(p) {
    var h = proposalHealth(p);
    var opts = R.STATUSES.map(function (s) { return '<option value="' + s.id + '"' + (s.id === p.status ? ' selected' : '') + '>' + esc(s.label) + '</option>'; }).join('');
    var a = h.a;
    var endText = a ? R.fromMinutes(R.toMinutes(p.start) + R.requiredMinutes(a)) : '';
    var est = h.ok ? R.estimateProposal(p, h.v, h.a, store.state.settings) : null;
    var vMono = h.v ? monogram(h.v) : '<span class="mono mono--venue mono--gone" aria-hidden="true">' + esc(initials(p.snapshot.venueName)) + '</span>';
    var aMono = h.a ? monogram(h.a) : '<span class="mono mono--activity mono--gone" aria-hidden="true">' + esc(initials(p.snapshot.activityName)) + '</span>';
    return '<article class="prop prop--' + esc(p.status) + (h.ok ? '' : ' prop--stale') + '" aria-labelledby="ph-' + esc(p.id) + '">' +
      '<header class="prop__head"><div class="match__monos">' + vMono + aMono + '</div>' +
        '<div class="prop__names"><h2 class="prop__title" id="ph-' + esc(p.id) + '">' + esc(p.title) + '</h2>' +
        '<p class="prop__pair">' + esc(p.snapshot.venueName) + ' + ' + esc(p.snapshot.activityName) + '</p></div>' +
        '<div class="prop__badges"><span class="status-badge status-badge--' + esc(p.status) + '">' + esc(statusLabel(p.status)) + '</span>' +
          (h.ok ? '' : '<span class="status-badge status-badge--alert">' + icon('alert') + (h.removed ? 'Source removed' : 'Needs review') + '</span>') +
          (h.f && h.f.termIssues.some(function (t) { return t.field === 'attendees' && p.attendees < h.a.minGroup; }) ? '<span class="status-badge status-badge--alert">Too few people</span>' : '') + '</div></header>' +
      '<ul class="facts facts--row">' +
        fact('calendar', 'Day', R.dayLabel(p.day, true)) +
        fact('clock', 'Room booked', p.start + (endText ? '–' + endText : '')) +
        fact('people', 'Expected', plural(p.attendees, 'person', 'people')) +
        fact('coin', 'Ticket', money(p.ticketPrice) + ' ticket, venue share ' + p.venueSharePct + '%') +
      '</ul>' +
      (h.ok ? '' : '<p class="prop__warn' + (h.removed ? ' is-removed' : '') + '">' + icon('alert') + '<span><strong>' + (h.removed ? 'Source removed. ' : 'Needs review. ') + '</strong>' + esc(h.message) + '</span></p>') +
      (p.notes ? '<p class="prop__notes"><strong>Notes:</strong> ' + esc(p.notes) + '</p>' : '') +
      (est ? '<div class="prop__est"><span class="tag">Estimate</span>' + estimateTotals(est) + '</div>'
        : '<p class="prop__noest">No estimate shown until the terms fit the current inputs again.</p>') +
      '<footer class="prop__foot">' +
        '<div class="prop__status"><label for="st-' + esc(p.id) + '">Status</label>' +
        '<select id="st-' + esc(p.id) + '" class="input input--status" data-action="set-status" data-id="' + esc(p.id) + '">' + opts + '</select></div>' +
        '<div class="prop__actions">' +
          '<button type="button" class="btn btn--small" id="pe-' + esc(p.id) + '" data-action="edit-proposal" data-id="' + esc(p.id) + '">' + icon('edit') + 'Edit terms<span class="sr-only"> for ' + esc(p.title) + '</span></button>' +
          '<button type="button" class="btn btn--small btn--quiet btn--danger" id="pd-' + esc(p.id) + '" data-action="delete-proposal" data-id="' + esc(p.id) + '">' + icon('trash') + 'Delete<span class="sr-only"> ' + esc(p.title) + '</span></button>' +
        '</div>' +
        '<p class="prop__updated">Last saved ' + esc(new Date(p.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })) + '</p>' +
      '</footer>' +
    '</article>';
  }

  function viewProposals() {
    var ps = store.state.proposals.slice().sort(function (a, b) { return b.updatedAt < a.updatedAt ? -1 : 1; });
    var head = '<section class="page-head"><div class="wrap"><h1>Proposals</h1>' +
      '<p class="page-head__sub">Joint offers drafted from workable matches. Status is your own tracking label: nothing is sent to the businesses, and no booking or payment is made.</p></div></section>';
    if (!ps.length) {
      return head + '<div class="wrap"><div class="empty">' + icon('store', 'empty__ico') + '<h2>No proposals yet</h2><p>Open Matches, pick a workable pair and choose “Draft a proposal”. You can adjust the time, numbers and split before saving.</p>' +
        '<div class="empty__actions"><button type="button" class="btn btn--primary" id="empty-goto-matches" data-action="goto" data-view="matches">Go to matches</button></div></div></div>';
    }
    var counts = {};
    ps.forEach(function (p) { counts[p.status] = (counts[p.status] || 0) + 1; });

    var pipe = '<fieldset class="pipeline"><legend class="sr-only">Filter by status</legend>' +
      '<label class="pipe pipe--all"><input type="radio" name="prop-filter" value="all"' + (ui.proposalFilter === 'all' ? ' checked' : '') + ' id="pf-all"><span class="pipe__face"><span class="pipe__n">' + ps.length + '</span><span class="pipe__label">All</span></span></label>' +
      R.STATUSES.map(function (s) {
        return '<label class="pipe pipe--' + s.id + '"><input type="radio" name="prop-filter" value="' + s.id + '"' + (ui.proposalFilter === s.id ? ' checked' : '') + ' id="pf-' + s.id + '">' +
          '<span class="pipe__face"><span class="pipe__n">' + (counts[s.id] || 0) + '</span><span class="pipe__label">' + esc(s.label) + '</span></span></label>';
      }).join('') + '</fieldset>';

    var shown = ui.proposalFilter === 'all' ? ps : ps.filter(function (p) { return p.status === ui.proposalFilter; });
    return head + '<div class="wrap">' + pipe +
      (shown.length ? '<div class="props">' + shown.map(proposalCard).join('') + '</div>'
        : '<div class="empty empty--inline"><p>No proposals with the status “' + esc(statusLabel(ui.proposalFilter)) + '”.</p><button type="button" class="btn" id="prop-filter-clear" data-action="proposal-filter-all">Show all proposals</button></div>') +
      '</div>';
  }

  // ---------- rules view ----------

  function viewRules() {
    var s = store.state.settings;
    var districts = R.DISTRICTS.map(function (d) { return '<li><strong>' + esc(d.name) + '</strong> <span class="muted">' + d.x + ' km E, ' + d.y + ' km N</span></li>'; }).join('');
    var rules = [
      ['calendar', 'Shared day', 'The venue and activity must both list at least one of the same weekdays. Availability is a weekly window that repeats; specific dates are not modelled.'],
      ['clock', 'Time overlap', 'On shared days the two windows must overlap by at least setup + session + pack-down. Windows that only touch (one ends at 14:00, the other starts at 14:00) do not overlap. Overnight windows are not supported.'],
      ['people', 'Capacity', 'The venue must hold at least the activity’s minimum group. Planned places are the smaller of venue capacity and the activity’s maximum. Capacity counts guests only; hosts are assumed to fit on top.'],
      ['tools', 'Facilities', 'Every facility the activity needs must be listed by the venue. There are no partial matches.'],
      ['route', 'Travel distance', 'Larkfield is fictional, so each area has a fixed position. Distance is the straight line between area centres × a road factor of ' + s.roadFactor + ', and must be within the activity’s travel limit. Exact addresses are not used.']
    ];
    return '<section class="page-head"><div class="wrap"><h1>How matching works</h1>' +
      '<p class="page-head__sub">No hidden score. Each pair is checked against five rules and shows its real numbers. Workable means no rule fails; a near miss fails exactly one.</p></div></section>' +
      '<div class="wrap"><div class="rules-grid">' +
        rules.map(function (r, i) {
          return '<section class="rule-card" aria-labelledby="rule-' + i + '">' + icon(r[0], 'rule-card__ico') + '<h2 id="rule-' + i + '">' + esc(r[1]) + '</h2><p>' + esc(r[2]) + '</p></section>';
        }).join('') +
        '<section class="rule-card rule-card--money" aria-labelledby="rule-money">' + icon('coin', 'rule-card__ico') + '<h2 id="rule-money">The estimate</h2>' +
          '<p>Shown on every match and proposal. It never rules a pair out; it raises a money warning instead.</p></section>' +
      '</div>' +
      '<div class="prose">' +
        '<h2>How the estimate is worked out</h2>' +
        '<ul class="formula">' +
          '<li><strong>Expected people</strong> = planned places × fill rate (' + esc(s.fillRatePct) + '%), rounded. Proposals use the number you enter instead.</li>' +
          '<li><strong>Venue hire</strong> = hourly rate × booking length, rounded up to ' + esc(s.hireRoundingMin) + '-minute blocks, plus any flat fee.</li>' +
          '<li><strong>Travel</strong> = round-trip km × ' + money(s.travelCostPerKm) + ' per km.</li>' +
          '<li><strong>Materials</strong> = cost per person × expected people. The <strong>host fee</strong> is fixed.</li>' +
          '<li><strong>Left to share</strong> = ticket income − all costs, split by the venue share you set on a proposal.</li>' +
          '<li><strong>Break-even</strong> = fixed costs ÷ (ticket price − materials per person), rounded up.</li>' +
        '</ul>' +
        '<div class="callout">' + icon('alert') + '<p><strong>Limits of the estimate.</strong> It excludes tax, card or booking fees, insurance, licences, staff time, marketing, cleaning beyond any flat fee, and no-shows beyond the fill rate. Every figure uses one currency (' + esc(s.currency) + '); changing it relabels amounts without converting them. Treat the numbers as a conversation starter, not a quote or a promise that a pop-up is feasible.</p></div>' +
        '<p><button type="button" class="btn" id="rules-settings" data-action="open-settings">Change estimate assumptions</button></p>' +
        '<h2>Areas of Larkfield</h2><p class="muted">Positions from the old market cross. Distances are measured centre to centre.</p><ul class="districts">' + districts + '</ul>' +
        '<h2>Your data</h2>' +
        '<p>Everything is stored in this browser’s local storage under the key <code>' + esc(store.KEY) + '</code>. It is not uploaded anywhere and does not follow you to another browser, profile or computer. Clearing site data removes it. Use “Demo data” in the header to restore the examples or start empty.</p>' +
      '</div></div>';
  }

  // ---------- the story (first view) ----------

  /** The one-sentence pitch, shared by the story, the Matches intro and the README. */
  var PITCH = 'Pop-Up Engine pairs a venue’s quiet hours with a local maker who needs a room, checks five plain rules, and estimates what each side would earn.';

  /**
   * Text and numbers for the scroll story. The example is always the demo
   * café × bakery and its demo proposal, re-evaluated with the current
   * assumptions, so the words follow the rules. The rendered scene (names on
   * the shop signs) is fixed artwork of that demo pair. Only the closing call
   * to action depends on the user's own data.
   */
  function storyModel(ms) {
    var seed = window.PopUp.seed;
    var ops = seed.opportunities();
    var v = ops.filter(function (o) { return o.id === 'seed-venue-kettle'; })[0];
    var a = ops.filter(function (o) { return o.id === 'seed-act-hearth'; })[0];
    var p = seed.proposals().filter(function (x) { return x.venueId === v.id && x.activityId === a.id; })[0];
    var s = store.state.settings;
    var m = R.evaluatePair(v, a, s);
    var est = R.estimateProposal(p, v, a, s);
    var check = {};
    m.checks.forEach(function (c) { check[c.id] = c; });
    var day = R.dayLabel(p.day, true);
    var bookStart = R.toMinutes(p.start);
    var sessionFrom = R.fromMinutes(bookStart + a.setupMin), sessionTo = R.fromMinutes(bookStart + a.setupMin + a.sessionMin);
    var line = {};
    est.lines.forEach(function (l) { line[l.id] = l.amount; });
    var cafeGets = (line.hire || 0) + (est.venueTake || 0);
    var bakerGets = (line.host || 0) + (est.activityTake || 0);
    var ids = ['days', 'time', 'capacity', 'facilities', 'distance'];
    var passing = ids.filter(function (id) { return check[id].status !== 'fail'; }).length;
    var fitsAll = m.verdict === 'workable';
    var longDays = v.days.map(function (d) { return R.dayLabel(d, true); });
    var vDays = longDays.length > 1 ? longDays.slice(0, -1).join(', ') + ' and ' + longDays[longDays.length - 1] : longDays[0];

    function fact(label, value) { return '<div><dt>' + esc(label) + '</dt><dd>' + value + '</dd></div>'; }
    function checkRow(c) {
      return '<li class="story-check story-check--' + c.status + '">' + icon(c.status === 'fail' ? 'cross' : c.status === 'warn' ? 'alert' : 'check') +
        '<span><strong>' + esc(c.label) + '</strong><span class="sr-only">: ' + (c.status === 'pass' ? 'passes' : c.status === 'fail' ? 'fails' : 'needs a look') + '</span></span></li>';
    }

    // Closing call to action, from the user's real data.
    var workable = ms.filter(function (x) { return x.verdict === 'workable'; }).length;
    var near = ms.filter(function (x) { return x.verdict === 'near'; }).length;
    var cta;
    if (!store.state.opportunities.length) {
      cta = '<p class="story-card__lead">Your town is empty.</p>' +
        '<div class="story-card__actions"><button type="button" class="btn btn--accent" id="story-cta-restore" data-action="restore-demo">Load the demo town</button>' +
        '<button type="button" class="btn btn--ghost-dark" id="story-cta-add" data-action="new-opportunity" data-kind="venue">' + icon('plus') + 'Add a venue</button></div>';
    } else {
      var liveV = store.getOpportunity(v.id), liveA = store.getOpportunity(a.id);
      var livePair = liveV && liveA ? R.evaluatePair(liveV, liveA, s) : null;
      var saved = livePair ? store.findProposalForPair(v.id, a.id) : null;
      var pairBtn = '';
      if (saved) pairBtn = '<button type="button" class="btn btn--ghost-dark" id="story-cta-pair" data-action="edit-proposal" data-id="' + esc(saved.id) + '">Open the saved proposal</button>';
      else if (livePair && livePair.verdict === 'workable') pairBtn = '<button type="button" class="btn btn--ghost-dark" id="story-cta-pair" data-action="new-proposal" data-venue="' + esc(v.id) + '" data-activity="' + esc(a.id) + '">Draft this pop-up</button>';
      cta = '<p class="story-card__lead">' + (workable
          ? plural(workable, 'pair', 'pairs') + ' in your data ' + (workable === 1 ? 'passes' : 'pass') + ' every rule.'
          : (near ? plural(near, 'pair is', 'pairs are') + ' one change away.' : 'Add a venue or activity to start matching.')) + '</p>' +
        '<div class="story-card__actions"><button type="button" class="btn btn--accent" id="story-cta-matches" data-action="goto" data-view="matches">' +
          (workable ? 'See ' + plural(workable, 'workable match', 'workable matches') : 'Review the matches') + '</button>' + pairBtn +
          '<button type="button" class="btn btn--quiet-dark" id="story-cta-add" data-action="new-opportunity" data-kind="venue">' + icon('plus') + 'Add your own venue</button></div>';
    }

    var steps = [
      { short: 'Empty hours', title: 'Empty hours. Full rooms.',
        body: '<p class="story-card__lead">Turn a venue’s quiet hours into a local maker’s pop-up.</p>' +
          '<div class="story-card__actions"><button type="button" class="btn btn--accent" id="story-skip" data-action="goto" data-view="matches">Skip to matches</button>' +
          '<button type="button" class="btn btn--ghost-dark" data-step="1" id="story-start">Show me how</button></div>' },
      { short: 'The maker', title: 'Across town, a class with no room',
        body: '<dl class="story-facts">' + fact('Group size', a.minGroup + '–' + a.maxGroup) + fact('Ticket', money(a.ticketPrice)) + fact('Will travel', a.maxTravelKm + ' km') + '</dl>' },
      { short: 'The match', title: fitsAll ? 'Five rules. All pass.' : passing + ' of 5 rules pass',
        body: '<ul class="story-checks">' + ids.map(function (id) { return checkRow(check[id]); }).join('') + '</ul>' +
          '<details class="story-why" id="story-why"><summary>Why</summary><dl>' +
            ids.map(function (id) { return '<dt>' + esc(check[id].label) + '</dt><dd>' + esc(check[id].detail) + '</dd>'; }).join('') +
          '</dl><p class="story-why__more"><button type="button" class="btn btn--quiet-dark btn--small" id="story-see-pair" data-action="goto" data-view="matches">Compare every pair in Matches</button></p></details>' },
      { short: 'The pop-up', title: day + ' ' + p.start + ': the room fills',
        body: '<dl class="story-facts">' + fact('People', String(p.attendees)) + fact('Ticket', money(p.ticketPrice)) + fact('Est. takings', money(est.revenue)) + '</dl>' },
      { short: 'The split', title: 'Both sides earn',
        body: '<dl class="story-facts story-facts--2">' +
            fact('Café, est.', money(cafeGets)) + fact('Bakery, est.', money(bakerGets)) + '</dl>' +
          '<details class="story-why story-why--split"><summary>How it splits</summary><p class="story-card__meta">Costs come off first; the rest is split ' + est.venueSharePct + ' / ' + (100 - est.venueSharePct) + '. Café: ' + money(line.hire || 0) + ' hire + ' + money(est.venueTake || 0) + ' share. Bakery: ' + money(line.host || 0) + ' fee + ' + money(est.activityTake || 0) + ' share, after ' + money((line.materials || 0) + (line.travel || 0)) + ' materials and travel. Leaves out tax, card fees, insurance and staff time.</p></details>' +
          '<p class="story-card__note">' + icon('alert') + 'Estimates, not quotes or promises.</p>' },
      { short: 'Your turn', title: 'Now find the next one', body: cta }
    ];

    return {
      steps: steps,
      // Callouts pinned to points in the rendered scene (anchor names come from tools/blender/scene.py).
      callouts: [
        { anchors: ['cafeTables', 'cafeDoor'], show: [-1, 0.35], title: 'Seats ' + v.capacity, text: 'Empty ' + daysText(v.days) + ', ' + v.start + '–' + v.end },
        { anchors: ['baker', 'oven'], show: [0.8, 1.35], title: a.minGroup + '–' + a.maxGroup + ' people', text: 'Needs ' + (a.needs || []).map(function (n) { return R.facilityLabel(n).toLowerCase(); }).join(', ') , tone: 'act' },
        { anchors: ['route'], show: [1.75, 2.35], title: 'About ' + m.travelKm + ' km', text: 'By road, estimated', tone: 'fit' },
        { anchors: ['guests', 'cafeTables'], show: [2.8, 3.35], title: p.attendees + ' people', text: day + ' ' + p.start, tone: 'fit' },
        { anchors: ['counter', 'till', 'cafeTables'], show: [3.8, 4.35], title: 'Café est. ' + money(cafeGets), text: 'Hire + ' + est.venueSharePct + '% share' },
        { anchors: ['bakerInside'], show: [3.8, 4.35], title: 'Bakery est. ' + money(bakerGets), text: 'Fee + ' + (100 - est.venueSharePct) + '% share', tone: 'act' }
      ]
    };
  }

  // ---------- dialogs ----------

  function openDialog(html, returnId, fallbackId) {
    ui.dialogReturnId = returnId || (document.activeElement && document.activeElement.id) || null;
    ui.dialogReturnFallback = fallbackId || null;
    $dialog.innerHTML = html;
    dialogCleaned = false;
    if (!$dialog.open) $dialog.showModal();
    var first = $dialog.querySelector('[autofocus]') || $dialog.querySelector('input, select, textarea');
    if (first) first.focus();
  }

  // Cleanup runs synchronously when we close the dialog ourselves. The native
  // "close" event is only a fallback for Esc, because browsers may delay it
  // (for example in background tabs).
  var dialogCleaned = true;
  function cleanupDialog() {
    if (dialogCleaned) return;
    dialogCleaned = true;
    $dialog.innerHTML = '';
    restoreFocus(ui.dialogReturnId, ui.dialogReturnFallback);
  }
  function closeDialog() {
    if ($dialog.open) $dialog.close();
    cleanupDialog();
  }
  // A delayed close event from an earlier dialog must not empty one opened since.
  $dialog.addEventListener('close', function () { if (!$dialog.open) cleanupDialog(); });

  function restoreFocus(id, fallbackId) {
    var el = (id && document.getElementById(id)) || (fallbackId && document.getElementById(fallbackId));
    if (el) el.focus(); else $panel.focus();
  }

  /** In-page confirmation. Runs opts.onConfirm only when the confirm button is used. */
  var confirmState = null;
  function confirmAction(opts) {
    var returnId = document.activeElement && document.activeElement.id;
    $confirm.innerHTML = '<div class="dialog__inner">' +
      '<h2 id="confirm-title" class="dialog__title">' + esc(opts.title) + '</h2>' +
      '<div id="confirm-body" class="dialog__text">' + opts.bodyHtml + '</div>' +
      '<div class="dialog__actions">' +
        '<button type="button" class="btn" data-confirm="cancel" autofocus>Cancel</button>' +
        '<button type="button" class="btn ' + (opts.danger ? 'btn--danger-solid' : 'btn--primary') + '" data-confirm="ok">' + esc(opts.confirmLabel) + '</button>' +
      '</div></div>';
    confirmState = { opts: opts, returnId: returnId };
    $confirm.showModal();
    $confirm.querySelector('[autofocus]').focus();
  }
  function finishConfirm(ok) {
    var cs = confirmState;
    if (!cs) return;
    confirmState = null;
    if ($confirm.open) $confirm.close();
    $confirm.innerHTML = '';
    if (ok) cs.opts.onConfirm();
    restoreFocus(cs.returnId, cs.opts.fallbackFocusId);
  }
  $confirm.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-confirm]');
    if (b) finishConfirm(b.getAttribute('data-confirm') === 'ok');
  });
  $confirm.addEventListener('close', function () { finishConfirm(false); });

  // ---------- form helpers ----------

  function hintId(name) { return 'f-' + name + '-hint'; }
  function errId(name) { return 'f-' + name + '-error'; }

  function field(name, label, inputHtml, hint, extraClass) {
    return '<div class="field' + (extraClass ? ' ' + extraClass : '') + '" data-field="' + name + '">' +
      '<label class="field__label" for="f-' + name + '">' + esc(label) + '</label>' +
      (hint ? '<p class="field__hint" id="' + hintId(name) + '">' + esc(hint) + '</p>' : '') +
      inputHtml +
      '<p class="field__error" id="' + errId(name) + '" hidden></p>' +
    '</div>';
  }
  function describedBy(name, hasHint) { return 'aria-describedby="' + (hasHint ? hintId(name) + ' ' : '') + errId(name) + '"'; }

  function textInput(name, value, opts) {
    opts = opts || {};
    return '<input class="input" type="text" id="f-' + name + '" name="' + name + '" value="' + esc(value) + '"' +
      (opts.maxlength ? ' maxlength="' + opts.maxlength + '"' : '') + (opts.required ? ' aria-required="true"' : '') +
      ' autocomplete="off" ' + describedBy(name, opts.hint) + '>';
  }
  function numberInput(name, value, opts) {
    opts = opts || {};
    return '<div class="input-wrap">' +
      '<input class="input input--num" type="number" inputmode="' + (opts.decimal ? 'decimal' : 'numeric') + '" id="f-' + name + '" name="' + name + '" value="' + esc(value) + '"' +
      ' min="' + opts.min + '" max="' + opts.max + '" step="' + (opts.step || 1) + '" ' + describedBy(name, opts.hint) + '>' +
      (opts.unit ? '<span class="input-unit" aria-hidden="true">' + esc(opts.unit) + '</span>' : '') + '</div>';
  }
  function moneyInput(name, minor, hint) {
    return '<div class="input-wrap input-wrap--money"><span class="input-prefix" aria-hidden="true">' + esc(currencySymbol()) + '</span>' +
      '<input class="input input--num" type="text" inputmode="decimal" id="f-' + name + '" name="' + name + '" value="' + esc(majorString(minor)) + '" autocomplete="off" ' + describedBy(name, hint) + '></div>';
  }
  function timeInput(name, value, hint) {
    return '<input class="input input--time" type="time" id="f-' + name + '" name="' + name + '" value="' + esc(value) + '" step="300" ' + describedBy(name, hint) + '>';
  }
  function selectInput(name, options, value, hint) {
    return '<select class="input" id="f-' + name + '" name="' + name + '" ' + describedBy(name, hint) + '>' +
      options.map(function (o) { return '<option value="' + esc(o.value) + '"' + (o.value === value ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') +
      '</select>';
  }
  function checkGroup(name, legend, items, selected, hint, compact) {
    return '<fieldset class="field field--group" data-field="' + name + '" id="f-' + name + '-group" ' + describedBy(name, hint) + '>' +
      '<legend class="field__label">' + esc(legend) + '</legend>' +
      (hint ? '<p class="field__hint" id="' + hintId(name) + '">' + esc(hint) + '</p>' : '') +
      '<div class="' + (compact ? 'day-picker' : 'checks-grid') + '">' + items.map(function (it, i) {
        var id = 'f-' + name + (i === 0 ? '' : '-' + i);
        return '<label class="tick" for="' + id + '"><input type="checkbox" id="' + id + '" name="' + name + '" value="' + esc(it.id) + '"' +
          (selected.indexOf(it.id) !== -1 ? ' checked' : '') + (it.aria ? ' aria-label="' + esc(it.aria) + '"' : '') + '><span>' + esc(it.label) + '</span></label>';
      }).join('') + '</div>' +
      '<p class="field__error" id="' + errId(name) + '" hidden></p>' +
    '</fieldset>';
  }

  function readMoney(form, name, parseErrors) {
    var raw = (form.elements[name].value || '').trim().replace(/,/g, '');
    if (raw === '') { parseErrors[name] = 'Enter an amount, or 0.'; return NaN; }
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) { parseErrors[name] = 'Enter an amount like 12.50 (numbers only, up to 2 decimal places).'; return NaN; }
    return Math.round(parseFloat(raw) * 100);
  }
  function readNumber(form, name) {
    var raw = (form.elements[name].value || '').trim();
    return raw === '' ? NaN : Number(raw);
  }
  function readChecks(form, name) {
    return Array.prototype.slice.call(form.querySelectorAll('input[name="' + name + '"]:checked')).map(function (c) { return c.value; });
  }

  function showErrors(form, errors, focusSummary) {
    var fields = form.querySelectorAll('[data-field]');
    for (var i = 0; i < fields.length; i++) {
      var name = fields[i].getAttribute('data-field');
      var msg = errors[name];
      var p = document.getElementById(errId(name));
      var control = document.getElementById('f-' + name);
      fields[i].classList.toggle('has-error', !!msg);
      if (p) { p.textContent = msg ? msg : ''; p.hidden = !msg; }
      if (control) {
        if (msg) control.setAttribute('aria-invalid', 'true'); else control.removeAttribute('aria-invalid');
      }
    }
    var summary = form.querySelector('.error-summary');
    var keys = Object.keys(errors);
    if (!keys.length) { summary.hidden = true; summary.innerHTML = ''; return; }
    var order = Array.prototype.map.call(fields, function (f) { return f.getAttribute('data-field'); });
    keys.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    summary.innerHTML = '<h3 class="error-summary__title" tabindex="-1">' + (keys.length === 1 ? 'Fix 1 thing to save' : 'Fix ' + keys.length + ' things to save') + '</h3><ul>' +
      keys.map(function (k) { return '<li><a href="#f-' + k + '" data-focus="f-' + k + '">' + esc(errors[k]) + '</a></li>'; }).join('') + '</ul>';
    summary.hidden = false;
    if (focusSummary) summary.querySelector('.error-summary__title').focus();
  }

  // ---------- opportunity form ----------

  function defaults(kind) {
    var base = { kind: kind, businessName: '', offerTitle: '', description: '', district: 'old-market', locationNote: '', days: ['sat'], start: '10:00', end: '16:00' };
    if (kind === 'venue') {
      base.capacity = 20; base.facilities = ['seating', 'power']; base.hourlyRate = 1500; base.flatFee = 0;
    } else {
      base.sessionMin = 90; base.setupMin = 15; base.packdownMin = 15; base.minGroup = 6; base.maxGroup = 12;
      base.needs = ['seating']; base.maxTravelKm = 5; base.hostFee = 4000; base.materialsPerPerson = 0; base.ticketPrice = 2000;
    }
    return base;
  }

  function dialogHead(title, kind) {
    return '<div class="dialog__head' + (kind ? ' dialog__head--' + kind : '') + '"><h2 class="dialog__title" id="dialog-title">' + title + '</h2>' +
      '<button type="button" class="btn btn--quiet btn--icon" data-action="close-dialog" aria-label="Close without saving">' + icon('cross') + '</button></div>';
  }

  function opportunityForm(o) {
    var isV = o.kind === 'venue';
    var isNew = !o.id;
    var noun = isV ? 'venue' : 'activity';
    var districtOpts = R.DISTRICTS.map(function (d) { return { value: d.id, label: d.name }; });
    var html = '<form class="dialog__inner" id="opp-form" novalidate data-kind="' + o.kind + '" data-id="' + esc(o.id || '') + '">' +
      dialogHead(isNew ? 'Add ' + (isV ? 'a venue' : 'an activity') : 'Edit ' + esc(o.businessName), o.kind) +
      '<p class="dialog__note">Use fictional details only. Fields marked optional can be left blank; everything else feeds the matching rules.</p>' +
      '<div class="error-summary" role="alert" hidden></div>' +

      '<fieldset class="group"><legend>About</legend>' +
        field('businessName', 'Business name', textInput('businessName', o.businessName, { maxlength: 60, required: true })) +
        field('offerTitle', isV ? 'Space on offer' : 'Activity', textInput('offerTitle', o.offerTitle, { maxlength: 80, required: true, hint: true }),
          isV ? 'For example: back room with long tables, quiet weekday afternoons.' : 'For example: sourdough shaping workshop.') +
        field('description', 'Description (optional)', '<textarea class="input" id="f-description" name="description" rows="2" maxlength="280" ' + describedBy('description', true) + '>' + esc(o.description || '') + '</textarea>', 'Up to 280 characters.') +
      '</fieldset>' +

      '<fieldset class="group"><legend>Where</legend><div class="row">' +
        field('district', 'Area of Larkfield', selectInput('district', districtOpts, o.district, true), 'Distances are measured between area centres.') +
        field('locationNote', 'Street or landmark (optional)', textInput('locationNote', o.locationNote || '', { maxlength: 80 })) +
      '</div></fieldset>' +

      '<fieldset class="group"><legend>' + (isV ? 'When the space is free' : 'When you can run it') + '</legend>' +
        checkGroup('days', 'Days, every week', R.DAYS.map(function (d) { return { id: d.id, label: d.short, aria: d.long }; }), o.days, false, true) +
        '<div class="row">' +
          field('start', 'From', timeInput('start', o.start)) +
          field('end', 'Until', timeInput('end', o.end, true), 'Same day; overnight is not supported.') +
        '</div>' +
      '</fieldset>';

    if (isV) {
      html += '<fieldset class="group"><legend>Room and costs</legend><div class="row">' +
          field('capacity', 'Capacity', numberInput('capacity', o.capacity, { min: 1, max: R.LIMITS.capacityMax, unit: 'guests', hint: true }), 'Guests the room holds, not counting hosts.') +
          field('hourlyRate', 'Hire per hour', moneyInput('hourlyRate', o.hourlyRate, true), 'Billed in ' + store.state.settings.hireRoundingMin + '-minute blocks (change in Assumptions).') +
          field('flatFee', 'Flat fee per booking', moneyInput('flatFee', o.flatFee, true), 'Cleaning or key holding. 0 if none.') +
        '</div>' +
        checkGroup('facilities', 'Facilities available', R.FACILITIES, o.facilities) +
      '</fieldset>';
    } else {
      html += '<fieldset class="group"><legend>Session</legend><div class="row">' +
          field('sessionMin', 'Session length', numberInput('sessionMin', o.sessionMin, { min: R.LIMITS.sessionMin, max: R.LIMITS.sessionMax, step: 5, unit: 'min' })) +
          field('setupMin', 'Setup', numberInput('setupMin', o.setupMin, { min: 0, max: R.LIMITS.prepMax, step: 5, unit: 'min' })) +
          field('packdownMin', 'Pack-down', numberInput('packdownMin', o.packdownMin, { min: 0, max: R.LIMITS.prepMax, step: 5, unit: 'min' })) +
        '</div><div class="row">' +
          field('minGroup', 'Minimum group', numberInput('minGroup', o.minGroup, { min: 1, max: R.LIMITS.capacityMax, unit: 'people', hint: true }), 'Fewest people needed to run it.') +
          field('maxGroup', 'Maximum group', numberInput('maxGroup', o.maxGroup, { min: 1, max: R.LIMITS.capacityMax, unit: 'people' })) +
          field('maxTravelKm', 'Will travel up to', numberInput('maxTravelKm', o.maxTravelKm, { min: R.LIMITS.travelMin, max: R.LIMITS.travelMax, step: 0.1, decimal: true, unit: 'km', hint: true }), 'One way, by road.') +
        '</div>' +
        checkGroup('needs', 'Facilities needed', R.FACILITIES, o.needs) +
      '</fieldset>' +
      '<fieldset class="group"><legend>Money</legend><div class="row">' +
          field('ticketPrice', 'Ticket price per person', moneyInput('ticketPrice', o.ticketPrice)) +
          field('materialsPerPerson', 'Materials per person', moneyInput('materialsPerPerson', o.materialsPerPerson)) +
          field('hostFee', 'Host fee', moneyInput('hostFee', o.hostFee, true), 'Fixed amount per session.') +
        '</div></fieldset>';
    }

    html += '<div class="dialog__actions">' +
      '<button type="button" class="btn" data-action="close-dialog">Cancel</button>' +
      '<button type="submit" class="btn btn--primary">' + (isNew ? 'Add ' + noun : 'Save changes') + '</button>' +
    '</div></form>';
    return html;
  }

  function readOpportunityForm(form) {
    var kind = form.getAttribute('data-kind');
    var id = form.getAttribute('data-id');
    var existing = id ? store.getOpportunity(id) : null;
    var pe = {};
    var o = existing ? JSON.parse(JSON.stringify(existing)) : { kind: kind };
    o.businessName = form.elements.businessName.value.trim();
    o.offerTitle = form.elements.offerTitle.value.trim();
    o.description = form.elements.description.value.trim();
    o.district = form.elements.district.value;
    o.locationNote = form.elements.locationNote.value.trim();
    o.days = readChecks(form, 'days');
    o.start = form.elements.start.value;
    o.end = form.elements.end.value;
    if (kind === 'venue') {
      o.capacity = readNumber(form, 'capacity');
      o.facilities = readChecks(form, 'facilities');
      o.hourlyRate = readMoney(form, 'hourlyRate', pe);
      o.flatFee = readMoney(form, 'flatFee', pe);
    } else {
      o.sessionMin = readNumber(form, 'sessionMin');
      o.setupMin = readNumber(form, 'setupMin');
      o.packdownMin = readNumber(form, 'packdownMin');
      o.minGroup = readNumber(form, 'minGroup');
      o.maxGroup = readNumber(form, 'maxGroup');
      o.maxTravelKm = readNumber(form, 'maxTravelKm');
      o.needs = readChecks(form, 'needs');
      o.ticketPrice = readMoney(form, 'ticketPrice', pe);
      o.materialsPerPerson = readMoney(form, 'materialsPerPerson', pe);
      o.hostFee = readMoney(form, 'hostFee', pe);
    }
    var errors = R.validateOpportunity(o);
    for (var k in pe) errors[k] = pe[k];
    return { value: o, errors: errors };
  }

  function openOpportunityForm(o) {
    openDialog(opportunityForm(o), null, o.id ? 'edit-' + o.id : 'add-' + o.kind);
    var form = document.getElementById('opp-form');
    var attempted = false;
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      attempted = true;
      var r = readOpportunityForm(form);
      if (Object.keys(r.errors).length) { showErrors(form, r.errors, true); return; }
      var isNew = !r.value.id;
      var saved = store.saveOpportunity(r.value);
      if (isNew && ui.view === 'opportunities') ui.dialogReturnId = 'edit-' + saved.id;
      closeDialog();
      var ms = R.evaluateAll(store.state.opportunities, store.state.settings).filter(function (m) {
        return (m.venueId === saved.id || m.activityId === saved.id) && m.verdict === 'workable';
      });
      toast((isNew ? 'Added ' : 'Saved ') + saved.businessName + '. ' + (ms.length ? plural(ms.length, 'workable match', 'workable matches') + '.' : 'No workable match yet.'));
    });
    form.addEventListener('input', function () {
      if (attempted) showErrors(form, readOpportunityForm(form).errors, false);
    });
  }

  // ---------- proposal form ----------

  function proposalForm(p, v, a) {
    var ov = R.timeOverlap(v, a);
    var expected = R.evaluatePair(v, a, store.state.settings).expectedAttendees;
    var need = R.requiredMinutes(a);
    var planned = Math.min(v.capacity, a.maxGroup);
    var latest = ov.end - need;
    var dayOpts = ov.days.map(function (d) { return { value: d, label: R.dayLabel(d, true) }; });
    if (ov.days.indexOf(p.day) === -1) dayOpts.unshift({ value: p.day, label: R.dayLabel(p.day, true) + ' (no longer shared)' });
    var statusOpts = R.STATUSES.map(function (s) { return { value: s.id, label: s.label }; });
    return '<form class="dialog__inner" id="prop-form" novalidate data-id="' + esc(p.id || '') + '">' +
      dialogHead(p.id ? 'Edit proposal' : 'Draft a proposal') +
      '<div class="dialog__pair"><div class="match__monos">' + monogram(v) + monogram(a) + '</div><p>' + esc(v.businessName) + ' + ' + esc(a.businessName) + '</p></div>' +
      '<p class="dialog__note">Saved in this browser only. Nothing is sent to either business and no time is reserved.</p>' +
      '<div id="prop-review" aria-live="polite"></div>' +
      '<div class="error-summary" role="alert" hidden></div>' +
      '<div class="prop-form">' +
        '<div class="prop-form__fields">' +
          field('title', 'Proposal title', textInput('title', p.title, { maxlength: 90, required: true })) +
          '<div class="row">' +
            field('day', 'Day', selectInput('day', dayOpts, p.day)) +
            field('start', 'Room booked from', timeInput('start', p.start, true),
              latest >= ov.start ? 'Booking lasts ' + R.formatDuration(need) + '. Start between ' + R.fromMinutes(ov.start) + ' and ' + R.fromMinutes(latest) + '.' : 'The overlap is too short for this booking.') +
          '</div>' +
          '<p class="computed" id="prop-end" aria-live="polite"></p>' +
          '<div class="row">' +
            field('attendees', 'Expected people', numberInput('attendees', p.attendees, { min: a.minGroup, max: planned, unit: 'people', hint: true }),
              a.minGroup + ' to ' + planned + ' (activity minimum ' + a.minGroup + ', venue holds ' + v.capacity + ', activity maximum ' + a.maxGroup + ').' +
              (!p.id && expected < a.minGroup ? ' Starts at the minimum group; your ' + store.state.settings.fillRatePct + '% fill rate would give ' + expected + '.' : '')) +
            field('ticketPrice', 'Ticket price', moneyInput('ticketPrice', p.ticketPrice, true), 'Usual price: ' + money(a.ticketPrice) + '.') +
            field('venueSharePct', 'Venue share', numberInput('venueSharePct', p.venueSharePct, { min: 0, max: 100, unit: '%', hint: true }), 'Of what is left after costs.') +
          '</div>' +
          field('status', 'Status', selectInput('status', statusOpts, p.status, true), 'Your own tracking label.') +
          field('notes', 'Notes (optional)', '<textarea class="input" id="f-notes" name="notes" rows="3" maxlength="1000" ' + describedBy('notes', false) + '>' + esc(p.notes || '') + '</textarea>') +
        '</div>' +
        '<aside class="prop-form__est" aria-labelledby="prop-est-h"><h3 id="prop-est-h" class="prop-form__est-title">Live estimate</h3><div id="prop-est"></div></aside>' +
      '</div>' +
      '<div class="dialog__actions">' +
        '<button type="button" class="btn" data-action="close-dialog">Cancel</button>' +
        '<button type="submit" class="btn btn--primary">Save proposal</button>' +
      '</div></form>';
  }

  function readProposalForm(form, base) {
    var pe = {};
    var p = JSON.parse(JSON.stringify(base));
    p.title = form.elements.title.value.trim();
    p.day = form.elements.day.value;
    p.start = form.elements.start.value;
    p.attendees = readNumber(form, 'attendees');
    p.ticketPrice = readMoney(form, 'ticketPrice', pe);
    p.venueSharePct = readNumber(form, 'venueSharePct');
    p.status = form.elements.status.value;
    p.notes = form.elements.notes.value.trim();
    return { value: p, parseErrors: pe };
  }

  function updateProposalLive(form, base, v0, a0) {
    var r = readProposalForm(form, base);
    // Re-read both sources every time: another tab, or Assumptions, may have changed them.
    var v = store.getOpportunity(v0.id), a = store.getOpportunity(a0.id);
    var review = document.getElementById('prop-review');
    if (!v || !a) {
      review.innerHTML = '<p class="prop__warn is-removed">' + icon('alert') + '<span><strong>Source removed. </strong>' +
        esc((!v ? v0.businessName : a0.businessName) + ' was deleted while this form was open. Nothing here can be saved; cancel and reopen the proposal to keep its title, status and notes.') + '</span></p>';
      document.getElementById('prop-est').innerHTML = '<p class="muted">No estimate: a source was removed.</p>';
      return { value: r.value, errors: {}, blocked: true };
    }
    var feas = R.proposalFeasibility(r.value, v, a, store.state.settings);
    var errs = R.validateProposal(r.value, v, a);
    for (var k in r.parseErrors) errs[k] = r.parseErrors[k];
    var pairBlocked = feas.pairFails.length > 0;
    review.innerHTML = pairBlocked
      ? '<p class="prop__warn">' + icon('alert') + '<span><strong>Not currently feasible. </strong>' +
        esc(feas.pairFails.map(function (c) { return c.label + ' fails: ' + c.detail; }).join(' ') + ' The proposal terms cannot fix this. Cancel, then change the venue, activity or Assumptions.') + '</span></p>'
      : (feas.termIssues.length ? '<p class="prop__warn">' + icon('alert') + '<span><strong>Needs review. </strong>' +
        esc(feas.termIssues.map(function (t) { return t.text; }).join(' ') + ' Change the highlighted terms to make it workable again.') + '</span></p>' : '');
    var st = R.toMinutes(r.value.start);
    document.getElementById('prop-end').textContent = isNaN(st) ? '' : 'Room booked ' + r.value.start + '–' + R.fromMinutes(st + R.requiredMinutes(a)) + '. Session runs ' +
      R.fromMinutes(st + a.setupMin) + '–' + R.fromMinutes(st + a.setupMin + a.sessionMin) + '.';
    var box = document.getElementById('prop-est');
    if (pairBlocked || errs.attendees || errs.ticketPrice || errs.venueSharePct || errs.day || errs.start) {
      box.innerHTML = '<p class="muted">' + (pairBlocked ? 'No estimate while a matching rule fails.' : 'No estimate until the highlighted terms fit the current venue and activity.') + '</p>';
    } else {
      var est = R.estimateProposal(r.value, v, a, store.state.settings);
      var split = est.net >= 0
        ? '<dl class="split"><div class="split__v"><dt>' + esc(v.businessName) + ' (' + est.venueSharePct + '%)</dt><dd>' + money(est.venueTake) + '</dd></div>' +
          '<div class="split__a"><dt>' + esc(a.businessName) + ' (' + (100 - est.venueSharePct) + '%)</dt><dd>' + money(est.activityTake) + '</dd></div></dl>' +
          '<div class="split__bar" aria-hidden="true"><span style="width:' + est.venueSharePct + '%"></span></div>' +
          '<p class="note">On top of each side recovering its own costs: hire for the venue; host fee, materials and travel for the activity.</p>'
        : '<p class="est-warn">' + icon('alert') + '<span>At these numbers the session loses ' + money(-est.net) + '. Nothing is left to split.</span></p>';
      box.innerHTML = '<p class="tagline"><span class="tag">Estimate</span> ' + esc(plural(r.value.attendees, 'person', 'people') + ' at ' + money(r.value.ticketPrice)) + '</p>' +
        estimateTotals(est) + split +
        '<details class="mini-details"><summary>Cost breakdown</summary>' + breakdownTable(est) + '</details>';
    }
    return { value: r.value, errors: errs, blocked: pairBlocked };
  }

  function openProposalForm(p, v, a, returnId) {
    var health = p.id ? proposalHealth(p) : { ok: true };
    // a failing pair rule (facilities, distance, ...) cannot be fixed in this form:
    // keep the saved terms untouched and allow only title, status and notes
    if (health.pairBlocked) { openLockedProposalForm(p, 'blocked'); return; }
    openDialog(proposalForm(p, v, a), returnId, p.id ? 'pe-' + p.id : null);
    var form = document.getElementById('prop-form');
    var attempted = !health.ok;
    var first = updateProposalLive(form, p, v, a);
    if (attempted) showErrors(form, first.errors, false);
    form.addEventListener('input', function () {
      var r = updateProposalLive(form, p, v, a);
      if (attempted) showErrors(form, r.errors, false);
    });
    form.addEventListener('change', function () { updateProposalLive(form, p, v, a); });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      attempted = true;
      var r = updateProposalLive(form, p, v, a);
      if (r.blocked) { showErrors(form, r.errors, false); var rv = document.getElementById('prop-review'); rv.setAttribute('tabindex', '-1'); rv.focus(); return; }
      if (Object.keys(r.errors).length) { showErrors(form, r.errors, true); return; }
      v = store.getOpportunity(v.id); a = store.getOpportunity(a.id);
      r.value.snapshot = { venueName: v.businessName, venueOffer: v.offerTitle, activityName: a.businessName, activityOffer: a.offerTitle };
      var isNew = !r.value.id;
      var saved = store.saveProposal(r.value);
      if (isNew) {
        ui.proposalFilter = 'all';
        setView('proposals');
        ui.dialogReturnId = 'pe-' + saved.id; // focused by the dialog's close handler
      }
      closeDialog();
      toast((isNew ? 'Proposal saved: ' : 'Proposal updated: ') + saved.title + ' (' + statusLabel(saved.status) + ').');
    });
  }

  function openOrphanProposalForm(p) { openLockedProposalForm(p, 'removed'); }

  /** Edit only title, status and notes; the saved terms are kept exactly and no estimate is shown. */
  function openLockedProposalForm(p, why) {
    var statusOpts = R.STATUSES.map(function (s) { return { value: s.id, label: s.label }; });
    var h = proposalHealth(p);
    var banner = why === 'removed'
      ? '<p class="prop__warn is-removed">' + icon('alert') + '<span><strong>Source removed.</strong> ' + esc(h.message) + ' You can still edit the title, status and notes.</span></p>'
      : '<p class="prop__warn">' + icon('alert') + '<span><strong>Not currently feasible.</strong> ' + esc(h.message) +
        ' The saved terms below are kept as they are and no estimate is shown. Change the venue, activity or Assumptions so every rule passes, then reopen this proposal to adjust the terms. You can still edit the title, status and notes.</span></p>';
    var terms = '<p class="locked-terms__label" id="locked-terms-h">Saved terms, kept as they were</p>' +
      '<ul class="facts facts--row locked-terms" aria-labelledby="locked-terms-h">' +
      fact('calendar', 'Day', R.dayLabel(p.day, true)) + fact('clock', 'Room booked from', p.start) +
      fact('people', 'Expected', plural(p.attendees, 'person', 'people')) +
      fact('coin', 'Ticket', money(p.ticketPrice) + ' ticket, venue share ' + p.venueSharePct + '%') + '</ul>';
    openDialog('<form class="dialog__inner" id="orphan-form" novalidate data-locked="' + why + '">' +
      dialogHead('Edit proposal') +
      banner + terms +
      '<div class="error-summary" role="alert" hidden></div>' +
      field('title', 'Proposal title', textInput('title', p.title, { maxlength: 90 })) +
      field('status', 'Status', selectInput('status', statusOpts, p.status)) +
      field('notes', 'Notes (optional)', '<textarea class="input" id="f-notes" name="notes" rows="3" maxlength="1000" ' + describedBy('notes', false) + '>' + esc(p.notes || '') + '</textarea>') +
      '<div class="dialog__actions"><button type="button" class="btn" data-action="close-dialog">Cancel</button><button type="submit" class="btn btn--primary">Save proposal</button></div>' +
      '</form>', null, 'pe-' + p.id);
    var form = document.getElementById('orphan-form');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var q = JSON.parse(JSON.stringify(p));
      q.title = form.elements.title.value.trim();
      q.status = form.elements.status.value;
      q.notes = form.elements.notes.value.trim();
      var errs = R.validateProposal(q, null, null);
      if (Object.keys(errs).length) { showErrors(form, errs, true); return; }
      store.saveProposal(q);
      closeDialog();
      toast('Proposal updated: ' + q.title + '.');
    });
  }

  function newProposal(v, a) {
    var m = R.evaluatePair(v, a, store.state.settings);
    return {
      venueId: v.id, activityId: a.id,
      title: a.offerTitle + ' at ' + v.businessName,
      day: m.overlap.days[0], start: R.fromMinutes(m.overlap.start),
      // start inside the activity's group range and the places available
      attendees: Math.min(Math.min(v.capacity, a.maxGroup), Math.max(a.minGroup, m.expectedAttendees, 1)), ticketPrice: a.ticketPrice, venueSharePct: 30,
      status: 'draft', notes: '',
      snapshot: { venueName: v.businessName, venueOffer: v.offerTitle, activityName: a.businessName, activityOffer: a.offerTitle }
    };
  }

  // ---------- settings & data dialogs ----------

  function openSettings() {
    var s = store.state.settings;
    var curOpts = R.CURRENCIES.map(function (c) { return { value: c.code, label: c.label }; });
    openDialog('<form class="dialog__inner" id="settings-form" novalidate>' +
      dialogHead('Estimate assumptions') +
      '<p class="dialog__note">These apply to every match and proposal estimate. Only the road factor affects which pairs pass, through travel distance.</p>' +
      '<div class="error-summary" role="alert" hidden></div>' +
      field('currency', 'Currency', selectInput('currency', curOpts, s.currency, true), 'Relabels every amount. Numbers are not converted.') +
      '<div class="row">' +
        field('fillRatePct', 'Expected fill rate', numberInput('fillRatePct', s.fillRatePct, { min: 10, max: 100, unit: '%', hint: true }), 'Share of places expected to sell.') +
        field('roadFactor', 'Road factor', numberInput('roadFactor', s.roadFactor, { min: 1, max: 3, step: 0.05, decimal: true, unit: '×', hint: true }), 'Straight-line km × this ≈ road km.') +
        field('travelCostPerKm', 'Travel cost per km', moneyInput('travelCostPerKm', s.travelCostPerKm, true), 'Charged on the round trip.') +
      '</div>' +
      field('hireRoundingMin', 'Venue hire billed in blocks of', selectInput('hireRoundingMin',
        [15, 30, 60].map(function (n) { return { value: String(n), label: n + ' minutes' }; }), String(s.hireRoundingMin), true),
        'Booking length is rounded up to this block before the hourly rate is applied.') +
      '<div class="dialog__actions"><button type="button" class="btn btn--quiet" data-action="settings-defaults">Use defaults</button>' +
      '<button type="button" class="btn" data-action="close-dialog">Cancel</button><button type="submit" class="btn btn--primary">Save assumptions</button></div>' +
      '</form>');
    var form = document.getElementById('settings-form');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var pe = {};
      var next = {
        currency: form.elements.currency.value,
        fillRatePct: readNumber(form, 'fillRatePct'),
        roadFactor: readNumber(form, 'roadFactor'),
        travelCostPerKm: readMoney(form, 'travelCostPerKm', pe),
        hireRoundingMin: Number(form.elements.hireRoundingMin.value)
      };
      var errs = R.validateSettings(next);
      for (var k in pe) errs[k] = pe[k];
      if (Object.keys(errs).length) { showErrors(form, errs, true); return; }
      store.saveSettings(next);
      closeDialog();
      toast('Assumptions saved. Estimates updated.');
    });
  }

  function openDataDialog() {
    var st = store.state;
    var storage = store.mode === 'local'
      ? 'Saved in this browser’s local storage. It stays after a reload or restart, but not in another browser, profile or private window.'
      : 'Local storage is blocked in this browser, so changes are lost when the tab closes.';
    openDialog('<div class="dialog__inner">' +
      dialogHead('Demo data') +
      '<p>Currently ' + plural(venues().length, 'venue') + ', ' + plural(activities().length, 'activity', 'activities') + ' and ' + plural(st.proposals.length, 'proposal') + '. All fictional.</p>' +
      '<p class="muted">' + esc(storage) + '</p>' +
      '<div class="data-actions">' +
        '<div class="data-card"><button type="button" class="btn btn--primary" id="data-restore" data-action="restore-demo">Restore demo data</button>' +
        '<p class="field__hint">Replaces everything with the original examples: 3 venues, 5 activities and 1 proposal.</p></div>' +
        '<div class="data-card"><button type="button" class="btn btn--danger" id="data-clear" data-action="clear-all">Start empty</button>' +
        '<p class="field__hint">Deletes all venues, activities and proposals so you can enter your own. Assumptions are kept.</p></div>' +
      '</div></div>');
  }

  // ---------- actions ----------

  function deleteOpportunity(id) {
    var o = store.getOpportunity(id);
    if (!o) return;
    var linked = store.state.proposals.filter(function (p) { return p.venueId === id || p.activityId === id; });
    var isV = o.kind === 'venue';
    confirmAction({
      title: 'Delete ' + o.businessName + '?',
      bodyHtml: '<p>This removes the ' + (isV ? 'venue' : 'activity') + ' and all its matches. It cannot be undone, but you can restore the demo data later.</p>' +
        (linked.length ? '<p>' + plural(linked.length, 'saved proposal uses', 'saved proposals use') + ' it. ' + (linked.length === 1 ? 'It' : 'They') + ' will be kept and marked “Source removed”.</p>' : ''),
      confirmLabel: 'Delete ' + (isV ? 'venue' : 'activity'),
      danger: true,
      fallbackFocusId: 'add-' + o.kind,
      onConfirm: function () { store.deleteOpportunity(id); toast('Deleted ' + o.businessName + '.'); }
    });
  }

  function deleteProposal(id) {
    var p = store.getProposal(id);
    if (!p) return;
    confirmAction({
      title: 'Delete this proposal?',
      bodyHtml: '<p>“' + esc(p.title) + '” will be removed. The venue and activity stay.</p>',
      confirmLabel: 'Delete proposal', danger: true,
      fallbackFocusId: 'pf-all',
      onConfirm: function () { store.deleteProposal(id); toast('Deleted proposal: ' + p.title + '.'); }
    });
  }

  document.addEventListener('click', function (ev) {
    var link = ev.target.closest('[data-focus]');
    if (link) {
      ev.preventDefault();
      var target = document.getElementById(link.getAttribute('data-focus')) ||
        document.querySelector('#' + link.getAttribute('data-focus') + '-group input');
      if (target) target.focus();
      return;
    }
    var jump = ev.target.closest('a[href="#match-list"]');
    if (jump) {
      ev.preventDefault();
      var sec = document.getElementById('match-list');
      if (sec) { sec.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); sec.focus({ preventScroll: true }); }
      return;
    }
    var btn = ev.target.closest('[data-action]');
    if (!btn || btn.tagName === 'SELECT' || btn.tagName === 'INPUT') return;
    var act = btn.getAttribute('data-action');
    var id = btn.getAttribute('data-id');
    switch (act) {
      case 'goto': setView(btn.getAttribute('data-view'), true); break;
      case 'new-opportunity': openOpportunityForm(defaults(btn.getAttribute('data-kind'))); break;
      case 'edit-opportunity': var o = store.getOpportunity(id); if (o) openOpportunityForm(JSON.parse(JSON.stringify(o))); break;
      case 'delete-opportunity': deleteOpportunity(id); break;
      case 'new-proposal':
        var v = store.getOpportunity(btn.getAttribute('data-venue'));
        var a = store.getOpportunity(btn.getAttribute('data-activity'));
        if (!v || !a) break;
        var existing = store.findProposalForPair(v.id, a.id);
        openProposalForm(existing || newProposal(v, a), v, a);
        break;
      case 'edit-proposal':
        var p = store.getProposal(id);
        if (!p) break;
        var pv = store.getOpportunity(p.venueId), pa = store.getOpportunity(p.activityId);
        if (pv && pa) openProposalForm(p, pv, pa); else openOrphanProposalForm(p);
        break;
      case 'delete-proposal': deleteProposal(id); break;
      case 'match-filter': ui.matchFilter = btn.getAttribute('data-filter'); render(); var r = document.getElementById('mf-' + ui.matchFilter); if (r) r.focus(); break;
      case 'proposal-filter-all': ui.proposalFilter = 'all'; render(); document.getElementById('pf-all').focus(); break;
      case 'close-dialog': closeDialog(); break;
      case 'open-settings': openSettings(); break;
      case 'settings-defaults':
        var f = document.getElementById('settings-form');
        var d = R.DEFAULT_SETTINGS;
        f.elements.currency.value = d.currency; f.elements.fillRatePct.value = d.fillRatePct;
        f.elements.roadFactor.value = d.roadFactor; f.elements.travelCostPerKm.value = majorString(d.travelCostPerKm); f.elements.hireRoundingMin.value = String(d.hireRoundingMin);
        toast('Default values filled in. Choose Save assumptions to apply them.');
        break;
      case 'open-data': openDataDialog(); break;
      case 'restore-demo':
        closeDialog();
        confirmAction({
          title: 'Restore demo data?',
          bodyHtml: '<p>This replaces all venues, activities, proposals and assumptions with the original fictional examples. Any changes you made will be lost.</p>',
          confirmLabel: 'Restore demo data', danger: store.state.opportunities.length > 0, fallbackFocusId: 'btn-data',
          onConfirm: function () { store.restoreDemo(); ui.matchFilter = 'workable'; ui.proposalFilter = 'all'; render(); toast('Demo data restored.'); }
        });
        break;
      case 'clear-all':
        closeDialog();
        confirmAction({
          title: 'Delete everything and start empty?',
          bodyHtml: '<p>All ' + plural(store.state.opportunities.length, 'venue and activity', 'venues and activities') + ' and ' + plural(store.state.proposals.length, 'proposal') + ' will be deleted from this browser. You can restore the demo data at any time.</p>',
          confirmLabel: 'Delete everything', danger: true, fallbackFocusId: 'btn-data',
          onConfirm: function () { store.clearAll(); setView('matches'); toast('All data deleted. Start by adding a venue and an activity.'); }
        });
        break;
      case 'dismiss-notice': showNotice(null); $panel.focus(); break;
    }
  });

  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.name === 'match-filter') { ui.matchFilter = t.value; render(); var r = document.getElementById('mf-' + t.value); if (r) r.focus(); return; }
    if (t.name === 'prop-filter') { ui.proposalFilter = t.value; render(); var q = document.getElementById('pf-' + t.value); if (q) q.focus(); return; }
    var act = t.getAttribute && t.getAttribute('data-action');
    if (act === 'set-status') {
      var p = store.setProposalStatus(t.getAttribute('data-id'), t.value);
      if (p) toast('Status set to ' + statusLabel(p.status) + ' for ' + p.title + '.');
    }
  });

  document.querySelectorAll('[role="tab"]').forEach(function (t) {
    t.addEventListener('click', function () { setView(t.getAttribute('data-view')); });
  });
  document.querySelector('.brand').addEventListener('click', function (ev) { ev.preventDefault(); setView('story', true); });
  document.querySelector('.skip-link').addEventListener('click', function (ev) { ev.preventDefault(); activePanel().focus(); });

  window.addEventListener('hashchange', function () {
    var v = location.hash.replace('#', '');
    if (VIEWS.indexOf(v) !== -1 && v !== ui.view) setView(v);
  });

  // ---------- start ----------

  store.load();
  store.subscribe(function () { render(); var n = store.takeNotice(); if (n) showNotice(n); });
  var initial = location.hash.replace('#', '');
  ui.view = VIEWS.indexOf(initial) !== -1 ? initial : 'story';
  story.init($story);
  render();
  // only ever add a notice here: a subscriber above may already have shown it
  var startNotice = store.takeNotice();
  if (startNotice) showNotice(startNotice);
})();
