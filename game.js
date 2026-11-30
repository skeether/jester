/* Lights Out - plain ES5, no dependencies (works on very old Android browsers) */
(function () {
  'use strict';

  var size = 4;
  var lit = [];        // current board: 1 = light on
  var need = [];       // cells that still need to be pressed (hint solution)
  var startLit = [];   // for restart
  var startNeed = [];
  var moves = 0;
  var won = false;
  var cellEls = [];

  var boardEl = document.getElementById('board');
  var movesEl = document.getElementById('moves');
  var parEl = document.getElementById('par');
  var bestEl = document.getElementById('best');
  var msgEl = document.getElementById('msg');

  /* ---- safe storage (never throws) ---- */
  function getStore(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function setStore(key, val) {
    try { window.localStorage.setItem(key, String(val)); } catch (e) { /* ignore */ }
  }

  function copyArr(a) {
    var r = [], i;
    for (i = 0; i < a.length; i++) { r.push(a[i]); }
    return r;
  }

  function countOnes(a) {
    var n = 0, i;
    for (i = 0; i < a.length; i++) { n += a[i]; }
    return n;
  }

  /* flip cell i and its neighbours in array arr */
  function press(arr, i) {
    var r = Math.floor(i / size);
    var c = i % size;
    arr[i] ^= 1;
    if (r > 0) { arr[i - size] ^= 1; }
    if (r < size - 1) { arr[i + size] ^= 1; }
    if (c > 0) { arr[i - 1] ^= 1; }
    if (c < size - 1) { arr[i + 1] ^= 1; }
  }

  /* ---- layout ---- */
  function layout() {
    var w = window.innerWidth || document.documentElement.clientWidth || 320;
    var avail = Math.min(w, 460) - 40;
    var cell = Math.floor(avail / size) - 6;
    if (cell > 80) { cell = 80; }
    if (cell < 30) { cell = 30; }
    var i;
    for (i = 0; i < cellEls.length; i++) {
      cellEls[i].style.width = cell + 'px';
      cellEls[i].style.height = cell + 'px';
    }
    boardEl.style.width = (size * (cell + 6)) + 'px';
  }

  function buildBoard() {
    var i, d;
    boardEl.innerHTML = '';
    cellEls = [];
    for (i = 0; i < size * size; i++) {
      d = document.createElement('div');
      d.className = 'cell';
      d.setAttribute('data-i', String(i));
      boardEl.appendChild(d);
      cellEls.push(d);
    }
    layout();
  }

  function render() {
    var i, cls;
    for (i = 0; i < cellEls.length; i++) {
      cls = 'cell';
      if (lit[i]) { cls += ' on'; }
      cellEls[i].className = cls;
    }
    movesEl.innerHTML = String(moves);
  }

  function updateBest() {
    var b = getStore('lo_best_' + size);
    bestEl.innerHTML = b ? b : '-';
  }

  function updateSizeButtons() {
    var s, btn;
    for (s = 3; s <= 6; s++) {
      btn = document.getElementById('size' + s);
      btn.className = (s === size) ? 'size active' : 'size';
    }
  }

  /* ---- game flow ---- */
  function newGame() {
    var n = size * size, i, tries = 0;
    won = false;
    moves = 0;
    msgEl.innerHTML = '&nbsp;';
    do {
      lit = [];
      need = [];
      for (i = 0; i < n; i++) { lit.push(0); need.push(0); }
      for (i = 0; i < n; i++) {
        if (Math.random() < 0.5) {
          need[i] = 1;
          press(lit, i);
        }
      }
      tries++;
    } while (countOnes(lit) === 0 && tries < 100);
    if (countOnes(lit) === 0) { need[0] = 1; press(lit, 0); }
    startLit = copyArr(lit);
    startNeed = copyArr(need);
    parEl.innerHTML = String(countOnes(need));
    updateBest();
    render();
  }

  function restart() {
    won = false;
    moves = 0;
    lit = copyArr(startLit);
    need = copyArr(startNeed);
    msgEl.innerHTML = '&nbsp;';
    render();
  }

  function setSize(s) {
    size = s;
    updateSizeButtons();
    buildBoard();
    newGame();
  }

  function onCell(i) {
    if (won) { return; }
    press(lit, i);
    need[i] ^= 1;
    moves++;
    render();
    if (countOnes(lit) === 0) {
      won = true;
      var best = parseInt(getStore('lo_best_' + size), 10);
      var text = 'Solved in ' + moves + ' moves!';
      if (isNaN(best) || moves < best) {
        setStore('lo_best_' + size, moves);
        text += ' New best!';
      }
      msgEl.innerHTML = text;
      updateBest();
    }
  }

  function hint() {
    if (won) { return; }
    var i, pick = -1;
    for (i = 0; i < need.length; i++) {
      if (need[i]) { pick = i; break; }
    }
    if (pick < 0) { return; }
    cellEls[pick].className = 'cell hint' + (lit[pick] ? ' on' : '');
    window.setTimeout(function () { render(); }, 900);
  }

  /* ---- events ---- */
  boardEl.addEventListener('click', function (e) {
    var t = e.target || e.srcElement;
    var idx = t && t.getAttribute ? t.getAttribute('data-i') : null;
    if (idx !== null && idx !== '') { onCell(parseInt(idx, 10)); }
  }, false);

  function bind(id, fn) {
    document.getElementById(id).addEventListener('click', fn, false);
  }
  bind('size3', function () { setSize(3); });
  bind('size4', function () { setSize(4); });
  bind('size5', function () { setSize(5); });
  bind('size6', function () { setSize(6); });
  bind('newBtn', newGame);
  bind('resetBtn', restart);
  bind('hintBtn', hint);

  window.addEventListener('resize', layout, false);
  window.addEventListener('orientationchange', layout, false);

  /* ---- start ---- */
  updateSizeButtons();
  buildBoard();
  newGame();
})();
