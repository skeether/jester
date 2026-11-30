/* ORBIT RUSH - plain ES5, no dependencies (written for very old Android browsers) */
(function () {
  'use strict';

  var KEY = 'orbit_rush_v1';
  var TAU = Math.PI * 2;
  var HALF = Math.PI / 2;

  /* ------------------------------------------------------------ helpers */
  function $(id) { return document.getElementById(id); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function nowMs() {
    return (window.performance && window.performance.now) ? window.performance.now() : new Date().getTime();
  }
  var rafFn = window.requestAnimationFrame || window.webkitRequestAnimationFrame ||
              window.mozRequestAnimationFrame || null;
  function nextFrame(cb) {
    if (rafFn) { rafFn.call(window, cb); } else { window.setTimeout(cb, 16); }
  }
  function dayIndex() {
    var d = new Date();
    return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  }

  /* ------------------------------------------------------------ data */
  var SKINS = [
    { name: 'Teal',  color: '#1f9e89', cost: 0 },
    { name: 'Sky',   color: '#3d7fd1', cost: 100 },
    { name: 'Plum',  color: '#8a4f9e', cost: 200 },
    { name: 'Leaf',  color: '#6aa84f', cost: 350 },
    { name: 'Slate', color: '#5a5f73', cost: 600 },
    { name: 'Blush', color: '#e08fa6', cost: 1000 }
  ];
  var SHIELD_COST = [80, 220, 500];
  var BOOST_COST = [60, 180, 450];
  var INK = '#22201f', PAPER = '#f1e8d6', CORAL = '#e4572e', SUN = '#f2b705', TEAL = '#1f9e89';
  var ACCENTS = ['#22201f', '#1f9e89', '#d99a00', '#e4572e', '#b0306a'];
  var SERIF = 'Georgia, "Droid Serif", "Times New Roman", serif';
  function fontOf(px, extra) { return (extra ? extra + ' ' : '') + px + 'px ' + SERIF; }

  var MISSION_TYPES = [
    { t: 'gems',  label: 'collect {n} gems today', targets: [12, 25, 40] },
    { t: 'score', label: 'score {n} in a single run', targets: [120, 220, 350] },
    { t: 'runs',  label: 'play {n} runs today',     targets: [4, 7, 10] }
  ];
  var M_REWARD = [25, 45, 70];

  /* ------------------------------------------------------------ save */
  function defaults() {
    return {
      coins: 0, best: 0, xp: 0, level: 1, runs: 0, totalGems: 0,
      skin: 0, owned: [1, 0, 0, 0, 0, 0], shield: 0, boost: 0, sound: 1,
      lastDay: -1, streak: 0,
      m: { day: -1, gems: 0, score: 0, runs: 0, done: [0, 0, 0] }
    };
  }

  function loadSave() {
    var s = defaults(), raw = null, o = null, k, d;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw) {
      try { o = JSON.parse(raw); } catch (e2) { o = null; }
      if (o && typeof o === 'object') {
        for (k in s) {
          if (s.hasOwnProperty(k) && o.hasOwnProperty(k) && typeof o[k] === typeof s[k] && o[k] !== null) {
            s[k] = o[k];
          }
        }
      }
    }
    d = defaults();
    if (!(s.owned instanceof Array) || s.owned.length !== SKINS.length) { s.owned = d.owned; }
    s.owned[0] = 1;
    if (!s.m || typeof s.m.day !== 'number' || !(s.m.done instanceof Array) || s.m.done.length !== 3) { s.m = d.m; }
    if (typeof s.m.gems !== 'number') { s.m.gems = 0; }
    if (typeof s.m.score !== 'number') { s.m.score = 0; }
    if (typeof s.m.runs !== 'number') { s.m.runs = 0; }
    if (typeof s.skin !== 'number' || s.skin < 0 || s.skin >= SKINS.length || !s.owned[s.skin]) { s.skin = 0; }
    s.shield = clamp(Math.floor(s.shield) || 0, 0, 3);
    s.boost = clamp(Math.floor(s.boost) || 0, 0, 3);
    if (s.level < 1) { s.level = 1; }
    return s;
  }

  var save = loadSave();

  function persist() {
    try { window.localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------ missions / levels */
  function xpNeed(l) { return 120 + 60 * (l - 1); }

  function missionTier(day, i) { return (day + i * 2) % 3; }
  function missionTarget(i) { return MISSION_TYPES[i].targets[missionTier(save.m.day, i)]; }
  function missionReward(i) { return M_REWARD[missionTier(save.m.day, i)]; }
  function missionProg(i) {
    var t = MISSION_TYPES[i].t;
    if (t === 'gems') { return save.m.gems; }
    if (t === 'score') { return save.m.score; }
    return save.m.runs;
  }
  function missionLabel(i) { return MISSION_TYPES[i].label.replace('{n}', String(missionTarget(i))); }

  function ensureDay() {
    var d = dayIndex();
    if (save.m.day !== d) {
      save.m = { day: d, gems: 0, score: 0, runs: 0, done: [0, 0, 0] };
    }
  }

  function updateMissions(score, gems) {
    var done = [], i;
    ensureDay();
    save.m.gems += gems;
    if (score > save.m.score) { save.m.score = score; }
    save.m.runs += 1;
    for (i = 0; i < 3; i++) {
      if (!save.m.done[i] && missionProg(i) >= missionTarget(i)) {
        save.m.done[i] = 1;
        save.coins += missionReward(i);
        done.push({ label: missionLabel(i), reward: missionReward(i) });
      }
    }
    return done;
  }

  /* daily login reward */
  var dailyPending = false, dailyReward = 0, dailyStreak = 0;
  function checkDaily() {
    var d = dayIndex();
    if (save.lastDay === d) { dailyPending = false; return; }
    dailyStreak = (save.lastDay === d - 1) ? save.streak + 1 : 1;
    dailyReward = 15 + 10 * Math.min(dailyStreak, 7);
    dailyPending = true;
  }

  /* ------------------------------------------------------------ audio */
  var ac = null;
  function getAudio() {
    if (ac) { return ac; }
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (C) { ac = new C(); }
    } catch (e) { ac = null; }
    return ac;
  }
  function beep(freq, dur, type, vol, freq2) {
    var a, o, g, t;
    if (!save.sound) { return; }
    a = getAudio();
    if (!a) { return; }
    try {
      if (a.state === 'suspended' && a.resume) { a.resume(); }
      t = a.currentTime;
      o = a.createOscillator();
      g = a.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (freq2) { o.frequency.exponentialRampToValueAtTime(freq2, t + dur); }
      g.gain.setValueAtTime(vol || 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(a.destination);
      if (o.start) { o.start(t); } else if (o.noteOn) { o.noteOn(t); }
      if (o.stop) { o.stop(t + dur + 0.02); } else if (o.noteOff) { o.noteOff(t + dur + 0.02); }
    } catch (e) { /* ignore */ }
  }
  function vibrate(ms) {
    try { if (save.sound && navigator.vibrate) { navigator.vibrate(ms); } } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------ canvas / layout */
  var canvas = $('c');
  var ctx = canvas.getContext('2d');
  var W = 320, H = 480, dpr = 1, CX = 160, CY = 240, R0 = 90, R1 = 140, U = 1, OW = 20, PR = 9;

  function resize() {
    var w = window.innerWidth || document.documentElement.clientWidth || 320;
    var h = window.innerHeight || document.documentElement.clientHeight || 480;
    var base;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = w; H = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    base = Math.min(W * 0.5, H * 0.34);
    U = base / 180;
    CX = W / 2;
    CY = H * 0.5;
    R0 = base * 0.52;
    R1 = base * 0.86;
    OW = base * 0.12;
    PR = base * 0.055;
  }
  function ringR(i) { return i ? R1 : R0; }

  var stars = [];
  (function () {
    var i;
    for (i = 0; i < 45; i++) {
      stars.push({ x: Math.random(), y: Math.random(), s: Math.random() * TAU, r: Math.random() < 0.2 ? 2 : 1 });
    }
  })();

  /* ------------------------------------------------------------ game state */
  function newRun(state) {
    return {
      state: state,      // menu | play | paused | dead
      t: 0, trav: 0, prevTrav: 0, speed: 2.4, look: 3,
      ring: 0, rad: ringR(0),
      score: 0, gemPts: 0, gems: 0, streak: 0, mult: 1,
      shield: 0, inv: 0, shake: 0, deadT: 0,
      obs: [], gemList: [], pops: [], parts: [],
      lastEnd: 0, lastRing: 0, next: null,
      bestAtStart: 0, newBestShown: 0
    };
  }
  var G = newRun('menu');
  var bgT = 0;
  var result = null;

  function currentScore() { return Math.floor(G.trav * 2) + G.gemPts; }

  function burst(x, y, color, n) {
    var i, a, s;
    for (i = 0; i < n; i++) {
      if (G.parts.length > 140) { G.parts.shift(); }
      a = Math.random() * TAU;
      s = rnd(40, 200) * U;
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.35, 0.75), c: color });
    }
  }

  function startRun() {
    var keepParts = G.parts;
    ensureDay();
    G = newRun('play');
    G.parts = keepParts;
    G.shield = save.shield;
    G.bestAtStart = save.best;
    G.lastEnd = G.trav + G.speed * 0.8;
    G.look = Math.min(G.speed * 0.95 + 0.4, 4.6);
    showOnly(null);
  }

  function genNext() {
    var gapT = Math.max(0.42, rnd(0.62, 1.0) - Math.min(0.2, G.t * 0.004));
    G.next = {
      gapT: gapT,
      lenT: rnd(0.14, 0.3),
      ring: Math.random() < 0.5 ? 0 : 1,
      gems: Math.random() < 0.75 ? (Math.random() < 0.4 ? 3 : 1) : 0,
      gemRing: Math.random() < 0.65 ? 1 - G.lastRing : G.lastRing
    };
  }

  function spawnLoop() {
    var guard = 0, gap, start, len, n, center, k;
    while (guard < 20) {
      guard++;
      if (!G.next) { genNext(); }
      gap = G.next.gapT * G.speed;
      start = G.lastEnd + gap;
      if (start >= G.trav + G.look) { break; }
      len = G.next.lenT * G.speed;
      G.obs.push({ pos: start, len: len, ring: G.next.ring });
      n = G.next.gems;
      if (n > 0) {
        center = G.lastEnd + gap * 0.5;
        for (k = 0; k < n; k++) {
          G.gemList.push({ pos: center + (k - (n - 1) / 2) * 0.28, ring: G.next.gemRing, done: false });
        }
      }
      G.lastEnd = start + len;
      G.lastRing = G.next.ring;
      G.next = null;
    }
  }

  function gemXY(g) {
    var a = HALF + (g.pos - G.trav);
    var r = ringR(g.ring);
    return { x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r };
  }

  function collectGem(g) {
    var pts, p, accent;
    g.done = true;
    G.streak += 1;
    G.mult = Math.min(5, 1 + Math.floor(G.streak / 4));
    pts = 10 * G.mult;
    G.gemPts += pts;
    G.gems += 1;
    p = gemXY(g);
    accent = ACCENTS[G.mult - 1];
    burst(p.x, p.y, SUN, 8);
    G.pops.push({ x: p.x, y: p.y - 10 * U, txt: '+' + pts, life: 0.7, c: accent });
    beep(520 + Math.min(G.streak, 16) * 40, 0.12, 'triangle', 0.09);
  }

  function die() {
    var px = CX, py = CY + G.rad;
    G.state = 'dead';
    G.deadT = 0.7;
    G.shake = 1;
    burst(px, py, SKINS[save.skin].color, 36);
    burst(px, py, INK, 10);
    beep(220, 0.35, 'sawtooth', 0.12, 50);
    vibrate(40);
    finishRun();
  }

  function hitObstacle(o, idx) {
    var px = CX, py = CY + G.rad;
    if (G.inv > 0) { return false; }
    if (G.shield > 0) {
      G.shield -= 1;
      G.inv = 0.9;
      G.shake = 0.6;
      G.obs.splice(idx, 1);
      burst(px, py, TEAL, 22);
      beep(300, 0.25, 'square', 0.08, 120);
      vibrate(20);
      return false;
    }
    die();
    return true;
  }

  function stepPlay(dt) {
    var i, o, g, a0, a1, keep;
    G.t += dt;
    G.speed = 2.4 + Math.min(2.2, G.t * 0.03);
    G.look = Math.min(G.speed * 0.95 + 0.4, 4.6);
    G.prevTrav = G.trav;
    G.trav += G.speed * dt;
    if (G.inv > 0) { G.inv -= dt; }
    spawnLoop();

    /* obstacles */
    a0 = G.prevTrav - 0.045;
    a1 = G.trav + 0.045;
    for (i = G.obs.length - 1; i >= 0; i--) {
      o = G.obs[i];
      if (o.ring === G.ring && o.pos < a1 && o.pos + o.len > a0) {
        if (hitObstacle(o, i)) { return; }
      }
    }

    /* gems */
    for (i = 0; i < G.gemList.length; i++) {
      g = G.gemList[i];
      if (g.done) { continue; }
      if (g.ring === G.ring && g.pos >= G.prevTrav - 0.12 && g.pos <= G.trav + 0.12) {
        collectGem(g);
      } else if (g.pos < G.trav - 0.15) {
        g.done = true;
        G.streak = 0;
        G.mult = 1;
      }
    }

    /* cleanup */
    keep = [];
    for (i = 0; i < G.obs.length; i++) {
      if (G.obs[i].pos + G.obs[i].len > G.trav - 0.6) { keep.push(G.obs[i]); }
    }
    G.obs = keep;
    keep = [];
    for (i = 0; i < G.gemList.length; i++) {
      if (G.gemList[i].pos > G.trav - 0.5) { keep.push(G.gemList[i]); }
    }
    G.gemList = keep;

    G.score = currentScore();
  }

  function updateFx(dt) {
    var i, p, keep;
    keep = [];
    for (i = 0; i < G.parts.length; i++) {
      p = G.parts[i];
      p.life -= dt;
      if (p.life > 0) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        keep.push(p);
      }
    }
    G.parts = keep;
    keep = [];
    for (i = 0; i < G.pops.length; i++) {
      p = G.pops[i];
      p.life -= dt;
      p.y -= 30 * U * dt;
      if (p.life > 0) { keep.push(p); }
    }
    G.pops = keep;
    if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt * 2.2); }
  }

  function update(dt) {
    bgT += dt;
    G.rad += (ringR(G.ring) - G.rad) * Math.min(1, dt * 20);
    updateFx(dt);
    if (G.state === 'play') {
      stepPlay(dt);
    } else if (G.state === 'menu') {
      G.trav += 1.0 * dt;
    } else if (G.state === 'dead') {
      G.deadT -= dt;
      if (G.deadT <= 0) {
        G.state = 'over';
        showOver();
      }
    }
  }

  /* ------------------------------------------------------------ input */
  function onTap() {
    if (G.state === 'play') {
      G.ring = G.ring ? 0 : 1;
      beep(G.ring ? 660 : 440, 0.05, 'sine', 0.05);
    } else if (G.state === 'paused') {
      G.state = 'play';
      G.inv = Math.max(G.inv, 0.5);
    }
  }

  var lastTouchAt = -10000;
  canvas.addEventListener('touchstart', function (e) {
    if (e.preventDefault) { e.preventDefault(); }
    lastTouchAt = nowMs();
    onTap();
  }, false);
  canvas.addEventListener('touchmove', function (e) {
    if (e.preventDefault) { e.preventDefault(); }
  }, false);
  canvas.addEventListener('mousedown', function (e) {
    if (nowMs() - lastTouchAt < 800) { return; }
    if (e.preventDefault) { e.preventDefault(); }
    onTap();
  }, false);
  window.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (k === 32 || k === 38 || k === 40 || k === 13) {
      if (e.preventDefault) { e.preventDefault(); }
      onTap();
    }
  }, false);

  function pauseIfPlaying() {
    if (G.state === 'play') { G.state = 'paused'; }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || document.webkitHidden) { pauseIfPlaying(); }
  }, false);
  window.addEventListener('blur', pauseIfPlaying, false);
  window.addEventListener('resize', resize, false);
  window.addEventListener('orientationchange', function () {
    resize();
    window.setTimeout(resize, 250);
  }, false);

  /* ------------------------------------------------------------ run end / UI */
  var OVS = ['menu', 'over', 'shop', 'miss', 'daily'];
  function showOnly(id) {
    var i, e;
    for (i = 0; i < OVS.length; i++) {
      e = $(OVS[i]);
      e.style.display = (OVS[i] === id) ? 'block' : 'none';
    }
  }

  function setBar(el, frac) {
    el.style.width = Math.round(clamp(frac, 0, 1) * 100) + '%';
  }

  function missionsDoneCount() {
    var n = 0, i;
    for (i = 0; i < 3; i++) { if (save.m.done[i]) { n++; } }
    return n;
  }

  function refreshMenu() {
    ensureDay();
    $('mBest').innerHTML = String(save.best);
    $('mCoins').innerHTML = String(save.coins);
    $('mLevel').innerHTML = String(save.level);
    setBar($('mXp'), save.xp / xpNeed(save.level));
    $('mMiss').innerHTML = 'daily missions: ' + missionsDoneCount() + ' of 3 done';
    $('sndBtn').innerHTML = 'sound: ' + (save.sound ? 'on' : 'off');
  }

  function finishRun() {
    var score = currentScore();
    var coinsEarned = G.gems * (1 + save.boost);
    var prevBest = save.best;
    var newBest = score > prevBest;
    var levelUps = 0, levelCoins = 0, done;

    G.score = score;
    save.coins += coinsEarned;
    save.totalGems += G.gems;
    save.runs += 1;
    if (newBest) { save.best = score; }

    save.xp += score;
    while (save.xp >= xpNeed(save.level)) {
      save.xp -= xpNeed(save.level);
      save.level += 1;
      levelUps += 1;
      levelCoins += 20 + 5 * save.level;
    }
    save.coins += levelCoins;
    done = updateMissions(score, G.gems);
    persist();

    result = {
      score: score, gems: G.gems, coins: coinsEarned, prevBest: prevBest,
      newBest: newBest, levelUps: levelUps, levelCoins: levelCoins, missions: done
    };
  }

  function showOver() {
    var r = result, msg, html = '', i, diff;
    if (!r) { return; }
    $('oScore').innerHTML = String(r.score);
    if (r.newBest && r.prevBest > 0) {
      msg = 'new best!';
    } else if (r.newBest) {
      msg = 'first score on the board';
    } else {
      diff = r.prevBest - r.score;
      if (diff <= Math.max(15, Math.round(r.prevBest * 0.2))) {
        msg = 'so close, just ' + diff + ' short of your best';
      } else {
        msg = 'your best is ' + r.prevBest + '. go get it.';
      }
    }
    $('oMsg').innerHTML = msg;
    $('oBest').innerHTML = String(save.best);
    $('oGems').innerHTML = String(r.gems);
    $('oCoins').innerHTML = String(r.coins);
    $('oLvl').innerHTML = String(save.level);
    $('oXpTxt').innerHTML = save.xp + ' / ' + xpNeed(save.level) + ' xp';
    setBar($('oXp'), save.xp / xpNeed(save.level));
    if (r.levelUps > 0) {
      html += '<div class="mis">level up, you are on level ' + save.level + ' (+' + r.levelCoins + ' coins)</div>';
    }
    for (i = 0; i < r.missions.length; i++) {
      html += '<div class="mis">mission done: ' + r.missions[i].label + ' (+' + r.missions[i].reward + ' coins)</div>';
    }
    $('oMis').innerHTML = html;
    if (r.newBest || r.levelUps > 0) { beep(660, 0.12, 'triangle', 0.08); }
    showOnly('over');
  }

  /* shop */
  var shopFrom = 'menu';
  function renderShop() {
    var html = '', i, s, cost, lvl, label, cls;
    $('sCoins').innerHTML = String(save.coins);

    html += '<div class="hd">upgrades</div>';

    lvl = save.shield;
    html += '<div class="item"><div class="r">';
    if (lvl >= 3) {
      html += '<button type="button" class="buy eq">maxed</button>';
    } else {
      cost = SHIELD_COST[lvl];
      html += '<button type="button" class="buy' + (save.coins >= cost ? '' : ' off') + '" data-act="shield">buy ' + cost + '</button>';
    }
    html += '</div><div class="nm">Starting shield (' + lvl + '/3)</div><div class="ds">You begin every run with ' + lvl + ' shield(s). Each one soaks up a hit.</div></div>';

    lvl = save.boost;
    html += '<div class="item"><div class="r">';
    if (lvl >= 3) {
      html += '<button type="button" class="buy eq">maxed</button>';
    } else {
      cost = BOOST_COST[lvl];
      html += '<button type="button" class="buy' + (save.coins >= cost ? '' : ' off') + '" data-act="boost">buy ' + cost + '</button>';
    }
    html += '</div><div class="nm">Deep pockets (' + lvl + '/3)</div><div class="ds">Every gem is worth ' + (1 + lvl) + ' coin(s).</div></div>';

    html += '<div class="hd">colours</div>';
    for (i = 0; i < SKINS.length; i++) {
      s = SKINS[i];
      if (save.owned[i]) {
        if (save.skin === i) { label = 'using'; cls = 'buy eq'; } else { label = 'use'; cls = 'buy'; }
      } else {
        label = 'buy ' + s.cost;
        cls = 'buy' + (save.coins >= s.cost ? '' : ' off');
      }
      html += '<div class="item"><div class="r"><button type="button" class="' + cls + '" data-act="skin" data-i="' + i + '">' + label + '</button></div>' +
              '<div class="nm"><span class="sw" style="background:' + s.color + '"></span>' + s.name + '</div></div>';
    }
    $('shopList').innerHTML = html;
  }

  $('shopList').addEventListener('click', function (e) {
    var t = e.target || e.srcElement;
    var act = (t && t.getAttribute) ? t.getAttribute('data-act') : null;
    var i, s, cost;
    if (!act) { return; }
    if (act === 'skin') {
      i = parseInt(t.getAttribute('data-i'), 10);
      if (isNaN(i) || i < 0 || i >= SKINS.length) { return; }
      s = SKINS[i];
      if (save.owned[i]) {
        save.skin = i;
      } else if (save.coins >= s.cost) {
        save.coins -= s.cost;
        save.owned[i] = 1;
        save.skin = i;
        beep(700, 0.15, 'triangle', 0.09);
      } else { return; }
    } else if (act === 'shield') {
      if (save.shield >= 3) { return; }
      cost = SHIELD_COST[save.shield];
      if (save.coins < cost) { return; }
      save.coins -= cost;
      save.shield += 1;
      beep(700, 0.15, 'triangle', 0.09);
    } else if (act === 'boost') {
      if (save.boost >= 3) { return; }
      cost = BOOST_COST[save.boost];
      if (save.coins < cost) { return; }
      save.coins -= cost;
      save.boost += 1;
      beep(700, 0.15, 'triangle', 0.09);
    }
    persist();
    renderShop();
    refreshMenu();
  }, false);

  /* missions screen */
  function renderMissions() {
    var html = '', i, prog, tgt, done;
    ensureDay();
    for (i = 0; i < 3; i++) {
      prog = Math.min(missionProg(i), missionTarget(i));
      tgt = missionTarget(i);
      done = save.m.done[i];
      html += '<div class="item"><div class="r"><button type="button" class="buy ' + (done ? 'eq' : 'off') + '">' +
              (done ? 'done' : '+' + missionReward(i)) + '</button></div>' +
              '<div class="nm">' + missionLabel(i) + '</div>' +
              '<div class="ds">' + prog + ' / ' + tgt + '</div></div>';
    }
    $('missList').innerHTML = html;
    $('streakInfo').innerHTML = 'You have shown up ' + Math.max(1, save.streak) + ' day(s) in a row. Come back tomorrow, the reward gets bigger.';
  }

  /* daily popup */
  function renderDaily() {
    var nextReward = 15 + 10 * Math.min(dailyStreak + 1, 7);
    $('dStreak').innerHTML = 'day ' + dailyStreak;
    $('dText').innerHTML = '+' + dailyReward + ' coins<br><span class="soft">come back tomorrow for +' + nextReward + '</span>';
  }

  function click(id, fn) { $(id).addEventListener('click', fn, false); }

  click('playBtn', function () { beep(500, 0.1, 'triangle', 0.08); startRun(); });
  click('againBtn', function () { beep(500, 0.1, 'triangle', 0.08); startRun(); });
  click('shopBtn', function () { shopFrom = 'menu'; renderShop(); showOnly('shop'); });
  click('oShopBtn', function () { shopFrom = 'over'; renderShop(); showOnly('shop'); });
  click('shopBack', function () {
    refreshMenu();
    if (shopFrom === 'over' && result) { showOnly('over'); } else { showOnly('menu'); }
  });
  click('missBtn', function () { renderMissions(); showOnly('miss'); });
  click('missBack', function () { refreshMenu(); showOnly('menu'); });
  click('oMenuBtn', function () { G = newRun('menu'); refreshMenu(); showOnly('menu'); });
  click('sndBtn', function () {
    save.sound = save.sound ? 0 : 1;
    persist();
    refreshMenu();
    beep(600, 0.08, 'triangle', 0.08);
  });
  click('claimBtn', function () {
    save.coins += dailyReward;
    save.lastDay = dayIndex();
    save.streak = dailyStreak;
    dailyPending = false;
    persist();
    beep(700, 0.15, 'triangle', 0.09);
    refreshMenu();
    showOnly('menu');
  });

  /* ------------------------------------------------------------ drawing */
  function draw() {
    var i, o, g, a, ahead, alpha, p, x, y, r, d, sx = 0, sy = 0, accent, skin, k, gs, fs, frac;
    var playing = (G.state === 'play' || G.state === 'paused' || G.state === 'dead' || G.state === 'over');

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);

    /* paper grain */
    ctx.fillStyle = INK;
    for (i = 0; i < stars.length; i++) {
      ctx.globalAlpha = 0.04 + 0.04 * stars[i].r;
      ctx.fillRect(stars[i].x * W, stars[i].y * H, stars[i].r + 1, stars[i].r + 1);
    }
    ctx.globalAlpha = 1;

    if (G.shake > 0) {
      sx = (Math.random() - 0.5) * G.shake * 14;
      sy = (Math.random() - 0.5) * G.shake * 14;
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.lineJoin = 'round';

    accent = ACCENTS[G.mult - 1] || ACCENTS[0];
    skin = SKINS[save.skin].color;

    /* ring tracks: dashed when idle, solid under the player */
    for (i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(CX, CY, ringR(i), 0, TAU, false);
      if (playing && G.ring === i) {
        if (ctx.setLineDash) { ctx.setLineDash([]); }
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
      } else {
        if (ctx.setLineDash) { ctx.setLineDash([3, 8]); }
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
      }
      ctx.stroke();
    }
    if (ctx.setLineDash) { ctx.setLineDash([]); }
    ctx.globalAlpha = 1;

    if (playing) {
      /* obstacles: ink outline, coral fill, little offset shadow */
      for (i = 0; i < G.obs.length; i++) {
        o = G.obs[i];
        ahead = o.pos - G.trav;
        if (ahead > G.look + 0.1 || ahead + o.len < -0.6) { continue; }
        alpha = 1;
        if (ahead > G.look - 0.6) { alpha = clamp((G.look + 0.05 - ahead) / 0.6, 0, 1); }
        if (ahead + o.len < 0) { alpha = Math.min(alpha, clamp(1 + (ahead + o.len) * 1.8, 0, 1)); }
        if (alpha <= 0) { continue; }
        a = HALF + ahead;
        r = ringR(o.ring);
        d = 3 / r;

        ctx.globalAlpha = alpha * 0.2;
        ctx.beginPath();
        ctx.arc(CX + 3, CY + 4, r, a, a + o.len, false);
        ctx.lineWidth = OW;
        ctx.strokeStyle = INK;
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(CX, CY, r, a - d, a + o.len + d, false);
        ctx.lineWidth = OW + 6;
        ctx.strokeStyle = INK;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(CX, CY, r, a, a + o.len, false);
        ctx.lineWidth = OW;
        ctx.strokeStyle = CORAL;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(CX, CY, r - OW * 0.22, a + 0.02, a + o.len - 0.02, false);
        ctx.lineWidth = Math.max(2, OW * 0.18);
        ctx.strokeStyle = '#f4977a';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      /* gems */
      gs = 6.5 * U;
      for (i = 0; i < G.gemList.length; i++) {
        g = G.gemList[i];
        if (g.done) { continue; }
        ahead = g.pos - G.trav;
        if (ahead < -0.3 || ahead > G.look + 0.1) { continue; }
        alpha = 1;
        if (ahead > G.look - 0.6) { alpha = clamp((G.look + 0.05 - ahead) / 0.6, 0, 1); }
        a = HALF + ahead;
        r = ringR(g.ring);
        x = CX + Math.cos(a) * r;
        y = CY + Math.sin(a) * r;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x, y - gs);
        ctx.lineTo(x + gs, y);
        ctx.lineTo(x, y + gs);
        ctx.lineTo(x - gs, y);
        ctx.closePath();
        ctx.fillStyle = SUN;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.fillStyle = PAPER;
        ctx.beginPath();
        ctx.arc(x - gs * 0.2, y - gs * 0.25, gs * 0.17, 0, TAU, false);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /* player */
    if (G.state !== 'dead' && G.state !== 'over') {
      for (k = 6; k >= 1; k--) {
        a = HALF - k * 0.07;
        r = G.rad;
        ctx.globalAlpha = 0.45 - k * 0.06;
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(CX + Math.cos(a) * r, CY + Math.sin(a) * r, Math.max(1, PR * (1 - k * 0.12)), 0, TAU, false);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!(G.inv > 0 && Math.floor(G.inv * 14) % 2 === 0)) {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(CX, CY + G.rad, PR + 2.5, 0, TAU, false);
        ctx.fill();
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(CX, CY + G.rad, PR, 0, TAU, false);
        ctx.fill();
        ctx.fillStyle = PAPER;
        ctx.beginPath();
        ctx.arc(CX - PR * 0.3, CY + G.rad - PR * 0.3, PR * 0.28, 0, TAU, false);
        ctx.fill();
      }
      if (G.shield > 0 && playing) {
        ctx.strokeStyle = TEAL;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(CX, CY + G.rad, PR * 1.9, 0, TAU, false);
        ctx.stroke();
      }
    }

    /* confetti bits */
    for (i = 0; i < G.parts.length; i++) {
      p = G.parts[i];
      ctx.globalAlpha = clamp(p.life * 2, 0, 1);
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    /* HUD */
    fs = Math.round(clamp(Math.min(W, H) * 0.1, 24, 48));
    ctx.textAlign = 'center';
    if (G.state === 'play' || G.state === 'paused' || G.state === 'dead') {
      if (G.bestAtStart > 0) {
        frac = clamp(G.score / G.bestAtStart, 0, 1);
        ctx.fillStyle = 'rgba(34,32,31,0.12)';
        ctx.fillRect(0, 0, W, 5);
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, W * frac, 5);
      }
      ctx.font = fontOf(fs, 'bold');
      ctx.fillStyle = INK;
      ctx.fillText(String(G.score), W / 2, fs + 18);
      if (G.mult > 1) {
        ctx.font = fontOf(Math.round(fs * 0.55), 'italic bold');
        ctx.fillStyle = accent;
        ctx.fillText('x' + G.mult + ' combo', W / 2, fs + 18 + Math.round(fs * 0.6));
      }
      if (G.bestAtStart > 0 && G.score > G.bestAtStart && Math.floor(bgT * 3) % 2 === 0) {
        ctx.font = fontOf(Math.round(fs * 0.5), 'italic bold');
        ctx.fillStyle = TEAL;
        ctx.fillText('new best!', W / 2, fs + 18 + Math.round(fs * 1.15));
      }
      ctx.font = fontOf(Math.round(fs * 0.5), 'italic');
      ctx.fillStyle = INK;
      ctx.globalAlpha = 0.7;
      ctx.textAlign = 'left';
      ctx.fillText('shields ' + G.shield, 14, H - 16);
      ctx.textAlign = 'right';
      ctx.fillText('gems ' + G.gems, W - 14, H - 16);
      ctx.textAlign = 'center';
      ctx.globalAlpha = 1;

      if (save.runs === 0 && G.t < 4 && G.state === 'play') {
        ctx.font = fontOf(Math.round(fs * 0.55), 'italic');
        ctx.fillStyle = INK;
        ctx.fillText('tap to hop between the rings', W / 2, H - Math.round(H * 0.1));
      }
      if (G.state === 'paused') {
        ctx.fillStyle = 'rgba(241,232,214,0.88)';
        ctx.fillRect(0, 0, W, H);
        ctx.font = fontOf(Math.round(fs * 0.9), 'italic bold');
        ctx.fillStyle = INK;
        ctx.fillText('paused', W / 2, H / 2 - 6);
        ctx.font = fontOf(Math.round(fs * 0.5), 'italic');
        ctx.fillText('tap to carry on', W / 2, H / 2 + fs * 0.7);
      }
    }
    for (i = 0; i < G.pops.length; i++) {
      p = G.pops[i];
      ctx.globalAlpha = clamp(p.life * 2, 0, 1);
      ctx.font = fontOf(Math.round(fs * 0.55), 'bold');
      ctx.fillStyle = p.c;
      ctx.fillText(p.txt, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ main loop */
  var lastT = nowMs();
  function frame() {
    var t = nowMs();
    var dt = (t - lastT) / 1000;
    lastT = t;
    if (!(dt > 0)) { dt = 0.016; }
    if (dt > 1 / 30) { dt = 1 / 30; }
    update(dt);
    draw();
    nextFrame(frame);
  }

  /* ------------------------------------------------------------ start */
  ensureDay();
  checkDaily();
  resize();
  refreshMenu();
  if (dailyPending) {
    renderDaily();
    showOnly('daily');
  } else {
    showOnly('menu');
  }
  persist();
  nextFrame(frame);
})();
