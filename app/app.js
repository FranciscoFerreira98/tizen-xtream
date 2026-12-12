/* Xtream Player — módulo TizenBrew
 * - Login Xtream Codes (servidor / user / password), guardado na TV
 * - Categorias e canais via player_api.php
 * - Reprodução com AVPlay nativo (suporta TS e HLS); fallback <video> para HLS
 */
(function () {
  'use strict';

  var PROXY = 'http://127.0.0.1:8092/';
  var STORE = 'xtream_cfg_v1';
  var VISIBLE_ROWS = 20;

  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
    CH_UP: 427, CH_DOWN: 428, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    PLAYPAUSE: 10252, INFO: 457 };

  var $ = function (id) { return document.getElementById(id); };
  var cfg = null;
  var categories = [];
  var allStreams = [];
  var channels = [];        // canais da categoria atual
  var mode = 'login';       // login | cats | chans | full
  var catSel = 0, chanSel = 0, playingIdx = -1, loginSel = 0;
  var numBuf = '', numTimer = null, osdTimer = null;
  var hasAV = false;

  // ---------- teclas do comando ----------
  function registerKeys() {
    try {
      var keys = ['ChannelUp', 'ChannelDown', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow',
        'ColorF3Blue', 'MediaPlayPause', 'Info', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      keys.forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} });
    } catch (e) {}
  }

  // ---------- rede ----------
  var useProxy = null;
  function fetchJSON(url) {
    function viaProxy() { return fetch(PROXY + '?url=' + encodeURIComponent(url)); }
    function direct() { return fetch(url); }
    var p;
    if (useProxy === true) p = viaProxy();
    else if (useProxy === false) p = direct();
    else p = direct().then(function (r) { useProxy = false; return r; })
      .catch(function () { useProxy = true; return viaProxy(); });
    return p.then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function api(action) {
    var u = cfg.server + '/player_api.php?username=' + encodeURIComponent(cfg.user) +
      '&password=' + encodeURIComponent(cfg.pass) + (action ? '&action=' + action : '');
    return fetchJSON(u);
  }

  function streamURL(ch) {
    return cfg.server + '/live/' + encodeURIComponent(cfg.user) + '/' +
      encodeURIComponent(cfg.pass) + '/' + ch.stream_id + '.' + cfg.format;
  }

  // ---------- login ----------
  var loginFields = ['server', 'user', 'pass', 'format', 'loginBtn'];

  function showLogin(msg) {
    mode = 'login';
    stop();
    $('main').classList.add('hidden');
    $('login').classList.remove('hidden');
    if (cfg) { $('server').value = cfg.server; $('user').value = cfg.user; $('pass').value = cfg.pass; $('format').value = cfg.format; }
    $('loginMsg').textContent = msg || '';
    focusLogin(0);
  }

  function focusLogin(i) {
    loginSel = (i + loginFields.length) % loginFields.length;
    loginFields.forEach(function (id, n) { $(id).classList.toggle('focused', n === loginSel); });
    var el = $(loginFields[loginSel]);
    if (el.tagName !== 'INPUT') el.focus(); else document.activeElement && document.activeElement.blur();
  }

  function normServer(s) {
    s = (s || '').trim().replace(/\/+$/, '');
    if (s && !/^https?:\/\//i.test(s)) s = 'http://' + s;
    return s;
  }

  function doLogin() {
    var c = { server: normServer($('server').value), user: $('user').value.trim(),
      pass: $('pass').value.trim(), format: $('format').value };
    if (!c.server || !c.user || !c.pass) { $('loginMsg').textContent = 'Preenche os três campos.'; return; }
    cfg = c;
    $('loginMsg').textContent = 'A ligar…';
    api('').then(function (info) {
      if (!info || !info.user_info || String(info.user_info.auth) !== '1') throw new Error('Credenciais inválidas');
      try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {}
      return loadData();
    }).catch(function (e) { $('loginMsg').textContent = 'Erro: ' + e.message; });
  }

  // ---------- dados ----------
  function loadData() {
    $('login').classList.add('hidden');
    $('main').classList.remove('hidden');
    setStatus('A carregar canais…');
    return Promise.all([api('get_live_categories'), api('get_live_streams')]).then(function (res) {
      var cats = res[0] || [], streams = res[1] || [];
      allStreams = streams.sort(function (a, b) { return (a.num || 0) - (b.num || 0); });
      var counts = {};
      allStreams.forEach(function (s) { counts[s.category_id] = (counts[s.category_id] || 0) + 1; });
      categories = [{ category_id: '__all', category_name: 'Todos os canais' }]
        .concat(cats.filter(function (c) { return counts[c.category_id]; }));
      setStatus('');
      var last = null;
      try { last = JSON.parse(localStorage.getItem(STORE + '_last') || 'null'); } catch (e) {}
      catSel = 0;
      if (last) {
        var ci = categories.findIndex(function (c) { return c.category_id === last.cat; });
        if (ci >= 0) catSel = ci;
      }
      openCategory(catSel);
      if (last) {
        var i = channels.findIndex(function (c) { return c.stream_id === last.id; });
        if (i >= 0) { chanSel = i; play(i); renderChans(); }
      }
    }).catch(function (e) { showLogin('Erro a carregar: ' + e.message); });
  }

  function openCategory(i) {
    catSel = i;
    var c = categories[i];
    channels = c.category_id === '__all' ? allStreams
      : allStreams.filter(function (s) { return s.category_id === c.category_id; });
    chanSel = 0; playingIdx = -1;
    mode = 'chans';
    $('cats').classList.add('hidden');
    $('chans').classList.remove('hidden');
    $('catTitle').textContent = c.category_name + ' (' + channels.length + ')';
    renderChans();
  }

  function showCats() {
    mode = 'cats';
    $('sidebar').classList.remove('closed');
    $('chans').classList.add('hidden');
    $('cats').classList.remove('hidden');
    $('catTitle').textContent = 'Categorias';
    renderCats();
  }

  // ---------- listas (virtualizadas) ----------
  function windowStart(sel, len) {
    var start = Math.max(0, sel - Math.floor(VISIBLE_ROWS / 2));
    return Math.min(start, Math.max(0, len - VISIBLE_ROWS));
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }

  function renderCats() {
    var start = windowStart(catSel, categories.length), html = '';
    for (var i = start; i < Math.min(categories.length, start + VISIBLE_ROWS); i++) {
      html += '<li class="' + (i === catSel ? 'sel' : '') + '">' + esc(categories[i].category_name) + '</li>';
    }
    $('cats').innerHTML = html;
  }

  function renderChans() {
    var start = windowStart(chanSel, channels.length), html = '';
    for (var i = start; i < Math.min(channels.length, start + VISIBLE_ROWS); i++) {
      var c = channels[i], cls = (i === chanSel ? 'sel ' : '') + (i === playingIdx ? 'playing' : '');
      html += '<li class="' + cls + '"><span class="n">' + (i + 1) + '</span>' +
        (c.stream_icon ? '<img src="' + esc(c.stream_icon) + '" onerror="this.style.visibility=\'hidden\'">' : '<img style="visibility:hidden">') +
        '<span>' + esc(c.name) + '</span></li>';
    }
    $('chans').innerHTML = html;
  }

  // ---------- leitor ----------
  function setStatus(t) { $('status').textContent = t || ''; }

  function stop() {
    if (hasAV) { try { webapis.avplay.stop(); webapis.avplay.close(); } catch (e) {} }
    var v = $('vid'); try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
  }

  function play(i) {
    if (i < 0 || i >= channels.length) return;
    playingIdx = i;
    var ch = channels[i], url = streamURL(ch);
    showOSD(i + 1, ch.name);
    setStatus('A abrir…');
    try { localStorage.setItem(STORE + '_last', JSON.stringify({ cat: categories[catSel].category_id, id: ch.stream_id })); } catch (e) {}
    stop();

    if (hasAV) {
      $('vid').style.display = 'none'; $('av').style.display = 'block';
      try {
        webapis.avplay.open(url);
        webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
        webapis.avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
        try { webapis.avplay.setStreamingProperty('SET_MODE_4K', 'TRUE'); } catch (e) {}
        webapis.avplay.setListener({
          onbufferingstart: function () { setStatus('A carregar…'); },
          onbufferingcomplete: function () { setStatus(''); },
          onerror: function (e) { setStatus('Erro no canal: ' + e); },
          onstreamcompleted: function () { setStatus('Stream terminou'); }
        });
        webapis.avplay.prepareAsync(function () { webapis.avplay.play(); setStatus(''); },
          function (e) { setStatus('Não foi possível abrir: ' + e); });
      } catch (e) { setStatus('Erro AVPlay: ' + e.message); }
    } else {
      // Fallback: o browser da TV reproduz HLS nativamente
      $('av').style.display = 'none';
      var v = $('vid'); v.style.display = 'block';
      v.src = cfg.format === 'ts' ? url.replace(/\.ts$/, '.m3u8') : url;
      v.onplaying = function () { setStatus(''); };
      v.onerror = function () { setStatus('Erro no canal (sem AVPlay; experimenta formato HLS)'); };
      v.play().catch(function () {});
    }
    renderChans();
  }

  function showOSD(n, name) {
    $('osdNum').textContent = n; $('osdName').textContent = name || '';
    $('osd').classList.remove('hidden');
    clearTimeout(osdTimer);
    osdTimer = setTimeout(function () { $('osd').classList.add('hidden'); }, 4000);
  }

  function zap(d) {
    if (!channels.length) return;
    var i = ((playingIdx < 0 ? chanSel : playingIdx) + d + channels.length) % channels.length;
    chanSel = i; play(i);
  }

  function numberKey(n) {
    numBuf += n; showOSD(numBuf, '');
    clearTimeout(numTimer);
    numTimer = setTimeout(function () {
      var i = parseInt(numBuf, 10) - 1; numBuf = '';
      if (i >= 0 && i < channels.length) { chanSel = i; play(i); } else showOSD('—', 'Canal inexistente');
    }, 1500);
  }

  function toggleSidebar() {
    var sb = $('sidebar');
    if (sb.classList.contains('closed')) { sb.classList.remove('closed'); mode = 'chans';
      $('cats').classList.add('hidden'); $('chans').classList.remove('hidden'); renderChans(); }
    else { sb.classList.add('closed'); mode = 'full'; }
  }

  // ---------- input ----------
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;

    if (mode === 'login') {
      var el = $(loginFields[loginSel]);
      var typing = el.tagName === 'INPUT' && document.activeElement === el;
      if (typing) {
        if (k === K.ENTER || k === 65376 || k === 65385 || k === K.DOWN || k === K.UP) {
          el.blur(); if (k === K.UP) focusLogin(loginSel - 1); else focusLogin(loginSel + 1);
          e.preventDefault();
        }
        return;
      }
      if (k === K.DOWN) focusLogin(loginSel + 1);
      else if (k === K.UP) focusLogin(loginSel - 1);
      else if (k === K.ENTER) {
        if (el.tagName === 'INPUT') el.focus();
        else if (el.id === 'loginBtn') doLogin();
        else if (el.id === 'format') { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; }
      } else if (k === K.BACK) { try { tizen.application.getCurrentApplication().exit(); } catch (x) { history.back(); } }
      e.preventDefault();
      return;
    }

    if (k >= 48 && k <= 57) { numberKey(String(k - 48)); e.preventDefault(); return; }

    switch (k) {
      case K.CH_UP: zap(-1); break;
      case K.CH_DOWN: zap(1); break;
      case K.GREEN: toggleSidebar(); break;
      case K.YELLOW: showCats(); break;
      case K.RED: try { localStorage.removeItem(STORE); } catch (x) {} showLogin('Sessão terminada.'); break;
      case K.INFO: if (playingIdx >= 0) showOSD(playingIdx + 1, channels[playingIdx].name); break;
      case K.UP:
      case K.DOWN: {
        var d = k === K.UP ? -1 : 1;
        if (mode === 'full') { zap(d); break; }
        if (mode === 'cats') { catSel = (catSel + d + categories.length) % categories.length; renderCats(); }
        else { chanSel = (chanSel + d + channels.length) % channels.length; renderChans(); }
        break;
      }
      case K.LEFT: if (mode === 'chans') showCats(); break;
      case K.RIGHT: if (mode === 'cats') openCategory(catSel); else if (mode === 'chans') { $('sidebar').classList.add('closed'); mode = 'full'; } break;
      case K.ENTER:
        if (mode === 'cats') openCategory(catSel);
        else if (mode === 'chans') { if (chanSel === playingIdx) { $('sidebar').classList.add('closed'); mode = 'full'; } else play(chanSel); }
        else toggleSidebar();
        break;
      case K.BACK: case K.ESC:
        if (mode === 'full') toggleSidebar();
        else if (mode === 'chans') showCats();
        else { stop(); try { tizen.application.getCurrentApplication().exit(); } catch (x) { history.back(); } }
        break;
      default: return;
    }
    e.preventDefault();
  });

  // ---------- arranque ----------
  window.addEventListener('load', function () {
    hasAV = typeof webapis !== 'undefined' && webapis.avplay;
    registerKeys();
    try { cfg = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { cfg = null; }
    if (cfg && cfg.server) loadData(); else showLogin();
  });
})();
