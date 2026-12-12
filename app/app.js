/* Xtream Player — módulo TizenBrew
 * UX inspirada na interface das boxes de operador portuguesas:
 *  - Emissão: ‹ › canal anterior/seguinte numa faixa de cartões em baixo (OK sintoniza)
 *             ▲ programas a passar agrupados por temáticas · ▼ lista rápida de canais
 *             CH± muda logo de canal · Back volta ao canal anterior · números vão ao canal
 *  - Menu (verde): ♥ Favoritos · Para Si · Explorar · TV · ⚙ Definições · 🔍 Pesquisa
 * Reprodução: AVPlay (se existir) → mpegts.js (TS via MSE) → hls.js → <video> nativo.
 * Dentro do TizenBrew não há acesso a webapis (sem AVPlay), por isso o caminho normal é
 * mpegts.js / hls.js, diretamente ou através do proxy local (service/service.js).
 */
(function () {
  'use strict';

  var PROXY = 'http://127.0.0.1:8092/';
  var STORE = 'xtream_cfg_v1';
  var VERSION = '1.0.3';
  var LIST_ROWS = 8;
  var ZAP_MS = 7000;
  var ATTEMPT_MS = 15000;

  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, BACKSPACE: 8,
    CH_UP: 427, CH_DOWN: 428, PAGE_UP: 33, PAGE_DOWN: 34, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    PLAYPAUSE: 10252, INFO: 457, DONE: 65376, CANCEL: 65385,
    // teclado do PC (para testes): r g y b i h
    R: 82, G: 71, Y: 89, B: 66, I: 73, H: 72 };

  var ICONS = {
    heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    search: 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
    refresh: 'M17.65 6.35A7.958 7.958 0 0012 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0112 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    history: 'M13 3a9 9 0 00-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0013 21a9 9 0 000-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
    info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24"><path d="' + ICONS[n] + '"/></svg>'; }

  var $ = function (id) { return document.getElementById(id); };
  var cfg = null;
  var categories = [], realCats = [], allStreams = [], byNum = {}, byId = {};
  var favs = [], recents = [];
  var mode = 'login';                 // login | full | zap | list | home
  var loginSel = 0;
  var playList = [], playCat = 0, cur = null, prev = null;
  var numBuf = '', numTimer = null, toastTimer = null, zapTimer = null, epgTimer = null;
  var hasAV = false, proxyOK = false, useProxyApi = null;

  // ---------- utilitários ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(d) { d = new Date(d); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function cleanName(n) { return String(n || '').replace(/^\s*[A-Z]{2,4}\s*[:|]\s*/, '').trim(); }
  function initials(n) {
    var w = cleanName(n).split(/\s+/).filter(Boolean);
    return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || '').charAt(1))).toUpperCase();
  }
  function fold(s) {
    s = String(s || '').toLowerCase();
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
    return s;
  }
  function b64(s) {
    if (!s) return '';
    try { return decodeURIComponent(escape(atob(s))); } catch (e) { try { return atob(s); } catch (x) { return s; } }
  }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function visible(id) { return !$(id).classList.contains('hidden'); }
  // reinicia uma animação CSS (remove a classe, força reflow, volta a pôr)
  function replay(el, cls, others) {
    if (others) others.forEach(function (c) { el.classList.remove(c); });
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  function toast(t, ms) {
    $('toast').textContent = t; show('toast', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { show('toast', false); }, ms || 2500);
  }

  function registerKeys() {
    var keys = ['ChannelUp', 'ChannelDown', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow',
      'ColorF3Blue', 'MediaPlayPause', 'Info', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    keys.forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} });
  }

  // ---------- rede ----------
  function viaProxy(url) { return PROXY + '?url=' + encodeURIComponent(url); }

  function fetchJSON(url) {
    var p;
    if (useProxyApi === true) p = fetch(viaProxy(url));
    else if (useProxyApi === false) p = fetch(url);
    else p = fetch(url).then(function (r) { useProxyApi = false; return r; })
      .catch(function () { useProxyApi = true; return fetch(viaProxy(url)); });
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

  function liveURL(ch, ext) {
    return cfg.server + '/live/' + encodeURIComponent(cfg.user) + '/' +
      encodeURIComponent(cfg.pass) + '/' + ch.stream_id + '.' + ext;
  }

  function checkProxy() {
    var done = false;
    return new Promise(function (resolve) {
      setTimeout(function () { if (!done) { done = true; resolve(false); } }, 1500);
      fetch(PROXY + '?ping=1').then(function (r) { if (!done) { done = true; resolve(r.ok); } })
        .catch(function () { if (!done) { done = true; resolve(false); } });
    }).then(function (ok) { proxyOK = ok; });
  }

  // ---------- EPG ----------
  var epgCache = {}, epgPending = {};
  function epgFresh(ch) { var c = epgCache[ch.stream_id]; return c && Date.now() - c.t < 5 * 60000; }
  function getEpg(ch) {
    var id = ch.stream_id;
    if (epgFresh(ch)) return Promise.resolve(epgCache[id].list);
    if (epgPending[id]) return epgPending[id];
    epgPending[id] = api('get_short_epg&stream_id=' + id + '&limit=4').then(function (r) {
      var list = ((r && r.epg_listings) || []).map(function (e) {
        return { title: b64(e.title), start: +e.start_timestamp * 1000, end: +e.stop_timestamp * 1000 };
      }).filter(function (e) { return e.start && e.end; })
        .sort(function (a, b) { return a.start - b.start; });
      epgCache[id] = { t: Date.now(), list: list };
      delete epgPending[id];
      return list;
    }).catch(function () { delete epgPending[id]; epgCache[id] = { t: Date.now(), list: [] }; return []; });
    return epgPending[id];
  }
  function nowNext(ch) {
    var c = epgCache[ch.stream_id]; if (!c) return null;
    var list = c.list, now = Date.now(), i;
    for (i = 0; i < list.length; i++) if (list[i].start <= now && now < list[i].end) return { now: list[i], next: list[i + 1] };
    for (i = 0; i < list.length; i++) if (list[i].start > now) return { now: null, next: list[i] };
    return { now: null, next: null };
  }
  function progress(p) { return p ? Math.max(0, Math.min(100, (Date.now() - p.start) / (p.end - p.start) * 100)) : 0; }
  function remaining(p) {
    var m = Math.max(0, Math.round((p.end - Date.now()) / 60000));
    return m >= 60 ? Math.floor(m / 60) + 'h' + pad(m % 60) + ' para terminar' : m + 'min para terminar';
  }

  // carrega EPG dos cartões visíveis (com pequeno atraso para não disparar durante o scroll)
  function loadEpgFor(chs, redraw) {
    clearTimeout(epgTimer);
    epgTimer = setTimeout(function () {
      chs.forEach(function (ch) {
        if (ch && !epgFresh(ch)) getEpg(ch).then(function () { softRedraw(redraw); });
      });
    }, 300);
  }
  var softTimer = null;
  function softRedraw(fn) {
    if (softTimer) return;
    softTimer = setTimeout(function () { softTimer = null; fn(); }, 150);
  }

  // ---------- login ----------
  var loginFields = ['server', 'user', 'pass', 'format', 'loginBtn'];

  function showLogin(msg) {
    stopAll();
    hideAll();
    mode = 'login';   // depois do hideAll (closeOverlays põe mode = 'full')
    show('main', false); show('login', true);
    if (cfg) { $('server').value = cfg.server; $('user').value = cfg.user; $('pass').value = cfg.pass; $('format').value = cfg.format; }
    $('loginMsg').textContent = msg || '';
    focusLogin(0);
  }

  function focusLogin(i) {
    loginSel = (i + loginFields.length) % loginFields.length;
    loginFields.forEach(function (id, n) { $(id).classList.toggle('focused', n === loginSel); });
    var el = $(loginFields[loginSel]);
    if (el.tagName !== 'INPUT') el.focus(); else if (document.activeElement) document.activeElement.blur();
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
      store(STORE, cfg);
      return loadData();
    }).catch(function (e) { $('loginMsg').textContent = 'Erro: ' + e.message; });
  }

  // ---------- dados ----------
  function loadData() {
    show('login', false); show('main', true);
    mode = 'full';
    show('spinner', true);
    return Promise.all([api('get_live_categories'), api('get_live_streams'), checkProxy()]).then(function (res) {
      var cats = res[0] || [], streams = res[1] || [];
      allStreams = streams.sort(function (a, b) { return (+a.num || 0) - (+b.num || 0); });
      byNum = {}; byId = {};
      allStreams.forEach(function (s, i) {
        s._n = +s.num || (i + 1); s._id = String(s.stream_id); s._name = cleanName(s.name); s._f = fold(s.name);
        byNum[s._n] = s; byId[s._id] = s;
      });
      var counts = {};
      allStreams.forEach(function (s) { counts[s.category_id] = (counts[s.category_id] || 0) + 1; });
      realCats = cats.filter(function (c) { return counts[c.category_id]; });
      categories = [{ category_id: '__all', category_name: 'Todos os canais' },
        { category_id: '__fav', category_name: 'Favoritos' }].concat(realCats);
      favs = load(STORE + '_favs', []).filter(function (id) { return byId[id]; });
      recents = load(STORE + '_recent', []).filter(function (id) { return byId[id]; });
      show('spinner', false);

      var last = load(STORE + '_last', null);
      var ci = last ? catIndex(last.cat) : 0;
      if (ci < 0) ci = 0;
      var ch = last && byId[String(last.id)];
      if (ch) { playChannel(ch, ci); showZap(); }
      else if (allStreams.length) { playChannel(allStreams[0], 0); openHome('home'); }
      else toast('A lista não tem canais', 5000);
    }).catch(function (e) { showLogin('Erro a carregar: ' + e.message); });
  }

  function catIndex(id) {
    for (var i = 0; i < categories.length; i++) if (categories[i].category_id === id) return i;
    return -1;
  }

  function itemsOf(ci) {
    var c = categories[ci];
    if (!c) return [];
    if (c.category_id === '__all') return allStreams;
    if (c.category_id === '__fav') return favs.map(function (id) { return byId[id]; }).filter(Boolean);
    return allStreams.filter(function (s) { return s.category_id === c.category_id; });
  }

  function indexOfId(arr, id) {
    for (var i = 0; i < arr.length; i++) if (arr[i]._id === id) return i;
    return -1;
  }

  function catName(ch) {
    for (var i = 0; i < realCats.length; i++) if (realCats[i].category_id === ch.category_id) return realCats[i].category_name;
    return '';
  }

  function isFav(ch) { return ch && favs.indexOf(ch._id) >= 0; }

  function toggleFav(ch) {
    if (!ch) return;
    var i = favs.indexOf(ch._id);
    if (i >= 0) { favs.splice(i, 1); toast('Removido dos favoritos'); }
    else { favs.push(ch._id); toast('♥  ' + ch._name + ' adicionado aos favoritos'); }
    store(STORE + '_favs', favs);
    if (categories[playCat] && categories[playCat].category_id === '__fav') playList = itemsOf(playCat);
  }

  function addRecent(ch) {
    var i = recents.indexOf(ch._id);
    if (i >= 0) recents.splice(i, 1);
    recents.unshift(ch._id);
    if (recents.length > 20) recents.length = 20;
    store(STORE + '_recent', recents);
  }

  // ---------- cartões ----------
  function tileHTML(ch) {
    return '<div class="tile">' + (ch.stream_icon
      ? '<img src="' + esc(ch.stream_icon) + '" onerror="this.outerHTML=\'<span class=tn>' + esc(ch._name).replace(/'/g, '') + '</span>\'">'
      : '<span class="tn">' + esc(ch._name) + '</span>') + '</div>';
  }

  function capHTML(ch) {
    var nn = nowNext(ch), now = nn && nn.now;
    return '<div class="cap">' + (now ? '<div class="pb"><i style="width:' + progress(now).toFixed(1) + '%"></i></div>' : '') +
      '<div class="t">' + esc(now ? now.title : ch._name) + '</div>' +
      '<div class="s">' + (now ? esc(ch._n + ' · ' + ch._name + ' · ' + remaining(now))
        : esc(ch._n + ' · ' + (nn ? 'Sem informação de programa' : 'A carregar…'))) + '</div></div>';
  }

  function cardHTML(ch, sel, opts) {
    opts = opts || {};
    var playing = cur && cur._id === ch._id;
    return '<div class="card' + (sel ? ' sel' : '') + '">' +
      (opts.label ? '<div class="lbl"><b>' + ch._n + '</b>' + esc(ch._name) + '</div>' : '') +
      '<div style="position:relative">' + tileHTML(ch) +
      (sel && nowNext(ch) && nowNext(ch).now ? '<span class="agora">AGORA</span>' : '') +
      (isFav(ch) ? '<span class="fav">♥</span>' : '') +
      (playing && !sel ? '<span class="live-dot"></span>' : '') + '</div>' +
      (sel ? capHTML(ch) : '') + '</div>';
  }

  // ---------- faixa de zapping ----------
  var zapSel = 0;
  function showZap(d) {
    if (!cur) return;
    if (mode !== 'zap') {
      closeOverlays();
      zapSel = Math.max(0, indexOfId(playList, cur._id));
    }
    mode = 'zap';
    if (d) zapSel = (zapSel + d + playList.length) % playList.length;
    show('zap', true); show('statusPill', true);
    renderZap();
    armZapTimer();
  }

  function armZapTimer() {
    clearTimeout(zapTimer);
    zapTimer = setTimeout(function () { if (mode === 'zap') closeOverlays(); }, ZAP_MS);
  }

  var lastError = '';
  function renderZap() {
    var ch = playList[zapSel]; if (!ch) return;
    var nn = nowNext(ch);
    $('zInfo').innerHTML = '<b>' + ch._n + '</b>' + esc(ch._name) +
      (nn && nn.next ? '<span style="color:#777">  ·  A seguir ' + hhmm(nn.next.start) + ' ' + esc(nn.next.title) + '</span>' : '') +
      (lastError && cur && ch._id === cur._id ? '<span class="err">' + esc(lastError) + '</span>' : '');
    var c = categories[playCat];
    $('zCat').textContent = c && c.category_id !== '__all' ? c.category_name : (catName(ch) || 'Todos os canais');
    var n = playList.length, html = '', items = [];
    var count = Math.min(n, 6);
    for (var k = -1; k < count - 1; k++) {
      var i = ((zapSel + k) % n + n) % n;
      if (n < 3 && k === -1) continue;
      items.push(playList[i]);
      html += cardHTML(playList[i], i === zapSel, { label: true });
    }
    $('zRow').innerHTML = html;
    updatePill();
    loadEpgFor(items, function () { if (mode === 'zap') renderZap(); });
  }

  // ---------- lista rápida ----------
  var listCat = 0, listItems = [], listSel = 0;
  function openList() {
    closeOverlays();
    mode = 'list';
    setListCat(playCat);
    show('list', true);
    renderList();
  }

  function setListCat(ci) {
    listCat = (ci + categories.length) % categories.length;
    listItems = itemsOf(listCat);
    var i = cur ? indexOfId(listItems, cur._id) : -1;
    listSel = i >= 0 ? i : 0;
  }

  function renderList() {
    var c = categories[listCat];
    $('lCat').textContent = c.category_name;
    $('lCount').textContent = listItems.length ? (listSel + 1) + ' de ' + listItems.length + ' canais'
      : (c.category_id === '__fav' ? 'Sem favoritos — carrega no botão azul num canal' : 'Sem canais');
    var start = Math.max(0, Math.min(listSel - Math.floor(LIST_ROWS / 2), listItems.length - LIST_ROWS));
    var html = '', vis = listItems.slice(start, start + LIST_ROWS);
    vis.forEach(function (ch, j) {
      var i = start + j, nn = nowNext(ch), now = nn && nn.now;
      html += '<li class="' + (i === listSel ? 'sel' : '') + '"><span class="n">' + ch._n + '</span>' +
        '<span class="lg">' + (ch.stream_icon ? '<img src="' + esc(ch.stream_icon) + '" onerror="this.parentNode.textContent=\'' +
          esc(initials(ch.name)) + '\'">' : esc(initials(ch.name))) + '</span>' +
        '<span class="tx"><div class="nm">' + esc(ch._name) + '</div>' +
        '<div class="pg">' + (now ? hhmm(now.start) + '  ' + esc(now.title) : (nn ? '' : '…')) + '</div>' +
        (now ? '<div class="pb"><i style="width:' + progress(now).toFixed(1) + '%"></i></div>' : '') +
        '</span>' + (isFav(ch) ? '<span class="st">♥</span>' : '') + (cur && cur._id === ch._id ? '<span class="live"></span>' : '') + '</li>';
    });
    $('chans').innerHTML = html;
    loadEpgFor(vis, function () { if (mode === 'list') renderList(); });
  }

  // ---------- menu / início ----------
  var NAV = [
    { id: 'fav', icon: 'heart' }, { id: 'home', label: 'Para Si' }, { id: 'explore', label: 'Explorar' },
    { id: 'tv', label: 'TV' }, { id: 'settings', icon: 'gear' }, { id: 'search', icon: 'search' }
  ];
  var home = { tab: 'home', focus: 'nav', navSel: 1, rows: [], rowSel: 0, setSel: 0, query: '' };

  function navIndex(id) { for (var i = 0; i < NAV.length; i++) if (NAV[i].id === id) return i; return 1; }

  function openHome(tab) {
    closeOverlays();
    lastTab = null;
    $('rows').classList.remove('swap');
    mode = 'home';
    show('home', true); show('statusPill', true);
    setTab(tab || 'home', true);
  }

  function setTab(tab, focusContent) {
    home.tab = tab;
    home.navSel = navIndex(tab);
    home.rows = buildRows(tab);
    home.rowSel = 0;
    home.setSel = 0;
    if (focusContent && tab !== 'settings' && tab !== 'search' && home.rows.length) home.focus = 'rows';
    else home.focus = 'nav';
    renderHome();
  }

  function row(title, items, selId) {
    var sel = selId ? indexOfId(items, selId) : -1;
    return { title: title, items: items, sel: sel >= 0 ? sel : 0 };
  }

  function buildRows(tab) {
    var r = [], curId = cur && cur._id;
    if (tab === 'home') {
      var favCh = favs.map(function (id) { return byId[id]; }).filter(Boolean);
      var rec = recents.map(function (id) { return byId[id]; }).filter(Boolean);
      if (favCh.length) r.push(row('Os Meus Canais', favCh, curId));
      if (rec.length) r.push(row('Vistos recentemente', rec, null));
      if (cur && cur.category_id) {
        var same = allStreams.filter(function (s) { return s.category_id === cur.category_id; });
        if (same.length > 1) r.push(row('Mais em ' + (catName(cur) || 'esta temática'), same, curId));
      }
      r.push(row('Todos os canais', allStreams, curId));
    } else if (tab === 'explore') {
      realCats.forEach(function (c) {
        var items = allStreams.filter(function (s) { return s.category_id === c.category_id; });
        r.push(row(c.category_name, items, curId));
      });
    } else if (tab === 'fav') {
      var f = favs.map(function (id) { return byId[id]; }).filter(Boolean);
      if (f.length) r.push(row('Favoritos', f, curId));
    } else if (tab === 'search') {
      var q = fold(home.query).trim();
      if (q) {
        var res = allStreams.filter(function (s) { return s._f.indexOf(q) >= 0 || String(s._n) === q; });
        if (res.length) r.push(row('Resultados para "' + home.query + '"', res.slice(0, 200), null));
      }
    }
    return r;
  }

  function renderNav() {
    $('nav').innerHTML = NAV.map(function (n, i) {
      var cls = 'ni' + (n.icon ? ' icon' : '') + (n.id === home.tab ? ' on' : '') +
        (home.focus === 'nav' && i === home.navSel ? ' foc' : '');
      return '<div class="' + cls + '">' + (n.icon ? icon(n.icon) : esc(n.label)) + '</div>';
    }).join('');
  }

  var lastTab = null;
  function renderHome() {
    renderNav();
    var tab = home.tab;
    $('home').classList.toggle('dense', tab !== 'home');
    // hero (Para Si)
    var heroOn = tab === 'home' && cur && (home.focus === 'nav' || home.rowSel === 0);
    show('hero', heroOn);
    if (heroOn) {
      var nn = nowNext(cur), now = nn && nn.now;
      $('heroCh').textContent = cur._n + '  ' + cur._name;
      $('heroTitle').textContent = now ? now.title : cur._name;
      $('heroSub').textContent = now ? hhmm(now.start) + ' – ' + hhmm(now.end) + ' · ' + remaining(now) : (catName(cur) || '');
      if (!nn) getEpg(cur).then(function () { if (mode === 'home') softRedraw(renderHome); });
    }
    // pesquisa
    show('searchBox', tab === 'search');
    $('searchBox').classList.toggle('foc', tab === 'search' && home.focus === 'input');
    // definições
    show('settings', tab === 'settings');
    if (tab === 'settings') renderSettings();
    // linhas
    var top = tab === 'home' ? (heroOn ? 520 : 200) : (tab === 'search' ? 340 : 200);
    $('rows').style.top = top + 'px';
    var html = '', epgList = [];
    var firstRow = tab === 'home' && heroOn ? 0 : home.rowSel;
    if (home.focus === 'nav') firstRow = 0;
    var maxRows = Math.ceil((1080 - top) / 320);
    for (var ri = firstRow; ri < Math.min(home.rows.length, firstRow + maxRows); ri++) {
      var R = home.rows[ri], focusedRow = home.focus === 'rows' && ri === home.rowSel;
      var start = Math.max(0, R.sel - 1), end = Math.min(R.items.length, start + 8);
      html += '<div class="row' + (focusedRow ? ' focus' : (home.focus !== 'rows' ? '' : ' dim')) + '"><div class="row-t">' + esc(R.title) +
        '<span class="rc">' + R.items.length + '</span></div><div class="row-c">';
      for (var i = start; i < end; i++) {
        html += cardHTML(R.items[i], focusedRow && i === R.sel);
        if (i < start + 4) epgList.push(R.items[i]);
      }
      html += '</div></div>';
    }
    $('rows').innerHTML = tab === 'settings' ? '' : html;
    if (tab !== lastTab) { if (lastTab !== null) replay($('rows'), 'swap'); lastTab = tab; }
    var emptyMsg = '';
    if (!home.rows.length && tab === 'fav') emptyMsg = 'Ainda não tens favoritos.<br>Na emissão ou numa lista, carrega no botão azul para adicionar um canal.';
    if (!home.rows.length && tab === 'search') emptyMsg = home.query ? 'Nenhum canal encontrado.' : 'Escreve o nome ou o número de um canal.';
    if (tab === 'search' && !home.rows.length) $('empty').style.top = '360px'; else $('empty').style.top = '';
    $('empty').innerHTML = emptyMsg; show('empty', !!emptyMsg);
    updatePill();
    loadEpgFor(epgList, function () { if (mode === 'home') renderHome(); });
  }

  // definições
  function settingsItems() {
    return [
      { id: 'format', icon: 'tune', label: 'Formato', value: cfg.format === 'm3u8' ? 'HLS' : 'TS' },
      { id: 'reload', icon: 'refresh', label: 'Atualizar canais' },
      { id: 'clear', icon: 'history', label: 'Limpar recentes' },
      { id: 'about', icon: 'info', label: 'Sobre', value: 'v' + VERSION },
      { id: 'logout', icon: 'logout', label: 'Terminar sessão' }
    ];
  }
  function renderSettings() {
    $('setList').innerHTML = settingsItems().map(function (it, i) {
      return '<li class="' + (home.focus === 'settings' && i === home.setSel ? 'sel' : '') + '">' + icon(it.icon) +
        '<span>' + esc(it.label) + '</span>' + (it.value ? '<span class="v">' + esc(it.value) + '</span>' : '') + '</li>';
    }).join('');
  }
  var logoutArmed = 0;
  function runSetting(id) {
    if (id === 'format') {
      cfg.format = cfg.format === 'm3u8' ? 'ts' : 'm3u8'; store(STORE, cfg);
      lastMethod = null; store(STORE + '_method', null);
      toast('Formato: ' + (cfg.format === 'm3u8' ? 'HLS (m3u8)' : 'TS'));
      if (cur) start(cur);
    } else if (id === 'reload') {
      closeOverlays(); epgCache = {}; loadData();
    } else if (id === 'clear') {
      recents = []; store(STORE + '_recent', recents); toast('Recentes limpos');
    } else if (id === 'about') {
      toast('Xtream Player v' + VERSION + ' · leitor: ' + (lastMethod || '—') + ' · proxy: ' + (proxyOK ? 'ativo' : 'inativo'), 5000);
    } else if (id === 'logout') {
      if (Date.now() - logoutArmed < 4000) {
        try { localStorage.removeItem(STORE); } catch (x) {}
        cur = prev = null;
        showLogin('Sessão terminada.');
        return;
      }
      logoutArmed = Date.now(); toast('Carrega OK outra vez para terminar sessão');
    }
    renderSettings();
  }

  function homeKey(k) {
    var f = home.focus;
    if (f === 'nav') {
      if (k === K.LEFT || k === K.RIGHT) {
        home.navSel = Math.max(0, Math.min(NAV.length - 1, home.navSel + (k === K.LEFT ? -1 : 1)));
        var id = NAV[home.navSel].id;
        if (id !== 'tv') { home.tab = id; home.rows = buildRows(id); home.rowSel = 0; }
        renderHome();
      } else if (k === K.DOWN || k === K.ENTER) {
        var t = NAV[home.navSel].id;
        if (t === 'tv') { closeOverlays(); showZap(); return; }
        if (t === 'settings') { home.focus = 'settings'; home.setSel = 0; }
        else if (t === 'search') { home.focus = 'input'; if (k === K.ENTER) $('searchInput').focus(); }
        else if (home.rows.length) home.focus = 'rows';
        renderHome();
      } else if (k === K.BACK || k === K.ESC || k === K.BACKSPACE || k === K.UP) {
        if (k !== K.UP) { closeOverlays(); showZap(); }
      }
      return;
    }
    if (f === 'settings') {
      var n = settingsItems().length;
      if (k === K.UP) { if (home.setSel === 0) home.focus = 'nav'; else home.setSel--; }
      else if (k === K.DOWN) home.setSel = Math.min(n - 1, home.setSel + 1);
      else if (k === K.ENTER) { runSetting(settingsItems()[home.setSel].id); if (mode !== 'home') return; }
      else if (k === K.BACK || k === K.ESC || k === K.BACKSPACE || k === K.LEFT) home.focus = 'nav';
      renderHome();
      return;
    }
    if (f === 'input') {
      if (k === K.UP || k === K.BACK || k === K.ESC) home.focus = 'nav';
      else if (k === K.ENTER) { $('searchInput').focus(); return; }
      else if (k === K.DOWN && home.rows.length) home.focus = 'rows';
      renderHome();
      return;
    }
    // linhas
    var R = home.rows[home.rowSel];
    switch (k) {
      case K.LEFT: if (R) R.sel = Math.max(0, R.sel - 1); break;
      case K.RIGHT: if (R) R.sel = Math.min(R.items.length - 1, R.sel + 1); break;
      case K.UP:
        if (home.rowSel > 0) home.rowSel--;
        else home.focus = home.tab === 'search' ? 'input' : 'nav';
        break;
      case K.DOWN: if (home.rowSel < home.rows.length - 1) home.rowSel++; break;
      case K.CH_UP: case K.PAGE_UP: if (R) R.sel = Math.max(0, R.sel - 6); break;
      case K.CH_DOWN: case K.PAGE_DOWN: if (R) R.sel = Math.min(R.items.length - 1, R.sel + 6); break;
      case K.ENTER: {
        var ch = R && R.items[R.sel];
        if (!ch) break;
        var ci = home.tab === 'explore' ? catIndex(ch.category_id) : (home.tab === 'fav' ? 1 : -1);
        if (ci < 0) ci = cur && indexOfId(playList, ch._id) >= 0 ? playCat : 0;
        closeOverlays();
        if (!cur || cur._id !== ch._id) playChannel(ch, ci);
        showZap();
        return;
      }
      case K.BLUE: case K.B: if (R) toggleFav(R.items[R.sel]); break;
      case K.BACK: case K.ESC: case K.BACKSPACE: home.focus = home.tab === 'search' ? 'input' : 'nav'; break;
      default: return;
    }
    renderHome();
  }

  // ---------- comum ----------
  function closeOverlays() {
    mode = 'full';
    clearTimeout(zapTimer);
    show('zap', false); show('list', false); show('home', false); show('statusPill', false);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function hideAll() { closeOverlays(); show('toast', false); show('numEntry', false); }

  function updatePill() {
    var d = new Date();
    $('clock').textContent = hhmm(d);
    $('spNum').textContent = cur ? cur._n : '';
  }

  // ---------- leitor ----------
  var vid, session = 0, attemptTimer = null, mp = null, hls = null, lastMethod = load(STORE + '_method', null);
  var retries = 0;

  function teardown() {
    clearTimeout(attemptTimer);
    if (mp) { try { mp.pause(); mp.unload(); mp.detachMediaElement(); mp.destroy(); } catch (e) {} mp = null; }
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    if (hasAV) { try { webapis.avplay.stop(); webapis.avplay.close(); } catch (e) {} }
    vid.onplaying = vid.onerror = null;
    try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) {}
  }

  function stopAll() { session++; if (vid) teardown(); show('spinner', false); }

  function methods(ch) {
    var ts = liveURL(ch, 'ts'), m3u8 = liveURL(ch, 'm3u8'), list = [];
    var canMp = typeof mpegts !== 'undefined' && mpegts.getFeatureList && mpegts.getFeatureList().mseLivePlayback;
    var canHls = typeof Hls !== 'undefined' && Hls.isSupported();
    if (hasAV) list.push({ name: 'avplay', run: runAV, url: cfg.format === 'm3u8' ? m3u8 : ts });
    var tsSet = [], hlsSet = [];
    if (canMp) tsSet.push({ name: 'mpegts', run: runMpegts, url: ts });
    if (canMp && proxyOK) tsSet.push({ name: 'mpegts-proxy', run: runMpegts, url: viaProxy(ts) });
    if (canHls) hlsSet.push({ name: 'hls', run: runHls, url: m3u8 });
    if (canHls && proxyOK) hlsSet.push({ name: 'hls-proxy', run: runHls, url: viaProxy(m3u8) });
    hlsSet.push({ name: 'native', run: runNative, url: m3u8 });
    list = list.concat(cfg.format === 'm3u8' ? hlsSet.concat(tsSet) : tsSet.concat(hlsSet));
    for (var i = 0; i < list.length; i++) if (list[i].name === lastMethod) { list.unshift(list.splice(i, 1)[0]); break; }
    return list;
  }

  function playChannel(ch, ci) {
    if (!ch) return;
    if (cur && cur._id !== ch._id) prev = { ch: cur, cat: playCat };
    if (ci != null && ci >= 0) { playCat = ci; playList = itemsOf(ci); }
    if (!playList.length || indexOfId(playList, ch._id) < 0) { playCat = 0; playList = allStreams; }
    cur = ch;
    retries = 0;
    lastError = '';
    addRecent(ch);
    store(STORE + '_last', { cat: categories[playCat].category_id, id: ch._id });
    getEpg(ch);
    start(ch);
  }

  function start(ch) {
    var my = ++session, list = methods(ch), errors = [];
    show('spinner', true);
    function attempt(n) {
      if (my !== session) return;
      if (n >= list.length) {
        show('spinner', false);
        lastError = 'Não foi possível reproduzir este canal';
        toast(lastError + (errors.length ? ' (' + errors.join(' · ') + ')' : ''), 6000);
        if (mode === 'zap') renderZap();
        return;
      }
      teardown();
      var m = list[n], done = false;
      function ok() {
        if (done || my !== session) return; done = true;
        clearTimeout(attemptTimer);
        show('spinner', false);
        if (lastMethod !== m.name) { lastMethod = m.name; store(STORE + '_method', m.name); }
      }
      function fail(why) {
        if (my !== session) return;
        if (done) {
          if (retries++ < 3) { toast('Ligação perdida, a religar…'); setTimeout(function () { if (my === session) start(ch); }, 1500); }
          return;
        }
        done = true;
        errors.push(m.name + (why ? ': ' + why : ''));
        attempt(n + 1);
      }
      attemptTimer = setTimeout(function () { fail('timeout'); }, ATTEMPT_MS);
      try { m.run(m.url, ok, fail); } catch (e) { fail(e.message); }
    }
    attempt(0);
  }

  function useVideo() { $('av').style.display = 'none'; vid.style.display = 'block'; }

  function runMpegts(url, ok, fail) {
    useVideo();
    mp = mpegts.createPlayer({ type: 'mpegts', isLive: true, url: url }, {
      enableWorker: false, enableStashBuffer: true, stashInitialSize: 384 * 1024,
      liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: 6, liveBufferLatencyMinRemain: 1.5,
      lazyLoad: false, autoCleanupSourceBuffer: true
    });
    mp.on(mpegts.Events.ERROR, function (type, detail) { fail(String(detail || type)); });
    mp.attachMediaElement(vid);
    vid.onplaying = ok;
    mp.load();
    var p = mp.play(); if (p && p.catch) p.catch(function () {});
  }

  function runHls(url, ok, fail) {
    useVideo();
    hls = new Hls({ maxBufferLength: 20, liveSyncDurationCount: 3, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 2 });
    hls.on(Hls.Events.ERROR, function (ev, data) {
      if (!data.fatal) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); return; } catch (e) {} }
      fail(data.details);
    });
    hls.on(Hls.Events.MANIFEST_PARSED, function () { var p = vid.play(); if (p && p.catch) p.catch(function () {}); });
    vid.onplaying = ok;
    hls.loadSource(url);
    hls.attachMedia(vid);
  }

  function runNative(url, ok, fail) {
    useVideo();
    vid.onplaying = ok;
    vid.onerror = function () { fail('video ' + (vid.error ? vid.error.code : '')); };
    vid.src = url;
    var p = vid.play(); if (p && p.catch) p.catch(function () {});
  }

  function runAV(url, ok, fail) {
    vid.style.display = 'none'; $('av').style.display = 'block';
    webapis.avplay.open(url);
    webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
    webapis.avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
    webapis.avplay.setListener({
      onbufferingstart: function () { show('spinner', true); },
      onbufferingcomplete: function () { show('spinner', false); },
      onerror: function (e) { fail(String(e)); },
      onstreamcompleted: function () { fail('fim'); }
    });
    webapis.avplay.prepareAsync(function () { webapis.avplay.play(); ok(); }, function (e) { fail(String(e)); });
  }

  // ---------- navegação na emissão ----------
  function zap(d) {
    if (!playList.length) return;
    var i = cur ? indexOfId(playList, cur._id) : -1;
    i = ((i < 0 ? 0 : i + d) + playList.length) % playList.length;
    playChannel(playList[i]);
    if (mode === 'zap') zapSel = i;
    showZap();
  }

  function prevChannel() {
    if (!prev) { showZap(); return; }
    var p = prev;
    playChannel(p.ch, p.cat);
    closeOverlays();
    showZap();
  }

  function numberKey(n) {
    if (numBuf.length >= 4) numBuf = '';
    numBuf += n;
    $('numEntry').textContent = numBuf + (numBuf.length < 3 ? '–' : '');
    show('numEntry', true);
    clearTimeout(numTimer);
    numTimer = setTimeout(commitNumber, 1800);
  }

  function commitNumber() {
    clearTimeout(numTimer);
    var n = parseInt(numBuf, 10); numBuf = '';
    show('numEntry', false);
    var ch = byNum[n];
    if (!ch) { toast('O canal ' + n + ' não existe'); return; }
    closeOverlays();
    playChannel(ch, indexOfId(playList, ch._id) >= 0 ? playCat : 0);
    showZap();
  }

  function exitApp() {
    stopAll();
    try { tizen.application.getCurrentApplication().exit(); } catch (x) { history.back(); }
  }

  // ---------- input ----------
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;

    if (mode === 'login') {
      var el = $(loginFields[loginSel]);
      var typing = el.tagName === 'INPUT' && document.activeElement === el;
      if (typing) {
        if (k === K.ENTER || k === K.DONE || k === K.CANCEL || k === K.DOWN || k === K.UP) {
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
      } else if (k === K.BACK) exitApp();
      e.preventDefault();
      return;
    }

    // a escrever na pesquisa: deixar o teclado do sistema funcionar
    if (document.activeElement === $('searchInput')) {
      if (k === K.ENTER || k === K.DONE || k === K.CANCEL || k === K.DOWN || k === K.UP || k === K.BACK) {
        $('searchInput').blur();
        home.focus = (k === K.DOWN || k === K.ENTER || k === K.DONE) && home.rows.length ? 'rows' : 'input';
        renderHome();
        e.preventDefault();
      }
      return;
    }

    if (k >= 48 && k <= 57) { numberKey(String(k - 48)); e.preventDefault(); return; }
    if (numBuf && k === K.ENTER) { commitNumber(); e.preventDefault(); return; }

    // teclas globais
    if (k === K.GREEN || k === K.G || k === K.H) { if (mode === 'home') { closeOverlays(); showZap(); } else openHome('home'); e.preventDefault(); return; }
    if (k === K.YELLOW || k === K.Y) { openHome('explore'); e.preventDefault(); return; }
    if (k === K.RED || k === K.R) { openHome('search'); e.preventDefault(); return; }

    if (mode === 'home') { homeKey(k); e.preventDefault(); return; }

    if (mode === 'full') {
      switch (k) {
        case K.LEFT: showZap(-1); break;
        case K.RIGHT: showZap(1); break;
        case K.ENTER: case K.INFO: case K.I: showZap(); break;
        case K.UP: openHome('explore'); break;
        case K.DOWN: openList(); break;
        case K.CH_UP: case K.PAGE_UP: zap(1); break;
        case K.CH_DOWN: case K.PAGE_DOWN: zap(-1); break;
        case K.BLUE: case K.B: toggleFav(cur); break;
        case K.BACK: case K.ESC: case K.BACKSPACE: prevChannel(); break;
        default: return;
      }
    } else if (mode === 'zap') {
      armZapTimer();
      switch (k) {
        case K.LEFT: showZap(-1); break;
        case K.RIGHT: showZap(1); break;
        case K.ENTER: {
          var ch = playList[zapSel];
          if (ch && cur && ch._id === cur._id) closeOverlays();
          else { playChannel(ch); renderZap(); }
          break;
        }
        case K.UP: openHome('explore'); break;
        case K.DOWN: openList(); break;
        case K.CH_UP: case K.PAGE_UP: zap(1); break;
        case K.CH_DOWN: case K.PAGE_DOWN: zap(-1); break;
        case K.INFO: case K.I: closeOverlays(); break;
        case K.BLUE: case K.B: toggleFav(playList[zapSel]); renderZap(); break;
        case K.BACK: case K.ESC: case K.BACKSPACE: closeOverlays(); break;
        default: return;
      }
    } else if (mode === 'list') {
      switch (k) {
        case K.UP: if (listItems.length) { listSel = (listSel - 1 + listItems.length) % listItems.length; renderList(); } break;
        case K.DOWN: if (listItems.length) { listSel = (listSel + 1) % listItems.length; renderList(); } break;
        case K.CH_UP: case K.PAGE_UP: listSel = Math.max(0, listSel - LIST_ROWS); renderList(); break;
        case K.CH_DOWN: case K.PAGE_DOWN: listSel = Math.min(Math.max(0, listItems.length - 1), listSel + LIST_ROWS); renderList(); break;
        case K.LEFT: setListCat(listCat - 1); renderList(); replay($('chans'), 'from-l', ['from-r']); break;
        case K.RIGHT: setListCat(listCat + 1); renderList(); replay($('chans'), 'from-r', ['from-l']); break;
        case K.ENTER: {
          var c2 = listItems[listSel];
          if (!c2) break;
          closeOverlays();
          if (!cur || c2._id !== cur._id) playChannel(c2, listCat);
          showZap();
          break;
        }
        case K.BLUE: case K.B: toggleFav(listItems[listSel]); if (categories[listCat].category_id === '__fav') setListCat(listCat); renderList(); break;
        case K.BACK: case K.ESC: case K.BACKSPACE: closeOverlays(); break;
        default: return;
      }
    }
    e.preventDefault();
  });

  // ---------- movimento ----------
  // Corre depois do handler principal (já com o DOM redesenhado):
  //  - body.kb durante ~180 ms após uma tecla → o foco novo "assenta" (só em navegação, não em redesenhos de EPG)
  //  - body.rapid enquanto a tecla está premida → sem animações, zapping/scroll instantâneo
  //  - OK → pequeno "press" no elemento focado
  var kbTimer = null;
  document.addEventListener('keydown', function (e) {
    var b = document.body;
    b.classList.toggle('rapid', !!e.repeat);
    b.classList.remove('kb'); void b.offsetWidth; b.classList.add('kb');
    clearTimeout(kbTimer);
    kbTimer = setTimeout(function () { b.classList.remove('kb'); b.classList.remove('rapid'); }, 180);
    if (e.keyCode === K.ENTER && !e.repeat) {
      var el = document.querySelector('#zap:not(.hidden) .card.sel .tile, #home:not(.hidden) .card.sel .tile, ' +
        '#list:not(.hidden) #chans li.sel, #home:not(.hidden) #setList li.sel, #home:not(.hidden) #nav .ni.foc, #login:not(.hidden) .focused');
      if (el) { el.classList.remove('pressing'); void el.offsetWidth; el.classList.add('pressing');
        setTimeout(function () { el.classList.remove('pressing'); }, 160); }
    }
  });

  // ---------- arranque ----------
  window.addEventListener('load', function () {
    vid = $('vid');
    hasAV = !!(typeof webapis !== 'undefined' && webapis.avplay && webapis.avplay.open);
    registerKeys();
    $('searchInput').addEventListener('input', function () {
      home.query = $('searchInput').value;
      home.rows = buildRows('search'); home.rowSel = 0;
      renderHome();
    });
    setInterval(function () {
      updatePill();
      if (mode === 'zap') renderZap();
    }, 30000);
    updatePill();
    cfg = load(STORE, null);
    if (cfg && cfg.server) loadData(); else showLogin();
  });
})();
