/*
 * The story: a scroll-driven walk through one worked example.
 *
 * The scene is a miniature street rendered in Blender (tools/blender/scene.py)
 * as one continuous camera move: 121 frames, 24 per chapter, in two framings
 * (desktop 16:9, portrait 9:16). Native scrolling picks the nearest frame and
 * draws it on a 2D canvas; nothing intercepts the wheel or snaps the page. A 2D canvas is
 * used rather than WebGL because browsers refuse WebGL textures from file://
 * pages, and the app must run by double-clicking index.html.
 *
 *   0  the café, empty on a Tuesday afternoon
 *   1  two doors down, the baker who needs a room
 *   2  both shops at once: the match
 *   3  inside the café: the pop-up runs
 *   4  what each side gets
 *   5  back out to the street: your turn
 *
 * Callouts are HTML pinned to 3D points; Blender exports each point's screen
 * position for every frame (assets/story/<framing>/frames.js). The words live
 * in normal-flow HTML steps that scroll over the pinned stage, so the canvas
 * is decorative (aria-hidden). With reduced motion or a short window, the
 * stage is not used and each step shows a still frame instead.
 *
 * app.js supplies all text and numbers via update(model).
 */
(function (root) {
  'use strict';

  var STEPS = 6;
  var LAST = STEPS - 1;
  var FPC = 24;                          // frames per chapter
  var FRAMES = LAST * FPC + 1;           // 121
  var BASE = 'assets/story/';
  var EXT = '.webp';
  var ASSET_V = '3';                     // bump after re-rendering, so cached frames never pair with new anchors

  var S = {
    root: null, stage: null, canvas: null, ctx: null, callouts: null, rail: null, steps: null, model: null,
    W: 0, H: 0, dpr: 1, headH: 0, railH: 0, cardR: 0, live: false, active: false, raf: 0, p: 0, built: false,
    framing: null, sets: {}, lastDrawn: '', shown: null
  };
  var mqReduce = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function range(p, a, b) { return ease((p - a) / (b - a)); }
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return ('00' + n).slice(-3); }
  function reduced() { return !!(mqReduce && mqReduce.matches); }
  function frameUrl(framing, i) { return BASE + framing + '/f' + pad(i) + EXT + '?v=' + ASSET_V; }

  // ---------- frame sets ----------

  function framingFor(W, H) { return W / Math.max(1, H) < 0.9 ? 'portrait' : 'desktop'; }

  /** Load a framing's frames: chapter frames first, then every fourth, then the rest. */
  function ensureSet(name) {
    if (S.sets[name]) return S.sets[name];
    var set = { name: name, imgs: new Array(FRAMES), ready: new Array(FRAMES), meta: (root.PopUpFrames || {})[name] || null };
    var order = [], seen = {};
    function add(i) { if (!seen[i] && i >= 0 && i < FRAMES) { seen[i] = 1; order.push(i); } }
    for (var c = 0; c <= LAST; c++) add(c * FPC);
    for (var i = 0; i < FRAMES; i += 4) add(i);
    for (i = 0; i < FRAMES; i++) add(i);
    var next = 0, inflight = 0;
    function pump() {
      while (inflight < 6 && next < order.length) {
        (function (idx) {
          var img = new Image();
          img.decoding = 'async';
          inflight++;
          img.onload = function () {
            inflight--; set.ready[idx] = true;
            if (S.live && S.active && S.framing === name) requestDraw(true);
            pump();
          };
          img.onerror = function () { inflight--; pump(); };
          img.src = frameUrl(name, idx);
          set.imgs[idx] = img;
        })(order[next++]);
      }
    }
    pump();
    S.sets[name] = set;
    return set;
  }

  /** The loaded frame nearest to i (searching outward), or null. */
  function nearestReady(set, i) {
    for (var d = 0; d < FRAMES; d++) {
      if (i - d >= 0 && set.ready[i - d]) return { img: set.imgs[i - d], i: i - d };
      if (i + d < FRAMES && set.ready[i + d]) return { img: set.imgs[i + d], i: i + d };
    }
    return null;
  }

  // ---------- drawing ----------

  /** Cover the stage with the frame; on wide screens, centre it in the space right of the text cards. */
  function placement(iw, ih) {
    var s = Math.max(S.W / iw, S.H / ih);
    var w = iw * s, h = ih * s;
    var cx = S.W / 2;
    if (S.W >= 900 && S.cardR) cx = (S.cardR + S.W - 80) / 2;
    var dx = clamp(cx - w / 2, S.W - w, 0);
    var dy = (S.H - h) / 2;
    return { s: s, dx: dx, dy: dy, w: w, h: h };
  }

  function draw(p) {
    var set = ensureSet(S.framing);
    // Nearest frame only: blending two frames of a moving camera ghosts the scene.
    var a = nearestReady(set, frameAt(p));
    var key = S.framing + ':' + (a ? a.i : -1) + ':' + S.W + 'x' + S.H;
    if (key === S.lastDrawn) return;
    S.lastDrawn = key;
    var ctx = S.ctx;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.fillStyle = '#0d0f2e';
    ctx.fillRect(0, 0, S.W, S.H);
    if (!a) return;
    var pl = placement(a.img.naturalWidth, a.img.naturalHeight);
    ctx.drawImage(a.img, pl.dx, pl.dy, pl.w, pl.h);
    S.shown = a.i;
  }

  function frameAt(p) { return clamp(Math.round(p * FPC), 0, FRAMES - 1); }

  /** Screen position of an anchor at progress p, or null when off-frame. */
  function anchorAt(name, p) {
    var set = S.sets[S.framing];
    var meta = set && set.meta;
    var list = meta && meta.anchors[name];
    if (!list) return null;
    // the anchor of the frame actually on screen
    var a = list[S.shown != null ? S.shown : frameAt(p)];
    if (!a) return null;
    var nx = a[0], ny = a[1];
    var iw = S.framing === 'portrait' ? 900 : 1600, ih = S.framing === 'portrait' ? 1600 : 900;
    var pl = placement(iw, ih);
    return { x: pl.dx + nx * pl.w, y: pl.dy + ny * pl.h };
  }

  function calloutsFrame(p) {
    var nodes = S.callouts ? S.callouts.children : [];
    var m = S.model;
    var wide = S.W >= 900;
    var stageRect = S.stage.getBoundingClientRect(), stageLeft = stageRect.left;
    // phones: callouts stay above the chapter card that is on screen
    var cardTop = S.H * 0.58;
    if (!wide && S.steps) {
      var st = S.steps.children[Math.round(p)];
      var sc = st && st.querySelector('.story-card');
      if (sc) cardTop = Math.min(S.H, Math.max(S.H * 0.3, sc.getBoundingClientRect().top - stageRect.top));
    }
    var placed = [];
    for (var i = 0; i < nodes.length; i++) {
      var c = m.callouts[i], n = nodes[i];
      if (!c) continue;
      var o = range(p, c.show[0] - 0.22, c.show[0]) * (1 - range(p, c.show[1], c.show[1] + 0.22));
      // the first of its anchors that is in frame and clear of the text (desktop card column, phone rail and card)
      var pt = null;
      var maxY = wide ? S.H - 8 : cardTop - 70;
      for (var k = 0; o > 0.01 && k < c.anchors.length && !pt; k++) {
        var q = anchorAt(c.anchors[k], p);
        if (q && q.x >= 8 && q.x <= S.W - 8 && q.y >= (wide ? 12 : S.railH + 8) && q.y <= maxY && !(wide && S.cardR && q.x < S.cardR + 12)) pt = q;
      }
      if (!pt) { n.style.opacity = '0'; continue; }
      var flipX = pt.x > (wide ? S.W - 300 : S.W * 0.55);
      var below = pt.y < (wide ? 180 : S.railH + 150);
      n.classList.toggle('scene-note--flip', flipX);
      n.classList.toggle('scene-note--below', below);
      n.style.opacity = o.toFixed(3);
      n.style.transform = 'translate3d(' + pt.x.toFixed(1) + 'px,' + pt.y.toFixed(1) + 'px,0)';
      // keep the card inside the stage
      var card = n.lastElementChild;
      card.style.setProperty('--nudge', '0px');
      var r = card.getBoundingClientRect(), left = r.left - stageLeft, nudge = 0;
      if (left + r.width > S.W - 8) nudge = S.W - 8 - (left + r.width);
      if (left + nudge < 8) nudge = 8 - left;
      if (nudge) card.style.setProperty('--nudge', nudge.toFixed(1) + 'px');
      // a later callout that would cover an earlier one stays hidden (the chapter text has the same facts)
      var box = { l: r.left + nudge, r: r.right + nudge, t: r.top, b: r.bottom };
      var clash = placed.some(function (o2) { return box.l < o2.r + 6 && box.r > o2.l - 6 && box.t < o2.b + 6 && box.b > o2.t - 6; });
      if (clash) { n.style.opacity = '0'; continue; }
      placed.push(box);
    }
  }

  function railFrame(p) {
    if (!S.rail) return;
    var cur = Math.round(p);
    var btns = S.rail.querySelectorAll('[data-step]');
    for (var i = 0; i < btns.length; i++) {
      if (i === cur) btns[i].setAttribute('aria-current', 'step'); else btns[i].removeAttribute('aria-current');
    }
  }

  function apply(p) {
    S.p = p;
    draw(p);
    calloutsFrame(p);
    railFrame(p);
  }

  function requestDraw(force) {
    if (force) S.lastDrawn = '';
    if (S.raf) return;
    S.raf = root.requestAnimationFrame(function () { S.raf = 0; if (S.live && S.active) apply(progress()); });
  }

  // ---------- scroll plumbing ----------

  function trackTop() { return S.steps.getBoundingClientRect().top + root.pageYOffset; }

  // Steps are at least one stage tall. If a card makes a step taller, the
  // camera holds on that step while it scrolls, then moves on over the
  // step's last stage-height of scrolling.
  function progress() {
    var stageH = S.stage.offsetHeight || 1;
    var y = root.pageYOffset + S.headH - trackTop();
    var steps = S.steps.children;
    for (var i = 0; i < LAST; i++) {
      var st = steps[i];
      var top = st.offsetTop, h = st.offsetHeight;
      if (y < top + h) {
        var hold = Math.max(0, h - stageH);
        return clamp(i + Math.max(0, y - top - hold) / stageH, 0, LAST);
      }
    }
    return LAST;
  }

  function onScroll() {
    if (!S.active || !S.live) return;
    requestDraw(false);
  }

  function measure() {
    if (!S.stage) return;
    var head = document.querySelector('.top');
    S.headH = head ? head.offsetHeight : 0;
    document.documentElement.style.setProperty('--head-h', S.headH + 'px');
    S.W = S.stage.clientWidth; S.H = S.stage.clientHeight;
    S.dpr = Math.min(root.devicePixelRatio || 1, 2);
    if (S.canvas && S.W && S.H) {
      S.canvas.width = Math.round(S.W * S.dpr); S.canvas.height = Math.round(S.H * S.dpr);
    }
    var rail = S.root && S.root.querySelector('.story-rail');
    S.railH = rail && S.W < 900 ? rail.offsetHeight : 0;
    if (S.root) S.root.style.setProperty('--rail-h', S.railH + 'px');
    var card = S.root && S.root.querySelector('.story-step--1 .story-card');
    S.cardR = card && S.W >= 900 ? card.getBoundingClientRect().right - S.stage.getBoundingClientRect().left : 0;
    if (S.W && S.H) S.framing = framingFor(S.W, S.H);
    S.lastDrawn = '';
  }

  function decideMode() {
    var live = !reduced() && root.innerHeight >= 480 && root.innerWidth >= 320;
    S.live = live;
    if (S.root) S.root.classList.toggle('story--live', live);
    measure();
    syncDetails();
    if (live && S.active) { ensureSet(S.framing); apply(progress()); }
  }

  function scrollToStep(i, focus) {
    var heading = document.getElementById('story-h-' + i);
    if (S.live) {
      var st = S.steps.children[i];
      var top = trackTop() + (st ? st.offsetTop : i * S.stage.offsetHeight) - S.headH;
      root.scrollTo({ top: Math.max(0, top), behavior: reduced() ? 'auto' : 'smooth' });
    } else if (heading) {
      heading.scrollIntoView({ block: 'start' });
    }
    if (focus && heading) heading.focus({ preventScroll: true });
  }

  // ---------- DOM ----------

  function railHtml(model) {
    return '<nav class="story-rail" aria-label="Story chapters">' +
      '<ol class="story-rail__list">' + model.steps.map(function (s, i) {
        return '<li><button type="button" class="story-rail__dot" data-step="' + i + '" aria-label="Chapter ' + (i + 1) + ': ' + esc(s.short) + '"><span class="story-rail__n" aria-hidden="true">' + (i + 1) + '</span><span class="story-rail__label">' + esc(s.short) + '</span></button></li>';
      }).join('') + '</ol>' +
      '<button type="button" class="story-rail__skip" data-action="goto" data-view="matches" id="story-skip-rail">Skip to matches</button>' +
      '<p class="story-rail__tag">Fictional example · all figures are estimates</p>' +
    '</nav>';
  }

  function stillHtml(i) {
    var f = i * FPC;
    return '<picture class="story-still" aria-hidden="true">' +
      '<source media="(max-aspect-ratio: 9/10)" srcset="' + frameUrl('portrait', f) + '">' +
      '<img src="' + frameUrl('desktop', f) + '" alt="" loading="lazy" decoding="async" width="1600" height="900">' +
    '</picture>';
  }

  function stepHtml(s, i) {
    var H = i === 0 ? 'h1' : 'h2';
    return '<section class="story-step story-step--' + i + '" aria-labelledby="story-h-' + i + '">' +
      stillHtml(i) +
      '<div class="story-card' + (i === 0 ? ' story-card--cover' : '') + (i === LAST ? ' story-card--cta' : '') + '">' +
        (s.kicker ? '<p class="story-card__step">' + esc(s.kicker) + '</p>' : '') +
        '<' + H + ' class="story-card__title" id="story-h-' + i + '" tabindex="-1">' + esc(s.title) + '</' + H + '>' +
        s.body +
      '</div>' +
    '</section>';
  }

  function calloutHtml(c) {
    return '<div class="scene-note scene-note--' + (c.tone || 'light') + '">' +
      '<span class="scene-note__dot"></span><span class="scene-note__line"></span>' +
      '<div class="scene-note__card"><strong>' + esc(c.title) + '</strong>' + (c.text ? '<span>' + esc(c.text) + '</span>' : '') + '</div>' +
    '</div>';
  }

  function build() {
    var r = S.root;
    r.innerHTML =
      '<div class="story-rail-wrap"></div>' +
      '<div class="story-stage" aria-hidden="true">' +
        '<canvas class="story-canvas"></canvas>' +
        '<div class="story-vignette"></div>' +
        '<div class="story-callouts"></div>' +
        '<p class="story-stage__tag">Fictional example · all figures are estimates</p>' +
      '</div>' +
      '<div class="story-steps"></div>';
    S.stage = r.querySelector('.story-stage');
    S.canvas = r.querySelector('.story-canvas');
    S.ctx = S.canvas.getContext('2d');
    S.callouts = r.querySelector('.story-callouts');
    S.steps = r.querySelector('.story-steps');
    S.built = true;
    r.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-step]');
      if (b) scrollToStep(Number(b.getAttribute('data-step')), true);
    });
  }

  function update(model) {
    S.model = model;
    if (!S.built) build();
    S.root.querySelector('.story-rail-wrap').innerHTML = railHtml(model);
    S.rail = S.root.querySelector('.story-rail');
    S.steps.innerHTML = model.steps.map(stepHtml).join('');
    S.callouts.innerHTML = model.callouts.map(calloutHtml).join('');
    syncDetails();
    if (S.live && S.active) { measure(); apply(progress()); }
  }

  // The rule reasoning is one tap away (open in the static, no-motion layout).
  // Once the person toggles it, their choice wins.
  var whyChoice = null;
  function syncDetails() {
    var d = S.root && S.root.querySelector('.story-why');
    if (!d) return;
    d.open = whyChoice !== null ? whyChoice : !S.live;
    if (!d.dataset.bound) {
      d.dataset.bound = '1';
      var sum = d.querySelector('summary');
      if (sum) sum.addEventListener('click', function () { whyChoice = !d.open; });
      d.addEventListener('toggle', function () {
        if (!(S.live && S.active)) return;
        measure();
        // opening grows this chapter: keep the reader at its start, not mid-transition
        var step = d.closest('.story-step');
        if (d.open && step) {
          var top = step.getBoundingClientRect().top - S.headH;
          if (Math.abs(top) > 1) root.scrollTo(0, root.pageYOffset + top);
        }
        apply(progress());
      });
    }
  }

  function setActive(on) {
    S.active = on;
    if (on) decideMode();
  }

  function init(rootEl) {
    S.root = rootEl;
    root.addEventListener('scroll', onScroll, { passive: true });
    root.addEventListener('resize', function () { if (S.active) decideMode(); });
    if (mqReduce) {
      var h = function () { if (S.active) decideMode(); };
      if (mqReduce.addEventListener) mqReduce.addEventListener('change', h); else if (mqReduce.addListener) mqReduce.addListener(h);
    }
  }

  root.PopUp = root.PopUp || {};
  root.PopUp.story = {
    init: init,
    update: update,
    setActive: setActive,
    // For testing: draw a given progress (0–5) without scrolling.
    applyProgress: function (p) { if (S.built) { S.lastDrawn = ''; apply(clamp(p, 0, LAST)); } },
    progress: function () { return S.built ? progress() : 0; },
    isLive: function () { return S.live; },
    framesReady: function () { var s = S.sets[S.framing]; return s ? s.ready.filter(Boolean).length : 0; },
    scrollToStep: scrollToStep,
    STEPS: STEPS
  };
})(typeof window !== 'undefined' ? window : this);
