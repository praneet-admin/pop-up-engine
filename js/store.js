/*
 * Local persistence. This is the only file that touches localStorage.
 *
 * Everything lives under one versioned key. Demo data is written only when
 * the key is absent, so a user who deletes everything sees empty states after
 * a reload rather than the demo reappearing.
 */
(function (root) {
  'use strict';

  var KEY = 'popup-engine:v1';
  var BACKUP_KEY = 'popup-engine:v1:unreadable-backup';
  var SCHEMA_VERSION = 1;
  var R = root.PopUp.rules;
  var seed = root.PopUp.seed;

  var state = null;
  var mode = 'local';      // 'local' | 'memory' (storage unavailable)
  var notice = null;       // message to show once after load, if any
  var listeners = [];

  function storageAvailable() {
    try {
      var t = '__popup_test__';
      root.localStorage.setItem(t, t);
      root.localStorage.removeItem(t);
      return true;
    } catch (e) { return false; }
  }

  function demoState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      opportunities: seed.opportunities(),
      proposals: seed.proposals(),
      settings: R.withDefaults({}),
      dataSource: 'demo'
    };
  }

  function isValidShape(s) {
    return s && typeof s === 'object' && s.schemaVersion === SCHEMA_VERSION &&
      Array.isArray(s.opportunities) && Array.isArray(s.proposals) &&
      s.settings && typeof s.settings === 'object';
  }

  /** Future schema changes go here: upgrade older versions step by step. */
  function migrate(s) {
    return s;
  }

  function load() {
    if (!storageAvailable()) {
      mode = 'memory';
      state = demoState();
      notice = { tone: 'warn', text: 'This browser is blocking local storage, so changes last only until you close or reload the tab.' };
      return state;
    }
    var raw = root.localStorage.getItem(KEY);
    if (raw === null) {
      state = demoState();
      persist();
      return state;
    }
    try {
      var parsed = migrate(JSON.parse(raw));
      if (!isValidShape(parsed)) throw new Error('shape');
      parsed.settings = R.withDefaults(parsed.settings);
      state = parsed;
    } catch (e) {
      try { root.localStorage.setItem(BACKUP_KEY, raw); } catch (ignore) { /* full or blocked */ }
      state = demoState();
      persist();
      notice = { tone: 'warn', text: 'Saved data could not be read, so the demo data was restored. The unreadable copy was kept under "' + BACKUP_KEY + '" in this browser\u2019s storage.' };
    }
    return state;
  }

  function persist() {
    if (mode !== 'local') return true;
    try {
      root.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      notice = { tone: 'error', text: 'Could not save: browser storage is full or blocked. Your last change is visible but will be lost on reload.' };
      emit();
      return false;
    }
  }

  function emit() { listeners.forEach(function (fn) { fn(state); }); }
  function commit() { var ok = persist(); emit(); return ok; }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }
  function now() { return new Date().toISOString(); }

  // ---------- opportunities ----------

  function getOpportunity(id) {
    for (var i = 0; i < state.opportunities.length; i++) if (state.opportunities[i].id === id) return state.opportunities[i];
    return null;
  }

  function saveOpportunity(o) {
    var copy = JSON.parse(JSON.stringify(o));
    var t = now();
    if (copy.id && getOpportunity(copy.id)) {
      copy.updatedAt = t;
      state.opportunities = state.opportunities.map(function (x) { return x.id === copy.id ? copy : x; });
    } else {
      copy.id = uid(copy.kind === 'venue' ? 'venue' : 'act');
      copy.createdAt = t; copy.updatedAt = t;
      state.opportunities.push(copy);
    }
    state.dataSource = 'edited';
    commit();
    return copy;
  }

  function deleteOpportunity(id) {
    state.opportunities = state.opportunities.filter(function (o) { return o.id !== id; });
    state.dataSource = 'edited';
    commit();
  }

  // ---------- proposals ----------

  function getProposal(id) {
    for (var i = 0; i < state.proposals.length; i++) if (state.proposals[i].id === id) return state.proposals[i];
    return null;
  }

  function findProposalForPair(venueId, activityId) {
    for (var i = 0; i < state.proposals.length; i++) {
      var p = state.proposals[i];
      if (p.venueId === venueId && p.activityId === activityId) return p;
    }
    return null;
  }

  function saveProposal(p) {
    var copy = JSON.parse(JSON.stringify(p));
    var t = now();
    if (copy.id && getProposal(copy.id)) {
      copy.updatedAt = t;
      state.proposals = state.proposals.map(function (x) { return x.id === copy.id ? copy : x; });
    } else {
      copy.id = uid('prop');
      copy.createdAt = t; copy.updatedAt = t;
      state.proposals.push(copy);
    }
    commit();
    return copy;
  }

  function setProposalStatus(id, status) {
    var p = getProposal(id);
    if (!p) return null;
    p.status = status;
    p.updatedAt = now();
    commit();
    return p;
  }

  function deleteProposal(id) {
    state.proposals = state.proposals.filter(function (p) { return p.id !== id; });
    commit();
  }

  // ---------- settings & reset ----------

  function saveSettings(s) {
    state.settings = R.withDefaults(s);
    commit();
  }

  function restoreDemo() {
    state = demoState();
    commit();
  }

  function clearAll() {
    state = {
      schemaVersion: SCHEMA_VERSION,
      opportunities: [],
      proposals: [],
      settings: state ? state.settings : R.withDefaults({}),
      dataSource: 'empty'
    };
    commit();
  }

  function takeNotice() { var n = notice; notice = null; return n; }

  // Keep two open tabs of the app in step.
  if (root.addEventListener) {
    root.addEventListener('storage', function (ev) {
      if (ev.key !== KEY || mode !== 'local') return;
      load();
      emit();
    });
  }

  root.PopUp.store = {
    KEY: KEY,
    load: load,
    get state() { return state; },
    get mode() { return mode; },
    subscribe: function (fn) { listeners.push(fn); },
    takeNotice: takeNotice,
    getOpportunity: getOpportunity,
    saveOpportunity: saveOpportunity,
    deleteOpportunity: deleteOpportunity,
    getProposal: getProposal,
    findProposalForPair: findProposalForPair,
    saveProposal: saveProposal,
    setProposalStatus: setProposalStatus,
    deleteProposal: deleteProposal,
    saveSettings: saveSettings,
    restoreDemo: restoreDemo,
    clearAll: clearAll
  };
})(window);
