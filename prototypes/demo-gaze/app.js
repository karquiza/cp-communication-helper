/* Gaze demo: scripted suggestions, real gaze selection with MediaPipe Face Landmarker. Tap always works as a backup. */
(function () {
  'use strict';
  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  var $ = function (s) { return document.querySelector(s); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    var SCENARIOS = window.TB_SCENARIOS; // defined in ../shared/scenarios.js

  var st = { scn: 0, cur: null, set: 0, phase: 'idle', said: [], ctx: '', last: '', cam: false, mic: false, sndMatch: false, point: 'both', shake: true, sig: { smile: false, brows: false, mouth: false, nod: false, blink: false }, how: 'tap', fromBuild: false, note: '', noteUntil: 0, dwellMs: 1500, timer: null, run: 0 };
  var tg = Array.prototype.slice.call(document.querySelectorAll('.tgt'));
  var video = $('#video');

  /* ---------- Speech ---------- */
  function speak(text, silent) {
    try {
      if (!('speechSynthesis' in window)) return;
      if (!silent) window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95; if (silent) u.volume = 0;
      window.speechSynthesis.speak(u);
    } catch (e) { /* speech is optional */ }
  }

  /* ---------- Conversation flow ---------- */
  function turn() { return st.cur || (SCENARIOS[st.scn] || SCENARIOS[0]).first; }
  function startScenario() {
    clearTimeout(st.timer); st.said = [];
    if (st.scn === -2) { startTest(); return; }       // "Test mode" was chosen on the start screen
    if (st.scn < 0) { startBuild(); return; }   // "Build my own sentence" was chosen on the start screen
    st.cur = SCENARIOS[st.scn].first; beginTurn();
  }
  // Sentence builder: choose words one at a time. Corners 1 to 3 are suggestions, corner 4 shows more words.
  var builder = null;
  function startBuild() { clearTimeout(st.timer); builder = window.TB_Builder(); st.phase = 'build'; armGaze(); render(); }
  function buildSelect(i) {
    if (i === 3) { builder.more(); armGaze(); render(); return; }
    var said = builder.pick(i);
    if (!said) { armGaze(); render(); return; }
    st.said.push(said); st.last = said; st.fromBuild = true; st.phase = 'spoken'; speak(said); render();
    st.timer = setTimeout(function () { st.phase = 'build'; armGaze(); render(); }, 2400);
  }
  function beginTurn() {
    st.set = 0; st.phase = 'reading';
    st.ctx = turn().context || (st.said.length ? 'You just said: ' + st.said[st.said.length - 1] : '');
    render();
    st.timer = setTimeout(function () { st.phase = 'guessing'; armGaze(); render(); }, 1100);
  }
  function select(i, how) {
    st.how = how || 'tap';
    if (st.phase === 'test') { testSelect(i, st.how); return; }
    if (st.phase === 'build') { buildSelect(i); return; }
    if (st.phase !== 'guessing') return;
    if (i === 3) {
      if (st.set + 1 < turn().sets.length) { st.set++; armGaze(); render(); }
      else { st.phase = 'nomore'; render(); }
      return;
    }
    var text = turn().sets[st.set][i][0];
    var next = turn().follow && turn().follow[text];
    st.said.push(text); st.last = text; st.fromBuild = false; st.phase = 'spoken'; speak(text); render();
    st.timer = setTimeout(function () {
      if (next) { st.cur = next; beginTurn(); } else { st.phase = 'done'; render(); }
    }, 2400);
  }

  // The ways this child can say yes and no, as chosen under "My signals" on the start screen.
  function orList(a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1] : (a[0] || ''); }
  function yesList() {
    var a = ['hold'];
    if (audio.an) a.push('make a sound');
    if (st.sig.smile) a.push('smile');
    if (st.sig.brows) a.push('raise your eyebrows');
    if (st.sig.mouth) a.push('open your mouth');
    if (st.sig.nod) a.push('nod twice');
    return orList(a);
  }
  function noList() {
    var a = [];
    if (st.shake) a.push('shake your head');
    if (st.sig.blink) a.push('close your eyes for a second');
    return orList(a);
  }

  /* ---------- Test mode ----------
     The app names an answer; the tester chooses it by any signal. Each attempt is saved as one row:
     what was asked, what was chosen, whether it was right, which signal chose it and how long it took.
     Rows are kept in this browser only (and in memory if storage is blocked). No video or audio is saved. */
  var TEST_WORDS = ['Sun', 'Ball', 'Moon', 'Fish'], test = null;
  var TestLog = (function () {
    var KEY = 'tb-test-log', mem = [];
    return {
      get: function () { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(v)) mem = v; } catch (e) { /* use memory */ } return mem.slice(); },
      set: function (rows) { mem = rows.slice(-2000); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* memory only */ } }
    };
  })();
  function startTest() {
    clearTimeout(st.timer);
    var n = +$('#testN').value || 10, order = [];
    while (order.length < n) order = order.concat([0, 1, 2, 3].sort(function () { return Math.random() - 0.5; })); // each corner asked about equally often
    var d = new Date(), two = function (x) { return (x < 10 ? '0' : '') + x; };
    test = { run: d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()),
             cond: $('#testCond').value.trim() || 'no label', n: n, i: 0, order: order.slice(0, n), rows: [], last: null, falseNo: 0, t0: 0 };
    st.said = []; nextTrial();
  }
  function nextTrial() {
    clearTimeout(st.timer);
    if (test.i >= test.n) { TestLog.set(TestLog.get().concat(test.rows)); st.phase = 'testdone'; render(); return; }
    st.phase = 'test'; test.t0 = performance.now(); test.falseNo = 0; armGaze(); render();
    st.timer = setTimeout(function () { testSelect(-1, 'no choice'); }, 15000);
  }
  function testSelect(i, how) {
    if (st.phase !== 'test') return;
    clearTimeout(st.timer);
    var target = test.order[test.i];
    test.last = { run: test.run, condition: test.cond, pointing: st.cam && gaze.cents ? st.point : 'tap only', hold_seconds: st.dwellMs / 1000, trial: test.i + 1,
                  target: TEST_WORDS[target], chosen: i < 0 ? '' : TEST_WORDS[i], correct: i === target ? 1 : 0, chosen_by: how,
                  seconds: +((performance.now() - test.t0) / 1000).toFixed(2), false_no_signals: test.falseNo };
    test.rows.push(test.last); test.i++; st.phase = 'testfb'; render();
    st.timer = setTimeout(nextTrial, 1100);
  }
  function summarise(rows) {
    var ok = rows.filter(function (r) { return r.correct; }), none = rows.filter(function (r) { return !r.chosen; }).length;
    var times = ok.map(function (r) { return r.seconds; }).sort(function (a, b) { return a - b; }), by = {}, falseNo = 0;
    rows.forEach(function (r) { if (r.chosen) by[r.chosen_by] = (by[r.chosen_by] || 0) + 1; falseNo += r.false_no_signals || 0; });
    return { n: rows.length, ok: ok.length, wrong: rows.length - ok.length - none, none: none, med: times.length ? times[Math.floor(times.length / 2)] : null, by: by, falseNo: falseNo };
  }
  var CSV_COLS = ['run', 'condition', 'pointing', 'hold_seconds', 'trial', 'target', 'chosen', 'correct', 'chosen_by', 'seconds', 'false_no_signals'];
  function toCsv(rows) {
    var q = function (v) { v = String(v === undefined ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [CSV_COLS.join(',')].concat(rows.map(function (r) { return CSV_COLS.map(function (c) { return q(r[c]); }).join(','); })).join('\n');
  }
  // Results screen on the start page: one line per test run, so runs can be compared side by side.
  function renderResults() {
    var rows = TestLog.get(), runs = {}, order = [];
    rows.forEach(function (r) { if (!runs[r.run]) { runs[r.run] = []; order.push(r.run); } runs[r.run].push(r); });
    $('#testCount').textContent = rows.length ? order.length + ' run' + (order.length > 1 ? 's' : '') + ', ' + rows.length + ' attempts saved' : 'No results yet';
    var html = '';
    if (order.length) {
      html = '<div class="tablewrap"><table><thead><tr><th>Run</th><th>Condition</th><th>Pointing</th><th>Correct</th><th>Wrong</th><th>No choice</th><th>False no</th><th>Typical time</th><th>Chosen by</th></tr></thead><tbody>' +
        order.slice().reverse().map(function (k) {
          var rr = runs[k], s = summarise(rr), by = Object.keys(s.by).map(function (h) { return s.by[h] + ' ' + h; }).join('; ');
          return '<tr><td>' + esc(k.slice(5, 16)) + '</td><td>' + esc(rr[0].condition) + '</td><td>' + esc(rr[0].pointing) + '</td><td><b>' + s.ok + '/' + s.n + '</b> (' + Math.round(100 * s.ok / s.n) + '%)</td><td>' +
                 s.wrong + '</td><td>' + s.none + '</td><td>' + s.falseNo + '</td><td>' + (s.med === null ? '' : s.med + ' s') + '</td><td>' + esc(by) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="btnrow" style="justify-content:flex-start"><button class="ghost" id="csvCopy">Copy as CSV</button><button class="ghost" id="csvSave">Download CSV</button><button class="ghost" id="logClear" style="color:var(--bad)">Clear results</button></div><p class="soft" id="logMsg" style="font-size:14px" aria-live="polite"></p>';
    }
    $('#results').innerHTML = html;
  }

  // The picture shown with an answer. Names a family has added get a simple person picture.
  function pic(text) {
    return window.TB_Picture(text) || (window.TB_Names.get().indexOf(text) >= 0 ? window.TB_PictureForName(text) : '');
  }

  function render() {
    var t = turn(), labels = null; // four corner labels: [text, small text], or null for an empty corner
    if (st.phase === 'guessing') labels = t.sets[st.set].map(function (o) { return [o[0], o[1] + '% sure']; }).concat([['None of these', '']]);
    else if (st.phase === 'test') labels = TEST_WORDS.map(function (w) { return [w, '']; });
    else if (st.phase === 'build') {
      var o3 = builder.options();
      labels = [0, 1, 2].map(function (i) { return o3[i] ? [o3[i].label, o3[i].act ? '' : 'word'] : null; }).concat([['More words', '']]);
    }
    if (labels && st.sndMatch && snd.an) [0, 1, 2].forEach(function (i) { // show which kind of sound each answer starts with
      if (!labels[i] || (st.phase === 'build' && builder.options()[i].act)) return;
      var w = keyWord(labels[i][0]);
      labels[i][1] = (st.phase === 'guessing' ? labels[i][1] + ' \u00b7 ' : '') + '\u201c' + w.slice(0, 2) + '\u2026\u201d ' + SOUND_NAME[kindOf(w)];
    });
    tg.forEach(function (el, i) {
      el.classList.remove('cal', 'on', 'look', 'hint'); el.style.setProperty('--p', 0);
      el.classList.toggle('none', i === 3 && st.phase === 'guessing');
      if (!labels || !labels[i]) { el.classList.add('off'); return; }
      el.classList.remove('off');
      el.querySelector('.t').textContent = labels[i][0];
      el.querySelector('.pic').textContent = pic(labels[i][0]);
      el.querySelector('.pct').textContent = labels[i][1];
    });
    var m = '';
    if (st.phase === 'reading') m = '<p class="prompt">Reading signals…</p>';
    else if (st.phase === 'guessing') {
      m = (st.ctx ? '<p class="context">' + esc(st.ctx) + '</p>' : '') +
          '<p class="prompt">' + (st.set > 0 ? 'More ideas. ' : '') + 'Did you mean…</p>' +
          '<p class="context">' + (st.cam && gaze.cents ? 'Look at the middle, then look at your answer and ' + yesList() + '.' : 'Tap your answer.') + '</p>';
    }
    else if (st.phase === 'build') {
      var sentence = builder.text();
      m = '<p class="context">Your sentence</p><p class="prompt">' + (sentence ? esc(sentence) : 'Choose a first word') + '</p>' +
          '<p class="context">' + (st.cam && gaze.cents ? 'Look at the middle, then look at a word and ' + yesList() + '.' : 'Tap a word.') + '</p>';
    }
    else if (st.phase === 'test') {
      m = '<p class="context">Test ' + (test.i + 1) + ' of ' + test.n + ' \u00b7 ' + esc(test.cond) + '</p><p class="prompt">Choose: <span aria-hidden="true">' + pic(TEST_WORDS[test.order[test.i]]) + '</span> <b>' + TEST_WORDS[test.order[test.i]] + '</b></p>' +
          '<p class="context">' + (st.cam && gaze.cents ? 'Look at the middle, then look at your answer and ' + yesList() + '.' : 'Tap it.') + '</p>';
    }
    else if (st.phase === 'testfb') {
      var r = test.last;
      m = '<p class="context">Test ' + r.trial + ' of ' + test.n + '</p><p class="prompt">' + (r.correct ? 'Correct' : r.chosen ? 'Chose ' + r.chosen + ', not ' + r.target : 'No choice in 15 seconds') + '</p>';
    }
    else if (st.phase === 'testdone') {
      var s = summarise(test.rows);
      m = '<p class="prompt">' + s.ok + ' of ' + s.n + ' correct</p><p class="context">' + esc(test.cond) + ' \u00b7 wrong ' + s.wrong + ' \u00b7 no choice ' + s.none +
          (s.med !== null ? ' \u00b7 typical time ' + s.med + ' s' : '') + (s.falseNo ? ' \u00b7 false \u201cno\u201d signals ' + s.falseNo : '') + '</p>' +
          '<p class="context">Saved on this device.</p><div class="btnrow"><button class="big" data-act="again">Run again</button><button class="ghost" data-act="results">See all results</button></div>';
    }
    else if (st.phase === 'spoken') m = '<p class="spoken"><small>Speaking aloud' + (st.cam ? ' \u00b7 chosen by ' + esc(st.how) : '') + '</small>' + (pic(st.last) ? '<span class="bigpic" aria-hidden="true">' + pic(st.last) + '</span>' : '') + esc(st.last) + '</p>';
    else if (st.phase === 'nomore') m = '<p class="context">No more scripted suggestions. You can build your own sentence instead.</p><div class="btnrow"><button class="big" data-act="build">Build my own sentence</button><button class="ghost" data-act="again">Try again</button></div>';
    else if (st.phase === 'done') m = '<p class="prompt">Scenario finished</p><div class="btnrow"><button class="big" data-act="again">Play again</button><button class="ghost" data-act="menu">Change scenario</button></div>';
    if (st.point === 'head') m = m.replace('Look at the middle, then look at', 'Face the middle, then point your nose at');
    var no = noList();
    if (st.cam && gaze.cents && no && st.phase === 'guessing') m += '<p class="context">For none of these, ' + no + '.</p>';
    if (st.note && performance.now() < st.noteUntil && (st.phase === 'guessing' || st.phase === 'build' || st.phase === 'nomore' || st.phase === 'test')) m = '<p class="msg">' + esc(st.note) + '</p>' + m;
    $('#mid').innerHTML = m;
    $('#said').innerHTML = st.phase === 'calib' ? '' : st.said.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
  }

  /* ---------- Gaze: features, calibration, classification, dwell ---------- */
  var NAMES = ['the middle', 'top left', 'top right', 'bottom left', 'bottom right'];
  var gaze = { cents: null, scale: null, f: null, cur: -1, acc: 0, armed: false, armTimer: null, off: [0, 0, 0, 0], dsum: [0, 0, 0, 0], dn: 0, pick: -1, pickT: 0, yesQuiet: 0, w: [1, 1, 1, 1], midMs: 0, midSum: [0, 0, 0, 0], midN: 0, recentredAt: -1e9 };
  var cal = { collecting: false, samples: [] };
  var landmarker = null, lastVT = -1, lastT = 0;

  function armGaze() {
    applyDrift();
    gaze.armed = false; gaze.cur = -1; gaze.acc = 0; gaze.pick = -1; gaze.yesQuiet = performance.now() + 800;
    audio.loudMs = 0; audio.quietUntil = performance.now() + 1000; // ignore the tail of the phone's own voice
    clearTimeout(gaze.armTimer);
    // Normally the child looks at the middle to begin. If that is never detected, arm anyway after a pause.
    gaze.armTimer = setTimeout(function () { gaze.armed = true; }, 4000);
  }

  // Turn one camera frame into four numbers: eye direction (left-right, up-down) and head turn (left-right, up-down).
  function feature(res) {
    if (!res || !res.faceLandmarks || !res.faceLandmarks.length || !res.faceBlendshapes || !res.faceBlendshapes.length) { face.now = null; return null; }
    var b = {}; res.faceBlendshapes[0].categories.forEach(function (c) { b[c.categoryName] = c.score; });
    var lm = res.faceLandmarks[0];
    face.now = { // how strongly each expression shows on this frame, from 0 to 1
      smile: ((b.mouthSmileLeft || 0) + (b.mouthSmileRight || 0)) / 2,
      brows: ((b.browInnerUp || 0) + ((b.browOuterUpLeft || 0) + (b.browOuterUpRight || 0)) / 2) / 2,
      mouth: b.jawOpen || 0,
      blink: ((b.eyeBlinkLeft || 0) + (b.eyeBlinkRight || 0)) / 2
    };
    var h = ((b.eyeLookOutLeft - b.eyeLookInLeft) + (b.eyeLookInRight - b.eyeLookOutRight)) / 2;
    var v = ((b.eyeLookUpLeft + b.eyeLookUpRight) - (b.eyeLookDownLeft + b.eyeLookDownRight)) / 2;
    var w = Math.abs(lm[454].x - lm[234].x) || 1;
    var yaw = (lm[1].x - (lm[234].x + lm[454].x) / 2) / w;
    // Head up-down: where the nose tip sits below the line between the outer eye corners.
    // It deliberately avoids the chin, which drops whenever the mouth opens to make a sound.
    var eyeGap = Math.hypot(lm[263].x - lm[33].x, lm[263].y - lm[33].y) || 1;
    var pitch = (lm[1].y - (lm[33].y + lm[263].y) / 2) / eyeGap;
    var f = [h, v, yaw, pitch];
    return f.every(isFinite) ? f : null;
  }

  // Nearest calibrated target. Returns 0 (middle) to 4, or -1 when it is not clear.
  // `gaze.off` is how far the person has drifted from where they sat during setup (see "Drift" below).
  function dists(f) {
    return gaze.cents.map(function (c) {
      var s = 0; for (var i = 0; i < 4; i++) { var x = gaze.w[i] * (f[i] - gaze.off[i] - c[i]) / gaze.scale[i]; s += x * x; } return s;
    });
  }
  // Which readings count: eyes (the first two numbers), head direction (the last two), or both.
  var POINT = { both: [1, 1, 1, 1], head: [0, 0, 1, 1], eyes: [1, 1, 0, 0] };
  function nearest(f) { var d = dists(f), best = 0; for (var k = 1; k < d.length; k++) if (d[k] < d[best]) best = k; return best; }
  function classify(f) {
    var d = dists(f);
    var best = 0, second = -1;
    for (var k = 1; k < d.length; k++) { if (d[k] < d[best]) { second = best; best = k; } else if (second < 0 || d[k] < d[second]) second = k; }
    if (d[best] > 2.5) return -1;
    if ((d[second] - d[best]) / (d[second] || 1) < 0.2) return -1;
    return best;
  }

  /* ---------- Drift: keep working when the person shifts position after setup ----------
     Setup records absolute numbers, so a small change of posture moves every reading the same way.
     We measure that shift whenever the person is probably looking at the middle, and subtract it. */
  function nudge(target, rate) { // move the offset part of the way towards `target` (a reading taken while looking at the middle)
    for (var i = 0; i < 4; i++) gaze.off[i] += rate * (target[i] - gaze.cents[0][i] - gaze.off[i]);
  }
  // While a message is being spoken or loaded, the person reads the middle of the screen. Use that as a free re-centre.
  function applyDrift() {
    if (gaze.cents && gaze.dn >= 10) {
      var mean = gaze.dsum.map(function (x) { return x / gaze.dn; }), d = dists(mean), best = 0;
      for (var k = 1; k < d.length; k++) if (d[k] < d[best]) best = k;
      if (best === 0) nudge(mean, 0.6); // only trust it if it still looks more like the middle than any corner
    }
    gaze.dsum = [0, 0, 0, 0]; gaze.dn = 0;
  }
  // Manual version: the "Re-centre" button. One second of looking at the middle replaces the offset outright.
  async function recentre() {
    if (!gaze.cents || cal.collecting) return;
    $('#status').textContent = 'Look at the middle of the screen';
    cal.samples = []; cal.collecting = true; await sleep(1200); cal.collecting = false;
    if (cal.samples.length < 6) { $('#status').textContent = 'No face found. Not re-centred.'; return; }
    var mean = [0, 0, 0, 0];
    cal.samples.forEach(function (s) { for (var i = 0; i < 4; i++) mean[i] += s[i] / cal.samples.length; });
    nudge(mean, 1); armGaze();
  }

  /* ---------- Head and face signals ----------
     "Yes" signals confirm the answer the child is looking at. "No" signals reject, take back, or undo.
     Each one is optional, because a movement that is deliberate for one child is involuntary for another. */

  // Detects a quick back-and-forth (a shake or a nod): three changes of direction inside 1.5 seconds.
  function makeOsc(size) {
    var s = { dir: 0, ext: null, turns: [], quietUntil: 0 };
    return function (value, now) {
      if (s.ext === null) { s.ext = value; return false; }
      var d = value - s.ext;
      if (s.dir === 0) { if (Math.abs(d) > size) { s.dir = d > 0 ? 1 : -1; s.ext = value; } return false; }
      if (d * s.dir > 0) { s.ext = value; return false; }             // still moving the same way: follow it
      if (Math.abs(d) < size) return false;                            // small wobble: ignore
      s.dir = -s.dir; s.ext = value; s.turns.push(now);                // the head has come back: one change of direction
      s.turns = s.turns.filter(function (t) { return now - t < 1500; });
      if (s.turns.length >= 3 && now > s.quietUntil) { s.turns = []; s.quietUntil = now + 1500; return true; }
      return false;
    };
  }
  var SHAKE_SIZE = 0.05, NOD_SIZE = 0.07;   // how big a head movement counts; raise these if they trigger too easily
  var shakeTick = makeOsc(SHAKE_SIZE), nodTick = makeOsc(NOD_SIZE);

  // Facial expressions. `base` is the child's resting face, measured during setup, so only a clear change counts.
  var face = { now: null, base: { smile: 0, brows: 0, mouth: 0 }, sum: { smile: 0, brows: 0, mouth: 0 }, n: 0, held: {}, fired: {} };
  var FACE_YES = { smile: ['a smile', 0.35], brows: ['raised eyebrows', 0.3], mouth: ['an open mouth', 0.35] }; // [label, change needed]
  function faceYes(dt) { // returns the label of an expression that has just been held for a quarter of a second, or ''
    var hit = '';
    if (!face.now) return hit;
    Object.keys(FACE_YES).forEach(function (k) {
      var on = st.sig[k] && face.now[k] > Math.min(0.85, face.base[k] + FACE_YES[k][1]);
      face.held[k] = on ? (face.held[k] || 0) + dt : 0;
      if (!on) face.fired[k] = false;
      if (on && face.held[k] >= 250 && !face.fired[k]) { face.fired[k] = true; hit = hit || FACE_YES[k][0]; }
    });
    return hit;
  }
  function eyesShut() { return !!face.now && face.now.blink > 0.6; }
  function longBlink(dt) { // eyes closed for about a second; ordinary blinks are far shorter
    var shut = st.sig.blink && eyesShut();
    face.held.blink = shut ? (face.held.blink || 0) + dt : 0;
    if (!shut) face.fired.blink = false;
    if (shut && face.held.blink >= 900 && !face.fired.blink) { face.fired.blink = true; return true; }
    return false;
  }

  function onNo(what) {
    var now = performance.now();
    if (st.phase === 'test') { // nobody asked for a "no" during a test, so count it as a false trigger
      test.falseNo++; st.note = what + ' seen. It was not asked for, so it is logged as a false trigger.'; st.noteUntil = now + 2500; render(); return;
    }
    if (st.phase === 'guessing') { st.note = what + ' seen: not these.'; st.noteUntil = now + 3500; select(3, what.toLowerCase()); }
    else if (st.phase === 'build' && builder.text()) { builder.undo(); st.note = what + ' seen: last word removed.'; st.noteUntil = now + 3500; armGaze(); render(); }
    else if (st.phase === 'spoken' && !st.fromBuild) { // "that is not what I meant": take the message back and ask again
      clearTimeout(st.timer); try { window.speechSynthesis.cancel(); } catch (e) {}
      st.said.pop(); st.note = what + ' seen: taken back. Choose again.'; st.noteUntil = now + 3500;
      st.phase = 'guessing'; armGaze(); render();
    }
  }

  function onFrame(f, dt, sound) {
    var now = performance.now();
    if (cal.collecting) {
      if (f) cal.samples.push(f);
      if (f && face.now && st.phase === 'calib') { face.sum.smile += face.now.smile; face.sum.brows += face.now.brows; face.sum.mouth += face.now.mouth; face.n++; }
      return;
    }
    if (st.phase === 'calib') return;
    // Read every signal on every frame so each detector keeps its own timing, then act on at most one.
    var shook = !!f && shakeTick(f[2], now), nodded = !!f && nodTick(f[3], now), expr = faceYes(dt), blinked = longBlink(dt);
    if (st.shake && shook) { onNo('Head shake'); return; }
    if (blinked) { onNo('Long blink'); return; }
    if ((st.phase !== 'guessing' && st.phase !== 'build' && st.phase !== 'test') || !gaze.cents) {
      if (f && gaze.cents && (st.phase === 'spoken' || st.phase === 'reading')) { for (var q = 0; q < 4; q++) gaze.dsum[q] += f[q]; gaze.dn++; }
      $('#status').textContent = f ? 'Face found' : 'No face found'; return;
    }
    var c = f && !eyesShut() ? classify(f) : -1; // closed eyes are not a look at anything
    // Re-centre without help: keep looking at the middle for about two and a half seconds.
    // It also counts when the app is unsure but the middle is still the closest match, which is what drift looks like.
    var onMiddle = !!f && !eyesShut() && (c === 0 || (c === -1 && nearest(f) === 0));
    if (onMiddle) {
      gaze.midMs += dt; gaze.midN++; for (var m = 0; m < 4; m++) gaze.midSum[m] += f[m];
      if (gaze.midMs >= 2500) {
        nudge(gaze.midSum.map(function (x) { return x / gaze.midN; }), 1);
        gaze.recentredAt = now; gaze.midMs = 0; gaze.midN = 0; gaze.midSum = [0, 0, 0, 0]; gaze.armed = true;
      }
    } else { gaze.midMs = 0; gaze.midN = 0; gaze.midSum = [0, 0, 0, 0]; }
    $('#cring').style.setProperty('--p', Math.min(1, gaze.midMs / 2500));
    // Making a sound or an expression moves the face, which can look like a glance at another answer.
    // While a yes signal is starting, keep the answer that was being looked at just before it began.
    var starting = audio.loudMs > 0 || Object.keys(FACE_YES).some(function (k) { return face.held[k] > 0; }) ||
                   (!!audio.an && !!face.now && face.now.mouth > face.base.mouth + 0.15);
    gaze.busyMs = starting ? (gaze.busyMs || 0) + dt : 0;
    var frozen = starting && gaze.busyMs < 1500 && gaze.cur > 0; // never freeze for long, or with nothing chosen
    if (frozen) { /* leave gaze.cur and gaze.acc as they were */ }
    else if (c === 0) { gaze.armed = true; gaze.cur = -1; gaze.acc = 0; nudge(f, 0.03); } // every look at the middle also corrects drift a little
    else if (c > 0 && gaze.armed) { if (c === gaze.cur) gaze.acc += dt; else { gaze.cur = c; gaze.acc = 0; } }
    else gaze.acc = Math.max(0, gaze.acc - dt * 1.5);
    var p = Math.min(1, gaze.acc / st.dwellMs);
    // Two weak signals together: a short look plus a "yes" signal chooses straight away, without waiting out the hold.
    // The look is remembered for a moment, because nodding or smiling can pull the eyes off the answer.
    if (gaze.armed && gaze.cur > 0 && gaze.acc >= 250) { gaze.pick = gaze.cur; gaze.pickT = now; }
    if (sound && st.sndMatch && snd.an && now > gaze.yesQuiet) {
      var kind = soundKind(now, snd.ring, audio.floor);
      $('#caminfo').textContent = 'Last sound: ' + (kind || 'unclear');
      if (soundMatch(kind, now)) return;
    }
    if (sound && !(gaze.pick > 0 && now - gaze.pickT < 1500)) $('#caminfo').textContent = 'Sound heard, but no answer was being held by gaze';
    var yes = sound ? 'a sound' : expr ? expr : (st.sig.nod && nodded) ? 'a nod' : '';
    if (yes && gaze.pick > 0 && now - gaze.pickT < 1500 && now > gaze.yesQuiet) {
      var chosen = gaze.pick - 1; gaze.armed = false; gaze.cur = -1; gaze.acc = 0; gaze.pick = -1;
      select(chosen, 'gaze and ' + yes); return;
    }
    tg.forEach(function (el, i) { var on = gaze.armed && i === gaze.cur - 1; el.classList.toggle('look', on); el.style.setProperty('--p', on ? p : 0); });
    $('#status').textContent = !f ? 'No face found' : now - gaze.recentredAt < 1500 ? 'Re-centred' : frozen ? 'Signal heard or seen. Keeping ' + NAMES[gaze.cur]
      : onMiddle && gaze.midMs > 600 ? 'On the middle. Keep looking to re-centre.' : c < 0 ? 'Not sure where you are ' + (st.point === 'head' ? 'pointing' : 'looking')
      : !gaze.armed ? 'Look at the middle to begin' : (st.point === 'head' ? 'Pointing at ' : 'Looking at ') + NAMES[c];
    if (p >= 1) { var i = gaze.cur - 1; gaze.armed = false; gaze.cur = -1; gaze.acc = 0; gaze.pick = -1; select(i, 'holding gaze'); }
  }

  function loop(now) {
    if (!st.cam) return;
    if (video.readyState >= 2 && video.currentTime !== lastVT) {
      lastVT = video.currentTime;
      var res = null; try { res = landmarker.detectForVideo(video, now); } catch (e) { res = null; }
      var raw = feature(res);
      if (!raw) gaze.f = null;
      else if (!gaze.f) gaze.f = raw;
      else gaze.f = gaze.f.map(function (x, i) { return x + 0.4 * (raw[i] - x); }); // smooth out jitter
      var dt = Math.min(200, now - (lastT || now)); lastT = now;
      onFrame(gaze.f, dt, soundTick(dt, now));
    }
    requestAnimationFrame(loop);
  }

  /* ---------- Sound as a second signal ----------
     Listens for loudness only. Any deliberate sound counts; no words are recognised and nothing is recorded. */
  var audio = { ctx: null, src: null, an: null, buf: null, floor: 0.01, loudMs: 0, quietUntil: 0 };
  function initAudio() { // must run inside a tap, or phones keep the audio engine asleep
    if (st.mic && audio.ctx && audio.ctx.state !== 'running') { try { audio.ctx.resume(); } catch (e) {} } // phones only allow this during a tap
    if (!st.mic || audio.ctx) return;
    try { audio.ctx = new (window.AudioContext || window.webkitAudioContext)(); audio.ctx.resume(); } catch (e) { st.mic = false; }
  }
  function hookAudio(stream) {
    audio.an = null; $('#meterRow').hidden = true;
    if (!st.mic || !audio.ctx || !stream.getAudioTracks().length) return;
    try {
      if (audio.src) audio.src.disconnect();
      audio.src = audio.ctx.createMediaStreamSource(stream);
      audio.an = audio.ctx.createAnalyser(); audio.an.fftSize = 1024; audio.buf = new Uint8Array(audio.an.fftSize);
      audio.src.connect(audio.an);
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      $('#meterRow').hidden = false;
    } catch (e) { audio.an = null; }
    startSoundKinds();
  }
  // Returns true while a deliberate sound is happening (clearly louder than the room for at least 100 ms).
  function soundTick(dt, now) {
    if (!audio.an) return false;
    audio.an.getByteTimeDomainData(audio.buf);
    var s = 0; for (var i = 0; i < audio.buf.length; i++) { var x = (audio.buf[i] - 128) / 128; s += x * x; }
    var rms = Math.sqrt(s / audio.buf.length), thr = Math.max(0.025, audio.floor * 3), loud = rms > thr;
    if (!loud) audio.floor += 0.02 * (rms - audio.floor); // follow the background noise slowly
    audio.loudMs = loud ? audio.loudMs + dt : 0;
    $('#meterTxt').textContent = audio.ctx.state !== 'running' ? 'Sound is paused. Tap the screen once.' : loud ? 'Sound heard' : 'Sound';
    var m = $('#meter'); m.style.width = Math.min(100, rms / thr * 50) + '%'; m.style.background = loud ? 'var(--sun)' : 'var(--primary)';
    return audio.loudMs >= 100 && now > audio.quietUntil;
  }

  /* ---------- What kind of sound was it? (experimental) ----------
     Sorts a sound into three rough kinds from its first tenth of a second:
       hiss  - mostly high-pitched noise, like S, SH, F, H, TH
       pop   - a short noisy burst and then a voice, like P, B, T, D, K, G
       hum   - a steady voice from the start: vowels, and W, M, N, L, R, Y
     It cannot tell a W from a vowel, or one vowel from another. */
  var snd = { an: null, td: null, fd: null, ring: [], timer: null };
  var SOUND_NAME = { hiss: 'hiss', pop: 'pop', hum: 'hum' };
  function startSoundKinds() {
    clearInterval(snd.timer); snd.an = null; snd.ring = [];
    if (!st.sndMatch || !audio.an || !audio.src) return;
    try {
      snd.an = audio.ctx.createAnalyser(); snd.an.fftSize = 512; snd.an.smoothingTimeConstant = 0;
      snd.td = new Uint8Array(512); snd.fd = new Float32Array(256);
      audio.src.connect(snd.an);
      snd.timer = setInterval(sampleSound, 10); // every hundredth of a second, so a short burst is not missed
    } catch (e) { snd.an = null; }
  }
  function sampleSound() {
    if (!snd.an) return;
    snd.an.getByteTimeDomainData(snd.td); snd.an.getFloatFrequencyData(snd.fd);
    var s = 0, z = 0, prev = 0;
    for (var i = 0; i < snd.td.length; i++) { var x = (snd.td[i] - 128) / 128; s += x * x; if (i && (x >= 0) !== (prev >= 0)) z++; prev = x; }
    var hz = audio.ctx.sampleRate / 512, hi = 0, tot = 0;
    for (var k = 2; k < snd.fd.length; k++) { var pw = Math.pow(10, snd.fd[k] / 10); if (isFinite(pw)) { tot += pw; if (k * hz > 3000) hi += pw; } }
    snd.ring.push({ t: performance.now(), rms: Math.sqrt(s / snd.td.length), zcr: z / snd.td.length, hf: tot ? hi / tot : 0 });
    if (snd.ring.length > 300) snd.ring.shift();
  }
  function soundKind(now, ring, floor) {
    var thr = Math.max(0.025, floor * 3) * 0.6, onset = -1, quiet = 0;
    for (var i = ring.length - 1; i >= 0 && now - ring[i].t < 800; i--) { // walk back to where this sound began
      if (ring[i].rms > thr) { onset = i; quiet = 0; } else if (++quiet >= 8) break;
    }
    var fr = onset < 0 ? [] : ring.slice(onset, onset + 14);
    if (fr.length < 6) return '';
    var mean = function (a, key) { var t = 0; a.forEach(function (o) { t += o[key]; }); return a.length ? t / a.length : 0; };
    var first = mean(fr.slice(0, 3), 'hf'), rest = mean(fr.slice(5), 'hf');
    if (mean(fr, 'hf') > 0.3 && mean(fr, 'zcr') > 0.1) return 'hiss';
    if (first > 0.2 && first > 2 * rest) return 'pop';
    return 'hum';
  }
  // The word in an answer that carries its meaning ("I'm thirsty" -> "thirsty"), and the kind of sound it starts with.
  var SKIP = " i i'm the a an some it was they were let's to my can we please of is so for with that this there's it's what why do you did have need ";
  function keyWord(text) {
    var words = text.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
    for (var i = 0; i < words.length; i++) if (SKIP.indexOf(' ' + words[i] + ' ') < 0) return words[i];
    return words[0] || '';
  }
  function kindOf(word) {
    var two = word.slice(0, 2), one = word.charAt(0);
    if (two === 'sh' || two === 'th' || two === 'ph') return 'hiss';
    if (two === 'ch') return 'pop';
    if (two === 'wh' || two === 'kn' || two === 'wr') return 'hum';
    if ('szfvhx'.indexOf(one) >= 0) return 'hiss';
    if ('pbtdkgcqj'.indexOf(one) >= 0) return 'pop';
    return 'hum';
  }
  function cardKinds() { // the sound kind of each of the three answers on screen, or null for an empty corner or a control
    if (st.phase === 'guessing') return turn().sets[st.set].map(function (o) { return kindOf(keyWord(o[0])); });
    if (st.phase === 'test') return TEST_WORDS.slice(0, 3).map(kindOf);
    if (st.phase === 'build') return [0, 1, 2].map(function (i) { var o = builder.options()[i]; return o && o.word ? kindOf(keyWord(o.word)) : null; });
    return [null, null, null];
  }
  // Combine the sound with the look. Returns true if it dealt with the sound, false to fall back to "any sound confirms".
  function soundMatch(kind, now) {
    if (!kind) return false;
    var cards = cardKinds(), looked = gaze.pick > 0 && now - gaze.pickT < 1500, p = gaze.pick - 1;
    var same = [0, 1, 2].filter(function (i) { return cards[i] === kind; });
    audio.loudMs = 0; audio.quietUntil = now + 700; // one decision per sound
    if (looked && (p === 3 || cards[p] === kind)) { // the sound fits the answer being looked at: strong evidence, so choose it
      gaze.armed = false; gaze.cur = -1; gaze.acc = 0; gaze.pick = -1;
      select(p, 'gaze and a ' + SOUND_NAME[kind] + ' sound'); return true;
    }
    if (same.length === 1) { // the sound points at exactly one answer, but the look does not agree: suggest it, never choose it
      var label = tg[same[0]].querySelector('.t').textContent;
      st.note = 'Heard a ' + SOUND_NAME[kind] + ' sound, like the start of “' + label + '”. Look at it and hold to choose.'; st.noteUntil = now + 4000;
      render(); tg[same[0]].classList.add('hint'); return true;
    }
    return false;
  }

  /* ---------- Choosing the camera ---------- */
  var camIds = [], camIdx = 0, SIZE = { width: { ideal: 640 }, height: { ideal: 480 } };
  async function openCam(video) {
    var v = Object.assign({}, SIZE, video);
    if (!st.mic) return navigator.mediaDevices.getUserMedia({ video: v, audio: false });
    // Camera and microphone are requested together: asking twice can make iPhones and iPads pause the first stream.
    // Noise suppression is off because it can filter out the non-speech sounds this app listens for.
    try { return await navigator.mediaDevices.getUserMedia({ video: v, audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) {
      if (!e || ['NotAllowedError', 'NotFoundError', 'NotReadableError'].indexOf(e.name) < 0) throw e;
      var s = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); // microphone refused: carry on with gaze only
      st.mic = false; return s;
    }
  }
  function stopCam(stream) { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); }

  // Ask for the front (selfie) camera. Some tablets hand back the rear one anyway, so check and correct.
  async function frontStream() {
    var stream;
    try { stream = await openCam({ facingMode: { exact: 'user' } }); }
    catch (e) { stream = await openCam({ facingMode: 'user' }); }
    var track = stream.getVideoTracks()[0], set = track.getSettings ? track.getSettings() : {};
    var cams = (await navigator.mediaDevices.enumerateDevices()).filter(function (d) { return d.kind === 'videoinput'; });
    if (set.facingMode === 'environment' || /back|rear|environment/i.test(track.label)) {
      var front = cams.filter(function (d) { return /front|user|facetime|selfie/i.test(d.label); })[0];
      if (front) { stopCam(stream); stream = await openCam({ deviceId: { exact: front.deviceId } }); set = stream.getVideoTracks()[0].getSettings(); }
    }
    camIds = cams.map(function (d) { return d.deviceId; });
    camIdx = Math.max(0, camIds.indexOf(set.deviceId));
    $('#swap').hidden = camIds.length < 2;
    return stream;
  }

  // Show which camera is in use and its picture size, to help when the preview looks wrong.
  function camInfo() {
    var t = video.srcObject && video.srcObject.getVideoTracks()[0];
    $('#caminfo').textContent = t ? (t.label || 'Camera') + ' \u00b7 ' + video.videoWidth + '\u00d7' + video.videoHeight + (t.muted ? ' \u00b7 paused by the device' : '') : '';
  }
  video.addEventListener('click', function () { var big = video.style.width !== '240px'; video.style.width = big ? '240px' : ''; video.style.height = big ? '180px' : ''; });

  // Manual override: step to the next camera on the device.
  async function switchCamera() {
    if (camIds.length < 2) return;
    camIdx = (camIdx + 1) % camIds.length;
    stopCam(video.srcObject);
    video.srcObject = await openCam({ deviceId: { exact: camIds[camIdx] } });
    await video.play(); camInfo(); hookAudio(video.srcObject);
    gaze.cents = null; gaze.f = null; // the old setup no longer matches this camera
  }

  async function startCamera() {
    if (st.cam) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the camera here. The page must be opened over https.');
    var stream = await frontStream();
    video.srcObject = stream; $('#camrow').hidden = false; await video.play(); camInfo(); hookAudio(stream);
    $('#status').textContent = 'Loading the face tracker';
    var mod = await import(MP + '/vision_bundle.mjs');
    var v = mod.FaceLandmarker ? mod : mod.default;
    var files = await v.FilesetResolver.forVisionTasks(MP + '/wasm');
    landmarker = await v.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true
    });
    st.cam = true; requestAnimationFrame(loop);
    return true;
  }

  // Setup: the person looks at the middle and each corner in turn while we record what that looks like for them.
  async function calibrate() {
    var run = ++st.run;
    clearTimeout(st.timer); st.phase = 'calib'; gaze.cents = null; render();
    tg.forEach(function (el) { el.classList.remove('off'); el.classList.add('cal'); el.querySelector('.pic').textContent = ''; el.querySelector('.t').textContent = ''; el.querySelector('.pct').textContent = ''; });
    var cents = [], spread = [0, 0, 0, 0], spreadN = 0;
    face.sum = { smile: 0, brows: 0, mouth: 0 }; face.n = 0; // also measure the resting face during setup
    for (var k = 0; k < 5; k++) {
      var tries = 0;
      while (true) {
        if (run !== st.run) return null;
        tg.forEach(function (el, i) { el.classList.toggle('on', i === k - 1); });
        $('#mid').innerHTML = '<p class="prompt">Setup ' + (k + 1) + ' of 5</p><p class="context">' + (st.point === 'head' ? 'Turn your head so your nose points at the yellow dot, and hold it there.' : 'Look at the yellow dot and keep looking.') + '</p>' + (k === 0 ? '<div class="cdot"></div>' : '');
        $('#status').textContent = 'Look at ' + NAMES[k];
        await sleep(1300);
        cal.samples = []; cal.collecting = true; await sleep(1500); cal.collecting = false;
        if (run !== st.run) return null;
        if (cal.samples.length >= 8) {
          var mean = [0, 0, 0, 0];
          cal.samples.forEach(function (s) { for (var i = 0; i < 4; i++) mean[i] += s[i] / cal.samples.length; });
          cal.samples.forEach(function (s) { for (var i = 0; i < 4; i++) spread[i] += (s[i] - mean[i]) * (s[i] - mean[i]); }); spreadN += cal.samples.length;
          cents[k] = mean; break;
        }
        if (++tries >= 3) return false;
        $('#mid').innerHTML = '<p class="prompt">I cannot see a face</p><p class="context">Check the light, move closer and keep the device still.</p>';
        await sleep(1800);
      }
    }
    tg.forEach(function (el) { el.classList.remove('cal', 'on'); });
    // Scale each of the four numbers by how much it varied between targets, so no one number dominates.
    // A reading that jittered a lot while the person held still is scaled down further, so a shaky reading
    // (often the eyes) counts for less and a steady one (often the head) counts for more.
    gaze.scale = [0, 1, 2, 3].map(function (i) {
      var vals = cents.map(function (c) { return c[i]; }), jitter = Math.sqrt(spread[i] / (spreadN || 1));
      return Math.max(Math.max.apply(null, vals) - Math.min.apply(null, vals), 5 * jitter, 0.03);
    });
    gaze.w = POINT[st.point] || POINT.both;
    if (face.n) face.base = { smile: face.sum.smile / face.n, brows: face.sum.brows / face.n, mouth: face.sum.mouth / face.n };
    gaze.cents = cents; gaze.off = [0, 0, 0, 0]; gaze.dsum = [0, 0, 0, 0]; gaze.dn = 0;
    return true;
  }

  /* ---------- Screens and buttons ---------- */
  function showApp(on) { $('#app').hidden = !on; $('#intro').hidden = on; }
  function introMsg(text) { var el = $('#introMsg'); el.hidden = !text; el.textContent = text || ''; }
  function renderIntro() {
    $('#scn').innerHTML = SCENARIOS.map(function (x, i) {
      return '<button data-scn="' + i + '" aria-pressed="' + (i === st.scn) + '"><b>' + esc(x.name) + '</b><span>' + esc(x.blurb) + '</span></button>';
    }).join('') + '<button data-scn="-1" aria-pressed="' + (st.scn < 0) + '"><b>Build my own sentence</b><span>Choose words one at a time to say anything.</span></button>' +
      '<button data-scn="-2" aria-pressed="' + (st.scn === -2) + '"><b>Test mode</b><span>Choose the answer the app names, several times in a row. Results are saved on this device.</span></button>';
    renderResults();
    $('#recal').hidden = !(st.cam && gaze.cents);
    $('#startCam').textContent = st.cam && gaze.cents ? 'Start (camera is set up)' : 'Start with camera';
  }

  async function begin(withCam, forceCal) {
    st.mic = withCam && $('#mic').checked; st.sndMatch = st.mic && $('#sndMatch').checked; initAudio();
    st.shake = $('#shake').checked;
    var pm = document.querySelector('input[name="point"]:checked'), newPoint = pm ? pm.value : 'both';
    if (newPoint !== st.point) { st.point = newPoint; forceCal = true; } // a different way of pointing needs a new setup
    st.sig = { smile: $('#sigSmile').checked, brows: $('#sigBrows').checked, mouth: $('#sigMouth').checked, nod: $('#sigNod').checked, blink: $('#sigBlink').checked };
    introMsg(''); speak(' ', true); // unlocks speech on phones, which need a tap first
    showApp(true); st.phase = 'reading'; st.said = []; render();
    if (withCam) {
      try {
        $('#mid').innerHTML = '<p class="prompt">Starting the camera…</p><p class="context">Allow camera access when asked. The first start downloads the face tracker and can take a moment.</p>';
        await startCamera();
        startSoundKinds(); // picks up a change to the sound-matching setting
        if (st.mic && !audio.an) { // the microphone was switched on after the camera had started: reopen with both
          stopCam(video.srcObject); var s2 = await frontStream();
          video.srcObject = s2; await video.play(); camInfo(); hookAudio(s2);
        }
        if (forceCal || !gaze.cents) {
          var ok = await calibrate();
          if (ok === null) return; // setup was restarted or the menu was opened
          if (!ok) { noFace(); return; }
        }
      } catch (e) {
        showApp(false); renderIntro();
        introMsg('The camera could not start: ' + (e && e.message ? e.message : 'unknown error') + ' You can still start without the camera.');
        return;
      }
    }
    startScenario();
  }

  function noFace() { showApp(false); renderIntro(); introMsg('Setup could not see a face clearly. Check the tips below and try again, or start without the camera.'); }
  $('#recentre').addEventListener('click', recentre);
  $('#swap').addEventListener('click', async function () {
    try {
      await switchCamera();
      var ok = await calibrate();
      if (ok) startScenario(); else if (ok === false) noFace();
    } catch (e) { $('#status').textContent = 'Could not switch camera'; }
  });
  /* ---------- Names (start screen) ---------- */
  function renderNames() {
    $('#nameList').innerHTML = window.TB_Names.get().map(function (n, i) {
      return '<li>' + esc(n) + '<button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(n) + '">\u00d7</button></li>';
    }).join('');
  }
  $('#nameForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('#nameInput'), name = input.value.trim().replace(/\s+/g, ' '), list = window.TB_Names.get();
    var dup = list.some(function (x) { return x.toLowerCase() === name.toLowerCase(); });
    if (name && !dup && list.length < 12) { list.push(name); window.TB_Names.set(list); }
    input.value = ''; renderNames();
  });
  $('#nameList').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-rm]'); if (!b) return;
    var list = window.TB_Names.get(); list.splice(+b.dataset.rm, 1); window.TB_Names.set(list); renderNames();
  });

  $('#results').addEventListener('click', function (e) {
    var id = e.target.id, rows = TestLog.get(), msg = $('#logMsg');
    if (id === 'csvCopy') {
      try { navigator.clipboard.writeText(toCsv(rows)).then(function () { msg.textContent = 'Copied. Paste it into a spreadsheet.'; }, function () { msg.textContent = 'Copying was blocked. Use Download CSV.'; }); }
      catch (err) { msg.textContent = 'Copying was blocked. Use Download CSV.'; }
    } else if (id === 'csvSave') {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' })); a.download = 'talkbridge-test-results.csv';
      document.body.appendChild(a); a.click(); a.remove(); msg.textContent = 'Saved as talkbridge-test-results.csv.';
    } else if (id === 'logClear') {
      if (e.target.dataset.sure) { TestLog.set([]); renderResults(); }
      else { e.target.dataset.sure = '1'; e.target.textContent = 'Tap again to delete all results'; }
    }
  });
  document.addEventListener('pointerdown', function () { if (audio.ctx && audio.ctx.state === 'suspended') { try { audio.ctx.resume(); } catch (e) {} } });

  $('#scn').addEventListener('click', function (e) { var b = e.target.closest('button[data-scn]'); if (b) { st.scn = +b.dataset.scn; renderIntro(); } });
  $('#dwell').addEventListener('input', function () { st.dwellMs = +this.value * 1000; $('#dwellOut').textContent = (+this.value).toFixed(1) + ' s'; });
  $('#startCam').addEventListener('click', function () { begin(true, false); });
  $('#recal').addEventListener('click', function () { begin(true, true); });
  $('#startTap').addEventListener('click', function () { begin(false, false); });
  $('#menu').addEventListener('click', function () { st.run++; clearTimeout(st.timer); st.phase = 'idle'; showApp(false); renderIntro(); });
  tg.forEach(function (el) { el.addEventListener('click', function () { select(+el.dataset.i, 'tap'); }); });
  $('#mid').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    if (b.dataset.act === 'again') startScenario(); else if (b.dataset.act === 'build') startBuild();
    else { $('#menu').click(); if (b.dataset.act === 'results') $('#testCard').scrollIntoView(); }
  });

  renderIntro(); renderNames();
})();
