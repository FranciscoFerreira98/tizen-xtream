/* Xtream Player — módulo TizenBrew (v2.0)
 *
 * Interface para TV desenhada a partir das guias de 10 pés (Android TV / Google TV, Fire TV,
 * Samsung Tizen, Apple tvOS "live viewing apps"):
 *  - Emissão: barra de informação com Agora/A seguir + faixa de canais vizinhos (‹ › e OK)
 *             ▼ lista de canais em duas colunas (temáticas | canais) · ▲ guia TV
 *             CH± muda logo de canal · números vão ao canal · Back volta ao canal anterior
 *  - Menu (verde): menu lateral com Pesquisar · Para si · Guia TV · Explorar · Favoritos · Definições
 *  - Pesquisa com teclado no ecrã (sem depender do teclado do sistema).
 * Reprodução: AVPlay (se existir) → mpegts.js (TS via MSE) → hls.js → <video> nativo,
 * diretamente ou através do proxy local (service/service.js).
 */
(function () {
  'use strict';

  var PROXY = 'http://127.0.0.1:8092/';
  var STORE = 'xtream_cfg_v1';
  var VERSION = '2.4.1';
  var LIST_ROWS = 7, CAT_ROWS = 11, GUIDE_ROWS = 6;
  var ZAP_MS = 8000;
  var MPA_MS = 5000;                   // som MPEG (MP2): se a imagem não arranca em 5 s, a TV não o descodifica
  var NODATA_MS = 9000;                // tentativa sem receber nada → passa ao método seguinte
  var DATA_MS = 14000;                 // já chegam dados: tempo extra para aparecer imagem
  var SLOW_MS = 4000;                  // mostra o estado por baixo do spinner
  var WARN_MS = 12000;                 // aviso "está a demorar"
  var GIVEUP_MS = 60000;               // desiste e mostra "Sem sinal" (nunca fica em loading eterno)
  var STALL_MS = 12000;                // imagem parada há este tempo → volta a ligar
  var GUIDE_SPAN = 2 * 3600000;        // janela do guia: 2 h
  var GUIDE_W = 1240;                  // largura da linha temporal (px)

  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, BACKSPACE: 8,
    CH_UP: 427, CH_DOWN: 428, PAGE_UP: 33, PAGE_DOWN: 34, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, INFO: 457, DONE: 65376, CANCEL: 65385,
    // teclado do PC (para testes): r g y b i h
    R: 82, G: 71, Y: 89, B: 66, I: 73, H: 72 };

  var ICONS = {
    heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    search: 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    guide: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
    apps: 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z',
    tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
    refresh: 'M17.65 6.35A7.958 7.958 0 0012 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0112 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    history: 'M13 3a9 9 0 00-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0013 21a9 9 0 000-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
    info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
    warn: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
    del: 'M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-3 12.59L17.59 17 14 13.41 10.41 17 9 15.59 12.59 12 9 8.41 10.41 7 14 10.59 17.59 7 19 8.41 15.41 12 19 15.59z',
    space: 'M18 9v4H6V9H4v6h16V9z',
    clear: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    user: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    tv: 'M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    play: 'M8 5v14l11-7z',
    list: 'M3 14h4v-4H3v4zm0 5h4v-4H3v4zM3 9h4V5H3v4zm5 5h13v-4H8v4zm0 5h13v-4H8v4zM8 5v4h13V5H8z'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24"><path d="' + ICONS[n] + '"/></svg>'; }

  var $ = function (id) { return document.getElementById(id); };
  var cfg = null, userInfo = null;
  var categories = [], realCats = [], allStreams = [], byNum = {}, byId = {}, catCount = {};
  var favs = [], recents = [];
  var mode = 'login';                 // login | full | zap | list | home
  var playList = [], playCat = 0, cur = null, prev = null;
  var numBuf = '', numTimer = null, toastTimer = null, zapTimer = null, epgTimer = null;
  var hasAV = false, proxyOK = false, useProxyApi = null;

  // ---------- utilitários ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(d) { d = new Date(d); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function dateLabel(d) { d = d || new Date(); return DIAS[d.getDay()] + ', ' + d.getDate() + ' ' + MESES[d.getMonth()]; }
  function cleanName(n) { return String(n || '').replace(/^\s*[A-Z]{2,4}\s*[:|]\s*/, '').trim(); }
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
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function dur(ms) {
    var m = Math.max(0, Math.round(ms / 60000));
    return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60 ? pad(m % 60) + ' min' : '') : m + ' min';
  }

  function toast(t, ms, ic) {
    $('toast').innerHTML = icon(ic || 'info') + '<span>' + esc(t) + '</span>';
    show('toast', false); void $('toast').offsetWidth; show('toast', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { show('toast', false); }, ms || 2600);
  }

  // teclas de ajuda: [['ok','Ver'], ['lr','Canais'], ['blue','Favorito']]
  var KEYCAP = { ok: 'OK', lr: '◀ ▶', ud: '▲ ▼', up: '▲', down: '▼', left: '◀', right: '▶', back: '↩', ch: 'CH ±', num: '0–9', hold: 'Manter OK', play: '▶‖' };
  function hints(list) {
    return list.map(function (h) {
      var k = h[0], cap = /^(red|green|yellow|blue)$/.test(k) ? '<span class="key dot ' + k + '"></span>' : '<span class="key">' + KEYCAP[k] + '</span>';
      return '<span class="h">' + cap + esc(h[1]) + '</span>';
    }).join('');
  }

  function registerKeys() {
    var keys = ['ChannelUp', 'ChannelDown', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow',
      'ColorF3Blue', 'MediaPlayPause', 'MediaPlay', 'MediaPause', 'Info', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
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
    epgPending[id] = api('get_short_epg&stream_id=' + id + '&limit=8').then(function (r) {
      var list = ((r && r.epg_listings) || []).map(function (e) {
        return { title: b64(e.title), desc: b64(e.description), start: +e.start_timestamp * 1000, end: +e.stop_timestamp * 1000 };
      }).filter(function (e) { return e.start && e.end > e.start; })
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
  function progress(p) { return p ? clamp((Date.now() - p.start) / (p.end - p.start) * 100, 0, 100) : 0; }
  function remaining(p) { return 'faltam ' + dur(p.end - Date.now()); }

  // carrega EPG dos elementos visíveis (com atraso para não disparar durante o scroll)
  function loadEpgFor(chs, redraw) {
    clearTimeout(epgTimer);
    epgTimer = setTimeout(function () {
      chs.forEach(function (ch) {
        if (ch && !epgFresh(ch)) getEpg(ch).then(function () { softRedraw(redraw); });
      });
    }, 250);
  }
  var softTimer = null, softFns = [];
  function softRedraw(fn) {
    if (softFns.indexOf(fn) < 0) softFns.push(fn);
    if (softTimer) return;
    softTimer = setTimeout(function () {
      var fns = softFns; softFns = []; softTimer = null;
      fns.forEach(function (f) { f(); });
    }, 150);
  }

  // ---------- logótipos ----------
  var badLogo = {};
  function hue(ch) {
    var s = ch._name || '', h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return 'linear-gradient(135deg,hsl(' + h + ',52%,40%),hsl(' + ((h + 40) % 360) + ',55%,24%))';
  }
  function iniHTML(ch) { return '<span class="ini" style="background:' + hue(ch) + '">' + esc(ch._name) + '</span>'; }
  function logoHTML(ch) {
    var u = ch.stream_icon;
    if (!u || badLogo[u]) return iniHTML(ch);
    return '<img src="' + esc(u) + '" data-n="' + esc(ch._name) + '" data-c="' + hue(ch) + '" onerror="xpLogoErr(this)">';
  }
  window.xpLogoErr = function (img) {
    badLogo[img.getAttribute('src')] = 1;
    var s = document.createElement('span');
    s.className = 'ini'; s.style.background = img.getAttribute('data-c'); s.textContent = img.getAttribute('data-n');
    if (img.parentNode) img.parentNode.replaceChild(s, img);
  };

  // ---------- login ----------
  var loginFields = ['f-server', 'f-user', 'f-pass', 'f-format', 'f-go'];
  var loginSel = 0, loginFormat = 'ts', loginBusy = false;

  function showLogin(msg, isErr) {
    stopAll();
    hideAll();
    mode = 'login';   // depois do hideAll (closeOverlays põe mode = 'full')
    show('main', false); show('splash', false); show('login', true);
    if (cfg) { $('server').value = cfg.server; $('user').value = cfg.user; $('pass').value = cfg.pass; loginFormat = cfg.format || 'ts'; }
    setLoginMsg(msg || '', isErr);
    renderFormat();
    focusLogin(cfg && cfg.server ? 4 : 0);
  }
  function setLoginMsg(t, err) { $('loginMsg').textContent = t; $('loginMsg').classList.toggle('err', !!err); }
  function renderFormat() {
    var s = $('f-format').querySelectorAll('[data-v]');
    for (var i = 0; i < s.length; i++) s[i].classList.toggle('on', s[i].getAttribute('data-v') === loginFormat);
  }
  function focusLogin(i) {
    loginSel = clamp(i, 0, loginFields.length - 1);
    loginFields.forEach(function (id, n) { $(id).classList.toggle('focused', n === loginSel); });
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function loginInput() { var f = $(loginFields[loginSel]); return f.querySelector('input'); }

  function normServer(s) {
    s = (s || '').trim().replace(/\/+$/, '');
    if (s && !/^https?:\/\//i.test(s)) s = 'http://' + s;
    return s;
  }

  function doLogin() {
    if (loginBusy) return;
    var c = { server: normServer($('server').value), user: $('user').value.trim(),
      pass: $('pass').value.trim(), format: loginFormat };
    if (!c.server) { setLoginMsg('Falta o endereço do servidor.', true); focusLogin(0); return; }
    if (!c.user) { setLoginMsg('Falta o utilizador.', true); focusLogin(1); return; }
    if (!c.pass) { setLoginMsg('Falta a palavra-passe.', true); focusLogin(2); return; }
    cfg = c; useProxyApi = null;
    loginBusy = true; $('f-go').classList.add('busy'); $('f-go').textContent = 'A ligar…';
    setLoginMsg('');
    api('').then(function (info) {
      if (!info || !info.user_info || String(info.user_info.auth) !== '1') throw new Error('utilizador ou palavra-passe errados');
      userInfo = info.user_info;
      store(STORE, cfg);
      endBusy();
      return loadData();
    }).catch(function (e) { endBusy(); setLoginMsg('Não foi possível entrar: ' + e.message, true); });
    function endBusy() { loginBusy = false; $('f-go').classList.remove('busy'); $('f-go').textContent = 'Entrar'; }
  }

  function loginKey(e) {
    var k = e.keyCode, inp = loginInput();
    var typing = inp && document.activeElement === inp;
    if (typing) {
      if (k === K.ENTER || k === K.DONE || k === K.CANCEL || k === K.DOWN || k === K.UP) {
        inp.blur(); focusLogin(loginSel + (k === K.UP ? -1 : 1));
        e.preventDefault();
      }
      return;
    }
    var id = loginFields[loginSel];
    if (k === K.DOWN) focusLogin(loginSel + 1);
    else if (k === K.UP) focusLogin(loginSel - 1);
    else if ((k === K.LEFT || k === K.RIGHT) && id === 'f-format') { loginFormat = k === K.LEFT ? 'ts' : 'm3u8'; renderFormat(); }
    else if (k === K.ENTER) {
      if (inp) inp.focus();
      else if (id === 'f-go') doLogin();
      else if (id === 'f-format') { loginFormat = loginFormat === 'ts' ? 'm3u8' : 'ts'; renderFormat(); }
    } else if (k === K.BACK) exitApp();
    e.preventDefault();
  }

  // ---------- dados ----------
  function loadData() {
    show('login', false); show('main', true); show('splash', true);
    mode = 'full';
    return Promise.all([api('get_live_categories'), api('get_live_streams'), checkProxy(),
      userInfo ? null : api('').then(function (i) { userInfo = i && i.user_info; }).catch(function () {})]).then(function (res) {
      var cats = res[0] || [], streams = res[1] || [];
      allStreams = streams.sort(function (a, b) { return (+a.num || 0) - (+b.num || 0); });
      byNum = {}; byId = {}; catCount = {};
      allStreams.forEach(function (s, i) {
        s._n = +s.num || (i + 1); s._id = String(s.stream_id); s._name = cleanName(s.name); s._f = fold(s.name);
        byNum[s._n] = s; byId[s._id] = s;
        catCount[s.category_id] = (catCount[s.category_id] || 0) + 1;
      });
      realCats = cats.filter(function (c) { return catCount[c.category_id]; });
      categories = [{ category_id: '__all', category_name: 'Todos os canais' },
        { category_id: '__fav', category_name: 'Favoritos' }].concat(realCats);
      favs = load(STORE + '_favs', []).filter(function (id) { return byId[id]; });
      recents = load(STORE + '_recent', []).filter(function (id) { return byId[id]; });
      show('splash', false);

      var last = load(STORE + '_last', null);
      var ci = last ? catIndex(last.cat) : 0;
      if (ci < 0) ci = 0;
      var ch = last && byId[String(last.id)];
      if (ch) { playChannel(ch, ci); showZap(); }
      else if (allStreams.length) { playChannel(allStreams[0], 0); openHome('home'); }
      else toast('A lista não tem canais', 5000, 'warn');
    }).catch(function (e) { showLogin('Erro a carregar os canais: ' + e.message, true); });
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
  function countOf(ci) {
    var c = categories[ci];
    if (!c) return 0;
    if (c.category_id === '__all') return allStreams.length;
    if (c.category_id === '__fav') return favs.length;
    return catCount[c.category_id] || 0;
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
    if (i >= 0) { favs.splice(i, 1); toast(ch._name + ' removido dos favoritos', 0, 'heart'); }
    else { favs.push(ch._id); toast(ch._name + ' adicionado aos favoritos', 0, 'heart'); }
    store(STORE + '_favs', favs);
    if (categories[playCat] && categories[playCat].category_id === '__fav') {
      playList = itemsOf(playCat);
      if (!playList.length) { playCat = 0; playList = allStreams; }
    }
  }

  function addRecent(ch) {
    var i = recents.indexOf(ch._id);
    if (i >= 0) recents.splice(i, 1);
    recents.unshift(ch._id);
    if (recents.length > 20) recents.length = 20;
    store(STORE + '_recent', recents);
  }

  // ---------- cartões ----------
  // opts: { size: 'sm'|'xs', sub: false }
  function cardHTML(ch, sel, opts) {
    opts = opts || {};
    var playing = cur && cur._id === ch._id, nn = nowNext(ch), now = nn && nn.now;
    var sub = now ? now.title : (nn ? (catName(ch) || 'Sem programação') : '');
    return '<div class="card' + (opts.size ? ' ' + opts.size : '') + (sel ? ' sel' : '') + '">' +
      '<div class="thumb">' + logoHTML(ch) + '<span class="num">' + ch._n + '</span>' +
      (isFav(ch) ? '<span class="fv">' + icon('heart') + '</span>' : '') +
      (playing ? '<span class="onair">A ver</span>' : '') +
      (now ? '<span class="pb"><i style="width:' + progress(now).toFixed(1) + '%"></i></span>' : '') + '</div>' +
      '<div class="meta"><div class="t">' + esc(ch._name) + '</div>' +
      (opts.sub === false ? '' : '<div class="s">' + esc(sub) + '</div>') + '</div></div>';
  }

  // ---------- barra de informação / zapping ----------
  var zapSel = 0, zapFocus = 'strip', zapAct = 0;
  // ações da barra de informação (▼): tudo o que antes dependia de teclas coloridas
  function zapActions() {
    var ch = playList[zapSel], a = [];
    a.push({ icon: 'heart', label: isFav(ch) ? 'Nos favoritos' : 'Favorito', on: isFav(ch), run: function () { toggleFav(ch); renderZap(); } });
    if (prev) a.push({ icon: 'history', label: 'Canal anterior', run: prevChannel });
    a.push({ icon: 'guide', label: 'Guia TV', run: function () { openGuideAt(ch); } });
    a.push({ icon: 'list', label: 'Lista de canais', run: openList });
    a.push({ icon: 'search', label: 'Pesquisar', run: function () { openHome('search'); } });
    a.push({ icon: 'home', label: 'Menu', run: function () { openHome('home'); } });
    return a;
  }
  function showZap(d) {
    if (!cur) return;
    if (mode !== 'zap') {
      closeOverlays();
      zapSel = Math.max(0, indexOfId(playList, cur._id));
      zapFocus = 'strip';
    }
    mode = 'zap';
    if (d && playList.length) zapSel = (zapSel + d + playList.length) % playList.length;
    show('zap', true);
    renderZap();
    armZapTimer();
  }

  function armZapTimer() {
    clearTimeout(zapTimer);
    zapTimer = setTimeout(function () { if (mode === 'zap') closeOverlays(); }, ZAP_MS);
  }

  var lastError = '';
  // explicação curta para a barra quando um canal falha
  function errorHint() {
    var d = lastErrDetail || '';
    if (/MPEG \(MP2\)/.test(d)) return 'Som MPEG (MP2) que o browser da TV não descodifica, e o leitor nativo também não abriu o canal';
    if (/hvc1|hev1/i.test(d) && /não suportado/.test(d)) return 'Canal em HEVC (H.265) — o leitor nativo da TV também não o abriu';
    if (/HTTP 40[13]|403|401/.test(d)) return 'O servidor recusou a ligação (conta, limite de ligações ou canal bloqueado)';
    if (/HTTP 404|404/.test(d)) return 'O canal não existe no servidor (404)';
    if (/sem resposta/.test(d) && !/sem imagem/.test(d)) return 'O servidor não enviou dados — o canal pode estar em baixo';
    if (/sem imagem|imagem parada/.test(d)) return 'Chegaram dados mas a TV não conseguiu mostrar a imagem' + (mediaDesc ? ' (' + mediaDesc + ')' : '');
    return mediaDesc ? 'Formato: ' + mediaDesc : 'Detalhes em Menu › Definições';
  }
  function renderZap() {
    var ch = playList[zapSel]; if (!ch) return;
    var isCur = cur && ch._id === cur._id;
    var nn = nowNext(ch), now = nn && nn.now, next = nn && nn.next;
    $('zLogo').innerHTML = logoHTML(ch);
    $('zNum').textContent = ch._n;
    $('zName').textContent = ch._name;
    $('zState').innerHTML = (isFav(ch) ? '<span class="tag" style="color:var(--fav);padding:0">' + icon('heart').replace('<svg', '<svg style="width:34px;height:34px"') + '</span>' : '') +
      (isCur ? (lastError ? '<span class="tag err">Sem sinal</span>' : (isLoading() ? '<span class="tag go">A ligar…</span>' : '<span class="tag live">A ver</span>')) : '<span class="tag go">OK para ver</span>');
    var zn = $('zNow');
    zn.className = 'z-now';
    if (isCur && lastError) {
      zn.className = 'z-now err';
      zn.innerHTML = icon('warn') + '<span>' + esc(lastError) + ' · carrega OK para tentar outra vez</span>';
    } else if (now) {
      zn.innerHTML = '<span class="lbl">Agora</span><span class="t">' + esc(now.title) + '</span>' +
        '<span class="tm">' + hhmm(now.start) + ' – ' + hhmm(now.end) + '</span>' +
        '<span class="pbar"><i style="width:' + progress(now).toFixed(1) + '%"></i></span><span class="rm">' + remaining(now) + '</span>';
    } else {
      zn.innerHTML = '<span class="muted">' + (nn ? 'Sem informação de programação' : 'A carregar programação…') + '</span>';
    }
    if (isCur && lastError) $('zNext').innerHTML = '<span class="muted">' + esc(errorHint()) + '</span>';
    else $('zNext').innerHTML = next ? '<span class="lbl">A seguir</span>' + hhmm(next.start) + '  ' + esc(next.title) : '';
    var c = categories[playCat];
    $('zCat').textContent = c && c.category_id !== '__all' ? c.category_name : (catName(ch) || 'Todos os canais');
    $('zDate').textContent = dateLabel();

    // faixa com canais vizinhos, o escolhido ao centro
    var n = playList.length, html = '', items = [], count = Math.min(n, 7), half = Math.floor((count - 1) / 2);
    for (var k = -half; k < count - half; k++) {
      var i = ((zapSel + k) % n + n) % n;
      items.push(playList[i]);
      html += cardHTML(playList[i], k === 0, { size: 'xs', sub: false });
    }
    $('zRow').innerHTML = html;
    var acts = zapActions();
    zapAct = clamp(zapAct, 0, acts.length - 1);
    $('zap').className = zapFocus === 'act' ? 'f-act' : '';
    $('zActs').innerHTML = acts.map(function (a, i) {
      return '<div class="z-act' + (a.on ? ' on' : '') + (zapFocus === 'act' && i === zapAct ? ' sel' : '') + '">' + icon(a.icon) + '<span>' + esc(a.label) + '</span></div>';
    }).join('');
    $('zHints').innerHTML = zapFocus === 'act'
      ? hints([['lr', 'Escolher'], ['ok', 'Confirmar'], ['up', 'Voltar aos canais'], ['back', 'Voltar']])
      : hints([['lr', 'Mudar canal'], ['ok', isCur ? (lastError || (loadState && loadState.slow) ? 'Tentar outra vez' : 'Fechar') : 'Ver canal'],
        ['hold', 'Opções'], ['down', 'Mais ações'], ['up', 'Guia TV'], ['back', 'Fechar']]);
    updateClock();
    loadEpgFor(items, function () { if (mode === 'zap') renderZap(); });
  }

  // ---------- lista de canais (duas colunas) ----------
  var L = { cat: 0, items: [], sel: 0, focus: 'chans' };
  function openList() {
    closeOverlays();
    mode = 'list';
    L.focus = 'chans';
    setListCat(playCat);
    show('list', true);
    renderList();
  }

  function setListCat(ci) {
    L.cat = (ci + categories.length) % categories.length;
    L.items = itemsOf(L.cat);
    var i = cur ? indexOfId(L.items, cur._id) : -1;
    L.sel = i >= 0 ? i : 0;
  }

  function renderList() {
    $('list').className = 'f-' + L.focus;
    // temáticas
    var cs = clamp(L.cat - Math.floor(CAT_ROWS / 2), 0, Math.max(0, categories.length - CAT_ROWS)), ch = '';
    for (var ci = cs; ci < Math.min(categories.length, cs + CAT_ROWS); ci++) {
      ch += '<li class="' + (ci === L.cat ? 'cur' + (L.focus === 'cats' ? ' sel' : '') : '') + '"><span class="nm">' +
        esc(categories[ci].category_name) + '</span><span class="c">' + countOf(ci) + '</span></li>';
    }
    $('lCats').innerHTML = ch;
    // canais
    var c = categories[L.cat];
    $('lCount').textContent = c.category_name + (L.items.length ? ' · ' + (L.sel + 1) + ' de ' + L.items.length : '');
    var start = clamp(L.sel - Math.floor(LIST_ROWS / 2), 0, Math.max(0, L.items.length - LIST_ROWS));
    var html = '', vis = L.items.slice(start, start + LIST_ROWS);
    vis.forEach(function (s, j) {
      var i = start + j, nn = nowNext(s), now = nn && nn.now;
      html += '<li class="' + (i === L.sel && L.focus === 'chans' ? 'sel' : '') + '"><span class="n">' + s._n + '</span>' +
        '<span class="lg">' + logoHTML(s) + '</span>' +
        '<span class="tx"><div class="nm">' + esc(s._name) + '</div>' +
        '<div class="pg">' + (now ? hhmm(now.start) + '  ' + esc(now.title) : (nn ? 'Sem programação' : '')) + '</div>' +
        (now ? '<div class="pbar"><i style="width:' + progress(now).toFixed(1) + '%"></i></div>' : '') +
        '</span>' + (isFav(s) ? '<span class="st">' + icon('heart') + '</span>' : '') +
        (cur && cur._id === s._id ? '<span class="onair">A ver</span>' : '') + '</li>';
    });
    if (!L.items.length) html = '<li class="l-empty">' + (c.category_id === '__fav'
      ? 'Ainda não tens favoritos.<br>Num canal, mantém o OK carregado e escolhe “Adicionar aos favoritos”.' : 'Esta temática não tem canais.') + '</li>';
    $('lChans').innerHTML = html;
    $('lHints').innerHTML = L.focus === 'cats'
      ? hints([['ud', 'Temática'], ['right', 'Canais'], ['back', 'Fechar']])
      : hints([['ud', 'Canal'], ['left', 'Temáticas'], ['ok', 'Ver'], ['hold', 'Favorito e opções'], ['ch', 'Página'], ['back', 'Fechar']]);
    loadEpgFor(vis, function () { if (mode === 'list') renderList(); });
  }

  function listKey(k) {
    if (L.focus === 'cats') {
      switch (k) {
        case K.UP: case K.DOWN:
          setListCat(L.cat + (k === K.UP ? -1 : 1)); renderList(); replay($('lChans'), 'swap'); return;
        case K.RIGHT: case K.ENTER: if (L.items.length) L.focus = 'chans'; break;
        case K.BACK: case K.ESC: case K.BACKSPACE: closeOverlays(); return;
        default: return false;
      }
      renderList(); return;
    }
    var n = L.items.length;
    switch (k) {
      case K.UP: if (n) L.sel = (L.sel - 1 + n) % n; break;
      case K.DOWN: if (n) L.sel = (L.sel + 1) % n; break;
      case K.CH_UP: case K.PAGE_UP: L.sel = Math.max(0, L.sel - LIST_ROWS); break;
      case K.CH_DOWN: case K.PAGE_DOWN: L.sel = Math.min(Math.max(0, n - 1), L.sel + LIST_ROWS); break;
      case K.LEFT: L.focus = 'cats'; break;
      case K.ENTER: {
        var c2 = L.items[L.sel];
        if (!c2) return;
        closeOverlays();
        if (!cur || c2._id !== cur._id) playChannel(c2, L.cat);
        showZap();
        return;
      }
      case K.BLUE: case K.B:
        toggleFav(L.items[L.sel]);
        if (categories[L.cat].category_id === '__fav') { L.items = itemsOf(L.cat); L.sel = clamp(L.sel, 0, Math.max(0, L.items.length - 1)); }
        break;
      case K.BACK: case K.ESC: case K.BACKSPACE: closeOverlays(); return;
      default: return false;
    }
    renderList();
  }

  // ---------- menu ----------
  var NAV = [
    { id: 'search', icon: 'search', label: 'Pesquisar' },
    { id: 'home', icon: 'home', label: 'Para si' },
    { id: 'guide', icon: 'guide', label: 'Guia TV' },
    { id: 'explore', icon: 'apps', label: 'Explorar' },
    { id: 'fav', icon: 'heart', label: 'Favoritos' },
    { id: 'settings', icon: 'gear', label: 'Definições' },
    { id: 'exit', icon: 'logout', label: 'Sair' }
  ];
  var home = { tab: 'home', focus: 'nav', navSel: 1, rows: [], rowSel: 0, setSel: 0, query: '', kr: 0, ki: 0, mem: {} };
  var G = { list: [], sel: 0, pi: 0, t: 0, cat: 0 };   // estado do guia

  function navIndex(id) { for (var i = 0; i < NAV.length; i++) if (NAV[i].id === id) return i; return 1; }

  function openHome(tab, toNav) {
    closeOverlays();
    lastTab = null;
    home.mem = {};
    mode = 'home';
    show('home', true);
    setTab(tab || 'home', !toNav);
  }

  function setTab(tab, enter) {
    if (home.tab !== tab && (home.tab === 'home' || home.tab === 'explore')) home.mem[home.tab] = { rows: home.rows, rowSel: home.rowSel };
    home.tab = tab;
    home.navSel = navIndex(tab);
    var m = home.mem[tab];
    if (m) { home.rows = m.rows; home.rowSel = m.rowSel; }
    else { home.rows = buildRows(tab); home.rowSel = 0; }
    if (tab === 'guide') initGuide();
    home.setSel = 0;
    home.focus = enter ? contentFocus(tab) : 'nav';
    renderHome();
  }

  function contentFocus(tab) {
    if (tab === 'search') return 'kb';
    if (tab === 'settings') return 'settings';
    if (tab === 'guide') return G.list.length ? 'guide' : 'nav';
    return home.rows.length ? 'rows' : 'nav';
  }

  function row(title, items, selId) {
    var sel = selId ? indexOfId(items, selId) : -1;
    return { title: title, items: items, sel: sel >= 0 ? sel : 0 };
  }
  function gridRows(title, items, per) {
    var out = [];
    for (var i = 0; i < items.length; i += per) out.push({ title: i ? '' : title, count: items.length, items: items.slice(i, i + per), sel: 0, grid: true });
    return out;
  }

  function buildRows(tab) {
    var r = [], curId = cur && cur._id;
    if (tab === 'home') {
      var favCh = favs.map(function (id) { return byId[id]; }).filter(Boolean);
      var rec = recents.map(function (id) { return byId[id]; }).filter(function (c) { return c && c._id !== curId; });
      if (rec.length) r.push(row('Continuar a ver', rec, null));
      if (favCh.length) r.push(row('Os meus favoritos', favCh, curId));
      if (cur && cur.category_id) {
        var same = allStreams.filter(function (s) { return s.category_id === cur.category_id; });
        if (same.length > 1) r.push(row('Mais em ' + (catName(cur) || 'esta temática'), same, curId));
      }
      r.push(row('Todos os canais', allStreams, curId));
    } else if (tab === 'explore') {
      realCats.forEach(function (c) {
        r.push(row(c.category_name, allStreams.filter(function (s) { return s.category_id === c.category_id; }), curId));
      });
    } else if (tab === 'fav') {
      r = gridRows('', favs.map(function (id) { return byId[id]; }).filter(Boolean), 4);
    } else if (tab === 'search') {
      var q = fold(home.query).trim();
      if (q) {
        var res = allStreams.filter(function (s) { return s._f.indexOf(q) >= 0 || String(s._n) === q; });
        var rank = function (c) { return String(c._n) === q ? 0 : (c._f.indexOf(q) === 0 ? 1 : 2); };
        res.sort(function (a, b) { return rank(a) - rank(b); });
        r = gridRows(res.length + ' resultado' + (res.length === 1 ? '' : 's'), res.slice(0, 120), 3);
      } else {
        var rc = recents.map(function (id) { return byId[id]; }).filter(Boolean).slice(0, 9);
        r = gridRows('Vistos recentemente', rc, 3);
      }
    }
    return r;
  }

  function renderNav() {
    $('railItems').innerHTML = NAV.map(function (n, i) {
      var cls = 'ni' + (n.id === 'exit' ? ' exit' : '') + (n.id === home.tab ? ' on' : '') + (home.focus === 'nav' && i === home.navSel ? ' foc' : '');
      return '<div class="' + cls + '">' + icon(n.icon) + '<span class="lb">' + esc(n.label) + '</span></div>';
    }).join('');
  }

  var lastTab = null;
  function renderHome() {
    var tab = home.tab, f = home.focus;
    var heroOn = tab === 'home' && cur && (f === 'nav' || home.rowSel === 0);
    $('home').className = 't-' + tab + (f === 'nav' ? ' nav-open' : '') + (tab === 'home' && !heroOn ? ' scrolled' : '');
    renderNav();
    $('hTitle').textContent = NAV[navIndex(tab)].label;
    $('hNow').innerHTML = cur ? 'A ver <b>' + cur._n + ' · ' + esc(cur._name) + '</b>' : '';

    show('hero', heroOn);
    if (heroOn) renderHero();
    show('search', tab === 'search');
    if (tab === 'search') renderSearch();
    show('guide', tab === 'guide');
    if (tab === 'guide') renderGuide();
    show('settings', tab === 'settings');
    if (tab === 'settings') renderSettings();

    var rowsOn = tab === 'home' || tab === 'explore' || tab === 'fav' || (tab === 'search' && home.rows.length);
    show('rows', rowsOn);
    if (rowsOn) renderRows(heroOn ? 560 : 160);

    var em = '';
    if (tab === 'fav' && !home.rows.length) em = emptyHTML('heart', 'Ainda sem favoritos',
      'Em qualquer canal, mantém o <span class="key">OK</span> carregado e escolhe “Adicionar aos favoritos”. Também podes usar <span class="key">▼</span> na barra de informação.');
    if (tab === 'search' && !home.rows.length && home.query) em = emptyHTML('search', 'Sem resultados',
      'Nenhum canal com “' + esc(home.query) + '”. Experimenta outro nome ou o número do canal.');
    $('empty').innerHTML = em; show('empty', !!em);
    $('empty').style.left = tab === 'search' ? '640px' : '';
    $('empty').style.width = tab === 'search' ? '1000px' : '';

    if (tab !== lastTab) {
      if (lastTab !== null) ['rows', 'guide', 'settings', 'search', 'hero', 'empty'].forEach(function (id) { replay($(id), 'swap'); });
      lastTab = tab;
    }
    updateClock();
  }
  function emptyHTML(ic, t, s) {
    return '<div class="em-ic">' + icon(ic) + '</div><div class="em-t">' + esc(t) + '</div><div class="em-s">' + s + '</div>';
  }

  function renderHero() {
    var nn = nowNext(cur), now = nn && nn.now, next = nn && nn.next;
    $('hero').innerHTML = '<div class="hr-lbl"><span class="tag live">Em direto</span><span>' + cur._n + ' · ' + esc(cur._name) + '</span></div>' +
      '<div class="hr-t">' + esc(now ? now.title : cur._name) + '</div>' +
      '<div class="hr-meta">' + (now ? '<span>' + hhmm(now.start) + ' – ' + hhmm(now.end) + '</span><span class="pbar"><i style="width:' +
        progress(now).toFixed(1) + '%"></i></span><span>' + remaining(now) + '</span>' : '<span>' + esc(catName(cur) || 'A ver agora') + '</span>') +
      (next ? '<span class="nx">·  A seguir ' + hhmm(next.start) + ' ' + esc(next.title) + '</span>' : '') + '</div>' +
      (now && now.desc ? '<div class="hr-d">' + esc(now.desc) + '</div>' : '');
    if (!nn) getEpg(cur).then(function () { if (mode === 'home') softRedraw(renderHome); });
  }

  // linhas de cartões; a linha com foco fica sempre no topo (padrão Google TV)
  function renderRows(top) {
    var tab = home.tab, el = $('rows');
    el.style.top = (top - 16) + 'px';
    var html = '', epgList = [], focusRows = home.focus === 'rows';
    var grid = home.rows[0] && home.rows[0].grid;
    var first = focusRows ? (grid ? Math.max(0, home.rowSel - 1) : home.rowSel) : 0;
    if (tab === 'home' && top > 200) first = 0;
    var size = tab === 'search' ? 'sm' : '', cw = size === 'sm' ? 332 : 380;
    var vis = Math.floor((tab === 'search' ? 1000 : 1600) / cw);
    var maxRows = Math.ceil((1080 - top) / (size ? 280 : 300)) + 1;
    for (var ri = first; ri < Math.min(home.rows.length, first + maxRows); ri++) {
      var R = home.rows[ri], fr = focusRows && ri === home.rowSel;
      var start = R.grid ? 0 : clamp(R.sel - 1, 0, Math.max(0, R.items.length - vis));
      var end = Math.min(R.items.length, start + vis + 1);
      html += '<div class="row' + (fr ? ' focus' : '') + (R.grid ? ' grid' : '') + '"><div class="row-t">' +
        (R.title ? esc(R.title) + (R.grid ? '' : '<span class="rc">' + R.items.length + '</span>') : '') + '</div><div class="row-c">';
      for (var i = start; i < end; i++) {
        html += cardHTML(R.items[i], fr && i === R.sel, { size: size });
        if (ri - first < 3) epgList.push(R.items[i]);
      }
      html += '</div></div>';
    }
    el.innerHTML = html;
    loadEpgFor(epgList, function () { if (mode === 'home') renderHome(); });
  }

  // ---------- pesquisa (teclado no ecrã) ----------
  var KB = (function () {
    var rows = ['abcdef', 'ghijkl', 'mnopqr', 'stuvwx', 'yz0123', '456789'].map(function (r) {
      return r.split('').map(function (ch, i) { return { k: ch, c: i, w: 1 }; });
    });
    rows.push([{ k: 'space', c: 0, w: 2 }, { k: 'del', c: 2, w: 2 }, { k: 'clear', c: 4, w: 2 }]);
    return rows;
  })();
  var KB_LABEL = { space: 'Espaço', del: 'Apagar', clear: 'Limpar' };

  function renderSearch() {
    $('sQuery').innerHTML = icon('search') + (home.query ? '<span>' + esc(home.query) + '</span>' : '<span class="ph">Nome ou número do canal</span>') +
      (home.focus === 'kb' ? '<span class="caret"></span>' : '');
    $('kb').innerHTML = KB.map(function (r, ri) {
      return '<div class="kb-row">' + r.map(function (key, i) {
        var sel = home.focus === 'kb' && ri === home.kr && i === home.ki;
        return '<div class="key-b' + (key.w > 1 ? ' w2' : '') + (sel ? ' sel' : '') + '">' +
          (key.w > 1 ? icon(key.k) + '<span>' + KB_LABEL[key.k] + '</span>' : key.k) + '</div>';
      }).join('') + '</div>';
    }).join('');
  }

  function kbKey(k) {
    var r = KB[home.kr], key = r[home.ki];
    if (k === K.LEFT) { if (home.ki > 0) home.ki--; else home.focus = 'nav'; }
    else if (k === K.RIGHT) { if (home.ki < r.length - 1) home.ki++; else if (home.rows.length) { home.focus = 'rows'; home.rowSel = 0; home.rows[0].sel = 0; } }
    else if (k === K.UP || k === K.DOWN) {
      var nr = home.kr + (k === K.UP ? -1 : 1);
      if (nr < 0 || nr >= KB.length) return;
      var center = key.c + (key.w - 1) / 2;
      home.kr = nr;
      for (var i = 0; i < KB[nr].length; i++) if (KB[nr][i].c <= center && center < KB[nr][i].c + KB[nr][i].w) { home.ki = i; break; }
    } else if (k === K.ENTER) {
      if (key.k === 'space') typeQuery(' ');
      else if (key.k === 'del') typeQuery(null);
      else if (key.k === 'clear') { home.query = ''; refreshSearch(); }
      else typeQuery(key.k);
      return;
    } else if (k === K.BACK || k === K.ESC || k === K.BACKSPACE) {
      if (home.query && k !== K.BACK) { typeQuery(null); return; }
      home.focus = 'nav';
    } else return false;
    renderHome();
  }
  function typeQuery(ch) {
    if (ch === null) home.query = home.query.slice(0, -1);
    else if (home.query.length < 30 && !(ch === ' ' && (!home.query || / $/.test(home.query)))) home.query += ch;
    refreshSearch();
  }
  function refreshSearch() { home.rows = buildRows('search'); home.rowSel = 0; renderHome(); }

  // ---------- guia TV (EPG em grelha) ----------
  function initGuide() {
    G.cat = playCat;
    G.list = playList.length ? playList : allStreams;
    G.sel = Math.max(0, cur ? indexOfId(G.list, cur._id) : 0);
    G.t = Date.now();
    G.pi = -1;
  }
  function guideStart() { var h = 30 * 60000, now = Date.now(); return Math.floor(now / h) * h; }
  // programas visíveis de um canal na janela (ou um bloco "sem informação")
  function guideProgs(ch, w0, w1) {
    var c = epgCache[ch.stream_id], out = [];
    if (c) c.list.forEach(function (p) { if (p.end > w0 && p.start < w1) out.push(p); });
    if (!out.length) out.push({ none: true, loading: !c, title: c ? 'Sem informação de programação' : 'A carregar…', start: w0, end: w1 });
    return out;
  }
  function progAt(list, t) {
    for (var i = 0; i < list.length; i++) if (list[i].start <= t && t < list[i].end) return i;
    return t < list[0].start ? 0 : list.length - 1;
  }

  function renderGuide() {
    var w0 = guideStart(), w1 = w0 + GUIDE_SPAN, px = GUIDE_W / GUIDE_SPAN, now = Date.now();
    var n = G.list.length, start = clamp(G.sel - 1, 0, Math.max(0, n - GUIDE_ROWS));
    var focus = home.focus === 'guide', rowsHtml = '', vis = [];
    var selProg = null, selCh = G.list[G.sel];
    for (var i = start; i < Math.min(n, start + GUIDE_ROWS); i++) {
      var ch = G.list[i], progs = guideProgs(ch, w0, w1), isSel = i === G.sel;
      vis.push(ch);
      if (isSel) {
        if (G.pi < 0 || G.pi >= progs.length) G.pi = progAt(progs, Math.max(G.t, now));
        selProg = progs[G.pi];
      }
      var ph = progs.map(function (p, pi) {
        var l = Math.max(0, (p.start - w0) * px), r = Math.min(GUIDE_W, (p.end - w0) * px), wd = r - l - 6;
        if (wd < 20 && !(focus && isSel && pi === G.pi)) return '';
        wd = Math.max(20, wd);
        var cls = 'prog' + (p.none ? ' none' : '') + (!p.none && p.start <= now && now < p.end ? ' now' : '') + (focus && isSel && pi === G.pi ? ' sel' : '');
        return '<div class="' + cls + '" style="left:' + l.toFixed(0) + 'px;width:' + wd.toFixed(0) + 'px"><div class="pt">' + esc(p.title) + '</div>' +
          (!p.none && wd > 150 ? '<div class="ps">' + hhmm(p.start) + ' – ' + hhmm(p.end) + '</div>' : '') + '</div>';
      }).join('');
      rowsHtml += '<div class="g-row' + (isSel ? ' focus' : '') + (cur && cur._id === ch._id ? ' cur' : '') + '"><div class="g-chan"><span class="n">' + ch._n + '</span>' +
        '<span class="lg">' + logoHTML(ch) + '</span><span class="nm">' + esc(ch._name) + '</span></div><div class="g-tl">' + ph + '</div></div>';
    }
    var times = '';
    for (var t = w0; t < w1; t += 30 * 60000) times += '<span style="left:' + ((t - w0) * px).toFixed(0) + 'px">' + hhmm(t) + '</span>';
    var nowX = 360 + (now - w0) * px;
    var info = '';
    if (selCh) {
      var p = selProg || {};
      var c = categories[G.cat];
      info = '<div class="g-ch">' + selCh._n + ' · ' + esc(selCh._name) +
        (c ? '<span class="chip">' + esc(c.category_name) + '</span>' : '') +
        (!p.none && p.start <= now && now < p.end ? '<span class="tag live">Agora</span>' : '') + '</div>' +
        '<div class="g-t">' + esc(p.none ? selCh._name : p.title) + '</div>' +
        '<div class="g-m">' + (p.none ? esc(p.title) : hhmm(p.start) + ' – ' + hhmm(p.end) + '  ·  ' + dur(p.end - p.start) +
          (p.start <= now && now < p.end ? '  ·  ' + remaining(p) : (p.start > now ? '  ·  começa daqui a ' + dur(p.start - now) : ''))) + '</div>' +
        (p.desc ? '<div class="g-d">' + esc(p.desc) + '</div>' : '');
    }
    $('guide').innerHTML = '<div class="g-info">' + info + '</div><div class="g-grid"><div class="g-times">' + times + '</div>' +
      rowsHtml + '<div class="g-nowline" style="left:' + nowX.toFixed(0) + 'px;top:50px"></div></div>' +
      '<div class="hints" style="position:absolute;bottom:' + 54 + 'px;left:0">' +
      hints([['ud', 'Canal'], ['lr', 'Programa'], ['ok', 'Ver canal'], ['hold', 'Opções'], ['ch', 'Página'], ['back', 'Menu']]) + '</div>';
    loadEpgFor(vis, function () { if (mode === 'home' && home.tab === 'guide') renderHome(); });
  }

  function guideKey(k) {
    var n = G.list.length, w0 = guideStart(), w1 = w0 + GUIDE_SPAN, ch = G.list[G.sel];
    var progs = ch ? guideProgs(ch, w0, w1) : [];
    var cp = progs[G.pi] || progs[0];
    function moveRow(d) {
      var t = cp ? Math.max(cp.start, Date.now(), w0) : Date.now();
      G.sel = clamp(G.sel + d, 0, n - 1); G.t = t; G.pi = -1;
    }
    switch (k) {
      case K.UP: if (G.sel > 0) moveRow(-1); break;
      case K.DOWN: if (G.sel < n - 1) moveRow(1); break;
      case K.CH_UP: case K.PAGE_UP: moveRow(-GUIDE_ROWS); break;
      case K.CH_DOWN: case K.PAGE_DOWN: moveRow(GUIDE_ROWS); break;
      case K.LEFT: if (G.pi > 0) { G.pi--; G.t = progs[G.pi].start; } else home.focus = 'nav'; break;
      case K.RIGHT: if (G.pi < progs.length - 1) { G.pi++; G.t = progs[G.pi].start; } break;
      case K.ENTER:
        if (!ch) return;
        closeOverlays();
        if (!cur || cur._id !== ch._id) playChannel(ch, G.cat);
        showZap();
        return;
      case K.BLUE: case K.B: toggleFav(ch); break;
      case K.BACK: case K.ESC: case K.BACKSPACE: home.focus = 'nav'; break;
      default: return false;
    }
    renderHome();
  }

  // ---------- definições ----------
  var logoutArmed = 0;
  function envInfo() {
    var a = [];
    a.push('webapis ' + (typeof webapis !== 'undefined' ? (webapis.avplay ? 'avplay' : 'sem avplay') : 'não'));
    a.push('tizen ' + (typeof tizen !== 'undefined' ? 'sim' : 'não'));
    a.push('MSE ' + (window.MediaSource ? 'sim' : 'não'));
    try { a.push('mpeg ' + (MediaSource.isTypeSupported('audio/mpeg') ? 'sim' : 'não')); } catch (e) {}
    a.push('som MP2 por software ' + (typeof SwAudio !== 'undefined' && SwAudio.supported() ? 'sim' : 'não'));
    var m = /Chrome\/(\d+)/.exec(navigator.userAgent), t = /Tizen ?([\d.]+)/.exec(navigator.userAgent);
    if (t) a.push('Tizen ' + t[1]);
    if (m) a.push('Chrome ' + m[1]);
    return a.join(' · ');
  }
  var ENGINES = { auto: 'Automático', native: 'Nativo', mpegts: 'mpegts.js', hls: 'hls.js' };
  function settingsItems() {
    return [
      { id: 'format', icon: 'tune', label: 'Formato do stream', desc: 'TS é mais compatível; HLS pode ajudar em redes instáveis', value: cfg.format === 'm3u8' ? 'HLS' : 'TS' },
      { id: 'engine', icon: 'tune', label: 'Leitor', desc: 'Automático escolhe o melhor por canal; Nativo usa o descodificador da TV (bom para FHD/HEVC)', value: ENGINES[cfg.engine || 'auto'] },
      { id: 'reload', icon: 'refresh', label: 'Atualizar lista de canais', desc: 'Volta a carregar canais, temáticas e programação' },
      { id: 'clear', icon: 'history', label: 'Limpar vistos recentemente', desc: recents.length + ' canais no histórico' },
      { id: 'logout', icon: 'logout', label: 'Terminar sessão', danger: true,
        desc: Date.now() - logoutArmed < 4000 ? 'Carrega OK outra vez para confirmar' : 'Apaga os dados de acesso desta TV' }
    ];
  }
  function renderSettings() {
    $('setList').innerHTML = settingsItems().map(function (it, i) {
      return '<li class="set-item' + (it.danger ? ' danger' : '') + (home.focus === 'settings' && i === home.setSel ? ' sel' : '') + '">' + icon(it.icon) +
        '<div class="tx"><div class="l">' + esc(it.label) + '</div><div class="d">' + esc(it.desc) + '</div></div>' +
        (it.value ? '<span class="v">' + esc(it.value) + '</span>' : '') + '</li>';
    }).join('');
    var u = userInfo || {}, exp = u.exp_date ? new Date(+u.exp_date * 1000) : null, host = '';
    try { host = cfg.server.replace(/^https?:\/\//, ''); } catch (e) {}
    var ac = $('account');
    ac.className = 'acct' + (home.focus === 'acct' ? ' sel' : '');
    ac.innerHTML = '<h3>' + icon('user') + 'Conta' +
      '<span class="acct-hint">' + (home.focus === 'acct' ? '<span class="key">▲▼</span> percorrer <span class="key">◀</span> voltar' : '<span class="key">▶</span> ler tudo') + '</span></h3><dl>' +
      '<dt>Utilizador</dt><dd>' + esc(cfg.user) + '</dd>' +
      '<dt>Servidor</dt><dd>' + esc(host) + '</dd>' +
      (exp ? '<dt>Válida até</dt><dd>' + exp.getDate() + ' ' + MESES[exp.getMonth()] + ' ' + exp.getFullYear() + '</dd>' : '') +
      (u.max_connections ? '<dt>Ligações</dt><dd>' + esc((u.active_cons || 0) + ' de ' + u.max_connections) + '</dd>' : '') +
      '<dt>Canais</dt><dd>' + allStreams.length + ' em ' + realCats.length + ' temáticas</dd>' +
      '<dt>Leitor</dt><dd>' + esc((cur && chanMethod[cur._id]) || lastMethod || '—') + ' · proxy ' + (proxyOK ? 'ativo' : 'inativo') + '</dd>' +
      (mediaDesc ? '<dt>Formato</dt><dd>' + esc(mediaDesc) + '</dd>' : '') +
      '<dt>Ambiente</dt><dd style="white-space:normal;font-size:22px;color:var(--tx2)">' + esc(envInfo()) + '</dd>' +
      (lastErrDetail ? '<dt>Último erro</dt><dd style="white-space:normal;font-size:22px;color:var(--tx2)">' +
        esc(lastErrDetail).split(/ · (?=[a-z0-9-]+: )/).join('<br>') + '</dd>' : '') +
      '<dt>Versão</dt><dd>' + VERSION + '</dd></dl>';
    ac.scrollTop = home.acctScroll || 0;
    home.acctScroll = ac.scrollTop;   // fica no limite se o texto encolheu
  }
  function runSetting(id) {
    if (id === 'format') {
      cfg.format = cfg.format === 'm3u8' ? 'ts' : 'm3u8'; store(STORE, cfg);
      lastMethod = null; store(STORE + '_method', null); chanMethod = {}; store(STORE + '_cm', chanMethod);
      toast('Formato: ' + (cfg.format === 'm3u8' ? 'HLS (m3u8)' : 'TS'), 0, 'tune');
      if (cur) start(cur);
    } else if (id === 'engine') {
      var ks = Object.keys(ENGINES), e = ks[(ks.indexOf(cfg.engine || 'auto') + 1) % ks.length];
      cfg.engine = e; store(STORE, cfg);
      chanMethod = {}; store(STORE + '_cm', chanMethod); lastMethod = null; store(STORE + '_method', null);
      toast('Leitor: ' + ENGINES[e], 0, 'tune');
      if (cur) { lastError = ''; retries = 0; start(cur); }
    } else if (id === 'reload') {
      closeOverlays(); epgCache = {}; loadData(); return;
    } else if (id === 'clear') {
      recents = []; store(STORE + '_recent', recents); home.mem = {}; toast('Histórico limpo', 0, 'check');
    } else if (id === 'logout') {
      if (Date.now() - logoutArmed < 4000) {
        try { localStorage.removeItem(STORE); } catch (x) {}
        cur = prev = null; userInfo = null;
        showLogin('Sessão terminada.');
        return;
      }
      logoutArmed = Date.now();
      setTimeout(function () { if (mode === 'home' && home.tab === 'settings') renderHome(); }, 4100);
    }
    renderHome();
  }

  // ---------- teclas do menu ----------
  function isBack(k) { return k === K.BACK || k === K.ESC || k === K.BACKSPACE; }

  function homeKey(k) {
    var f = home.focus;
    if (f === 'nav') {
      if (k === K.UP || k === K.DOWN) {
        var ni = clamp(home.navSel + (k === K.UP ? -1 : 1), 0, NAV.length - 1);
        if (ni !== home.navSel) {
          if (NAV[ni].id === 'exit') { home.navSel = ni; renderNav(); }
          else setTab(NAV[ni].id, false);
        }
      } else if (NAV[home.navSel].id === 'exit') {
        if (k === K.ENTER || k === K.RIGHT) confirmExit();
        else if (isBack(k)) closeOverlays();
      } else if (k === K.RIGHT || k === K.ENTER) {
        home.focus = contentFocus(home.tab);
        if (home.focus === 'rows' && home.tab === 'home') home.rowSel = 0;
        renderHome();
      } else if (isBack(k)) closeOverlays();
      return;
    }
    if (f === 'kb') { kbKey(k); return; }
    if (f === 'guide') { guideKey(k); return; }
    // painel da conta / diagnóstico: o texto do erro pode ser maior que o ecrã → percorre com ▲▼
    if (f === 'acct') {
      var ac = $('account'), step = 240;
      if (k === K.UP || k === K.DOWN) {
        home.acctScroll = Math.max(0, Math.min(ac.scrollHeight - ac.clientHeight, (home.acctScroll || 0) + (k === K.UP ? -step : step)));
        ac.scrollTop = home.acctScroll;
        return;
      }
      if (k === K.LEFT || isBack(k)) { home.focus = 'settings'; home.acctScroll = 0; renderHome(); }
      return;
    }
    if (f === 'settings') {
      var n = settingsItems().length;
      if (k === K.UP) home.setSel = Math.max(0, home.setSel - 1);
      else if (k === K.DOWN) home.setSel = Math.min(n - 1, home.setSel + 1);
      else if (k === K.ENTER) { runSetting(settingsItems()[home.setSel].id); return; }
      else if (k === K.RIGHT) { home.focus = 'acct'; home.acctScroll = 0; }
      else if (k === K.LEFT || isBack(k)) home.focus = 'nav';
      else return;
      renderHome();
      return;
    }
    // linhas de cartões
    var R = home.rows[home.rowSel];
    if (!R) { home.focus = 'nav'; renderHome(); return; }
    switch (k) {
      case K.LEFT:
        if (R.sel > 0) R.sel--;
        else home.focus = home.tab === 'search' ? 'kb' : 'nav';
        break;
      case K.RIGHT: if (R.sel < R.items.length - 1) R.sel++; break;
      case K.UP: if (home.rowSel > 0) moveRow(-1); break;
      case K.DOWN: if (home.rowSel < home.rows.length - 1) moveRow(1); break;
      case K.CH_UP: case K.PAGE_UP: if (R.grid) { moveRow(-Math.min(3, home.rowSel)); } else R.sel = Math.max(0, R.sel - 4); break;
      case K.CH_DOWN: case K.PAGE_DOWN: if (R.grid) { moveRow(Math.min(3, home.rows.length - 1 - home.rowSel)); } else R.sel = Math.min(R.items.length - 1, R.sel + 4); break;
      case K.ENTER: {
        var ch = R.items[R.sel];
        if (!ch) break;
        var ci = home.tab === 'explore' ? catIndex(ch.category_id) : (home.tab === 'fav' ? 1 : -1);
        if (ci < 0) ci = cur && indexOfId(playList, ch._id) >= 0 ? playCat : 0;
        closeOverlays();
        if (!cur || cur._id !== ch._id) playChannel(ch, ci);
        showZap();
        return;
      }
      case K.BLUE: case K.B:
        toggleFav(R.items[R.sel]);
        if (home.tab === 'fav') {
          var keep = home.rowSel * 4 + R.sel;
          home.rows = buildRows('fav');
          if (!home.rows.length) home.focus = 'nav';
          else { keep = Math.min(keep, home.rows[0].count - 1); home.rowSel = Math.floor(keep / 4); home.rows[home.rowSel].sel = keep % 4; }
        }
        break;
      default:
        if (isBack(k)) { home.focus = home.tab === 'search' ? 'kb' : 'nav'; break; }
        return;
    }
    renderHome();
    function moveRow(d) {
      var from = home.rows[home.rowSel];
      home.rowSel += d;
      var to = home.rows[home.rowSel];
      if (from.grid && to.grid) to.sel = Math.min(from.sel, to.items.length - 1);
    }
  }

  // ---------- comum ----------
  function closeOverlays() {
    mode = 'full';
    clearTimeout(zapTimer);
    show('zap', false); show('list', false); show('home', false);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function hideAll() { closeOverlays(); show('toast', false); show('numEntry', false); }

  function updateClock() {
    var t = hhmm(new Date()), els = document.querySelectorAll('.clk');
    for (var i = 0; i < els.length; i++) els[i].textContent = t;
  }

  // ---------- leitor ----------
  // Ordem: AVPlay → mpegts.js (direto/proxy) → hls.js (direto/proxy) → <video> nativo (HLS e TS).
  // - Cada tentativa tem um tempo sem dados (NODATA_MS) e, se já chegam dados, mais tempo para a imagem.
  // - Codecs que o MSE da TV não aceita (HEVC, AC-3/E-AC-3 em alguns modelos — típico dos canais FHD)
  //   são detetados logo: salta para o leitor nativo e, em último caso, toca sem som.
  // - O método que funcionou é memorizado por canal (os FHD/HEVC precisam muitas vezes de outro).
  // - Depois de começar, um vigia deteta imagem parada: salta buracos no buffer ou volta a ligar.
  var vid, session = 0, attemptTimer = null, mp = null, hls = null, lastMethod = load(STORE + '_method', null);
  var chanMethod = load(STORE + '_cm', {}) || {};
  var retries = 0, lastErrDetail = '', loadState = null, loadTicker = null, watchTimer = null, startTimer = null, lastPlayAt = 0;
  var mediaDesc = '';           // ex.: "1920×1080 · avc1.640028 · ac-3"

  var mpaTimer = null, sw = null;
  var vinfo = null;             // estatística do vídeo vinda do lib/mpegts.js (amostras, chaves, pares de campos)
  function infoHook(k, a) { if (k === 'vinfo') vinfo = a; }
  // esta TV já mostrou que não descodifica som MPEG no MSE: nos canais seguintes não se espera os 5 s
  var mpaBroken = !!load(STORE + '_mpaBroken', false);
  // até à v2.4.0 um play() bloqueado pelo autoplay parecia "som MP2 não suportado" / "sem imagem":
  // ficavam memorizados mpaBroken e canais "sem som" errados. Limpa uma vez.
  if (load(STORE + '_mig', 0) < 241) {
    mpaBroken = false; store(STORE + '_mpaBroken', false);
    Object.keys(chanMethod).forEach(function (k) { if (/-(sem-som|som-mp4)$/.test(chanMethod[k])) delete chanMethod[k]; });
    store(STORE + '_cm', chanMethod);
    if (/-(sem-som|som-mp4)$/.test(lastMethod || '')) { lastMethod = null; store(STORE + '_method', null); }
    store(STORE + '_mig', 241);
  }
  function teardown() {
    clearTimeout(attemptTimer); clearTimeout(mpaTimer);
    if (sw) { sw.destroy(); sw = null; }
    if (window.__xtMpa === infoHook) window.__xtMpa = null;
    if (mp) { try { mp.pause(); mp.unload(); mp.detachMediaElement(); mp.destroy(); } catch (e) {} mp = null; }
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    if (hasAV) { try { webapis.avplay.stop(); webapis.avplay.close(); } catch (e) {} }
    vid.onplaying = vid.onerror = vid.onprogress = vid.onloadedmetadata = null;
    vid.muted = false; unmuteOnGesture = false;
    try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) {}
  }

  function stopAll() { session++; clearTimeout(startTimer); stopWatch(); endLoading(); if (vid) teardown(); }

  // estado do <video> quando uma tentativa falha: distingue "nada no buffer" (frames descartados)
  // de "buffer cheio mas 0 frames" (o descodificador da TV recusa o vídeo)
  function snap() {
    try {
      var b = vid.buffered, buf = 0, q = vid.getVideoPlaybackQuality ? vid.getVideoPlaybackQuality() : null;
      for (var i = 0; i < b.length; i++) buf += b.end(i) - b.start(i);
      var v = vinfo ? ' · v' + vinfo.n + ' k' + vinfo.k + (vinfo.merged ? ' campos ' + vinfo.merged : '') + (vinfo.lone ? ' soltos ' + vinfo.lone : '') +
        // I→IDR: I-frames sem IDR convertidos (Chromium só aceita IDR como ponto de entrada); idr: IDR verdadeiros
        (vinfo.idr ? ' I→IDR ' + vinfo.idr : '') + (vinfo.real ? ' idr ' + vinfo.real : '') + (vinfo.ifail ? ' falhas ' + vinfo.ifail : '') : '';
      return ' [rs' + vid.readyState + ' buf ' + buf.toFixed(1) + 's' + v +
        (q ? ' frames ' + q.totalVideoFrames + '/' + q.droppedVideoFrames : (vid.webkitDecodedFrameCount != null ? ' frames ' + vid.webkitDecodedFrameCount : '')) +
        (vid.error ? ' err' + vid.error.code + (vid.error.message ? ' ' + String(vid.error.message).slice(0, 120) : '') : '') + ']';
    } catch (e) { return ''; }
  }

  function mseOK(type) {
    try { return !(window.MediaSource && MediaSource.isTypeSupported) || MediaSource.isTypeSupported(type); } catch (e) { return true; }
  }

  function methods(ch) {
    var ts = liveURL(ch, 'ts'), m3u8 = liveURL(ch, 'm3u8'), list = [];
    var canMp = typeof mpegts !== 'undefined' && mpegts.getFeatureList && mpegts.getFeatureList().mseLivePlayback;
    var canHls = typeof Hls !== 'undefined' && Hls.isSupported();
    if (hasAV) list.push({ name: 'avplay', run: runAV, url: cfg.format === 'm3u8' ? m3u8 : ts });
    var tsSet = [], hlsSet = [], natSet = [];
    if (canMp) tsSet.push({ name: 'mpegts', run: runMpegts, url: ts, mse: true });
    if (canMp && proxyOK) tsSet.push({ name: 'mpegts-proxy', run: runMpegts, url: viaProxy(ts), mse: true });
    if (canHls) hlsSet.push({ name: 'hls', run: runHls, url: m3u8, mse: true });
    if (canHls && proxyOK) hlsSet.push({ name: 'hls-proxy', run: runHls, url: viaProxy(m3u8), mse: true });
    natSet.push({ name: 'native', run: runNative, url: m3u8 });
    natSet.push({ name: 'native-ts', run: runNative, url: ts });
    // canais marcados como HEVC/H.265: o descodificador nativo costuma ser a melhor aposta
    var hevc = /\b(hevc|h\.?265|x265|uhd|4k)\b/i.test(ch.name || '') && !mseOK('video/mp4; codecs="hvc1.1.6.L120.90"');
    var rest = cfg.format === 'm3u8' ? hlsSet.concat(tsSet) : tsSet.concat(hlsSet);
    list = list.concat(hevc ? natSet.concat(rest) : rest.concat(natSet));
    var eng = cfg.engine || 'auto';
    if (eng !== 'auto') {
      // leitor escolhido nas definições primeiro; os outros ficam como recurso
      var fam = function (x) { return x.name.indexOf(eng) === 0; };
      list = list.filter(fam).concat(list.filter(function (x) { return !fam(x); }));
      return list;
    }
    var pref = chanMethod[ch._id] || lastMethod;
    // "sem som" nunca fica como escolha definitiva: se há som por software, tenta-o primeiro
    // (se o som falhar com a imagem já a dar, o canal continua sem som, como antes)
    if (/-sem-som$/.test(pref || '') && typeof SwAudio !== 'undefined' && SwAudio.supported()) pref = pref.replace(/-sem-som$/, '-som-sw');
    var vm = /^(.*)-(sem-som|som-mp4|som-sw)$/.exec(pref || '');
    if (vm && chanMethod[ch._id] === pref) {
      // este canal só funcionou com uma variante: vai direto a ela
      for (var j = 0; j < list.length; j++) if (list[j].name === vm[1]) { list.unshift(variant(list[j], vm[2])); return list; }
    }
    if (vm) pref = vm[1];
    for (var i = 0; i < list.length; i++) if (list[i].name === pref) { list.unshift(list.splice(i, 1)[0]); break; }
    return list;
  }

  // variantes do mpegts.js para canais com som que o browser da TV não descodifica
  // som-sw: vídeo no MSE e som MP2 descodificado em JavaScript (swaudio.js)
  function variant(m, kind) {
    var base = m.name.replace(/-(sem-som|som-mp4|som-sw)$/, '');
    return { name: base + '-' + kind, run: m.run, url: m.url, mse: false,
      noAudio: kind === 'sem-som', mp4Audio: kind === 'som-mp4', swAudio: kind === 'som-sw' };
  }
  function isVariant(x) { return x.noAudio || x.mp4Audio || x.swAudio; }

  function rememberMethod(ch, name) {
    if (lastMethod !== name) { lastMethod = name; store(STORE + '_method', name); }
    if (chanMethod[ch._id] === name) return;
    chanMethod[ch._id] = name;
    var keys = Object.keys(chanMethod);
    if (keys.length > 400) delete chanMethod[keys[0]];
    store(STORE + '_cm', chanMethod);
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
    // zapping rápido (CH carregado várias vezes): só liga ao último canal, para não abrir e
    // fechar ligações em rajada (muitos servidores bloqueiam a conta por excesso de ligações)
    var now = Date.now(), quick = now - lastPlayAt < 700;
    lastPlayAt = now;
    clearTimeout(startTimer);
    if (quick) {
      stopAll(); beginLoading(ch);
      startTimer = setTimeout(function () { if (cur === ch) start(ch); }, 350);
    } else start(ch);
  }

  // ---------- estado de carregamento (spinner + aviso) ----------
  function beginLoading(ch) {
    loadState = { ch: ch, t0: Date.now(), n: 0, total: 0, name: '', data: false, slow: false };
    show('spinner', true);
    $('spMsg').className = 'sp-msg hidden';
    clearInterval(loadTicker);
    loadTicker = setInterval(renderLoading, 1000);
  }
  function endLoading() {
    clearInterval(loadTicker); loadTicker = null;
    loadState = null;
    $('spMsg').className = 'sp-msg hidden';
    show('spinner', false);
  }
  function renderLoading() {
    var s = loadState; if (!s) return;
    var el = $('spMsg'), t = Date.now() - s.t0;
    // com o menu ou a lista abertos o aviso só atrapalha: fica o spinner
    if (t < SLOW_MS || mode === 'home' || mode === 'list') { el.className = 'sp-msg hidden'; return; }
    var wasSlow = s.slow;
    s.slow = t >= WARN_MS;
    var step = s.total > 1 ? 'Tentativa ' + Math.min(s.n + 1, s.total) + ' de ' + s.total + (s.name ? ' · ' + s.name : '') : '';
    if (!s.slow) {
      el.className = 'sp-msg';
      el.innerHTML = '<div class="t">' + (s.data ? 'A receber o canal…' : 'A ligar ao canal…') + '</div>' +
        (step ? '<div class="d">' + esc(step) + '</div>' : '');
    } else {
      el.className = 'sp-msg warn';
      el.innerHTML = '<div class="t">' + icon('warn') + '<span>' + esc(s.ch._name) + ' está a demorar a responder</span></div>' +
        '<div class="d">' + (s.data ? 'Chegam dados mas a imagem ainda não arrancou' : 'O servidor não está a enviar dados — o canal pode estar em baixo') +
        (step ? ' · ' + esc(step) : '') + '</div>' +
        '<div class="k"><span class="key">OK</span> tentar outra vez<span class="key">CH ±</span> mudar de canal</div>';
      if (!wasSlow && mode === 'zap') renderZap();
    }
  }
  function isLoading() { return !!loadState; }

  function giveUp(ch, msg, detail) {
    endLoading(); stopWatch();
    lastError = msg;
    lastErrDetail = detail || '';
    if (mode === 'zap') renderZap();
    else showZap();
  }

  function retryCurrent() {
    if (!cur) return;
    lastError = ''; retries = 0;
    start(cur);
  }

  function start(ch) {
    clearTimeout(startTimer); stopWatch();
    var my = ++session, list = methods(ch), errors = [];
    mediaDesc = '';
    if (!loadState || loadState.ch !== ch) beginLoading(ch);
    loadState.total = list.length;
    function attempt(n) {
      if (my !== session) return;
      if (!loadState) beginLoading(ch);
      if (n >= list.length || Date.now() - loadState.t0 > GIVEUP_MS) {
        teardown();
        giveUp(ch, 'Não foi possível reproduzir este canal', errors.join(' · ') + (mediaDesc ? ' · ' + mediaDesc : ''));
        return;
      }
      teardown();
      var m = list[n], done = false, gotData = false;
      loadState.n = n; loadState.name = m.name; loadState.data = false;
      renderLoading();
      function ok() {
        if (done || my !== session) return; done = true;
        clearTimeout(attemptTimer);
        endLoading();
        lastError = '';
        rememberMethod(ch, m.name);
        if (m.noAudio) toast('Som ' + (m.audio || '') + ' não suportado pela TV — a reproduzir sem som', 5000, 'warn');
        if (mode === 'zap') renderZap();
        watch(ch, my);
      }
      function data() {
        if (gotData || done || my !== session) return;
        gotData = true;
        if (loadState) loadState.data = true;
        clearTimeout(attemptTimer);
        attemptTimer = setTimeout(function () { fail('sem imagem', { skipFamily: true }); }, DATA_MS);
      }
      // opts.skipMse: o MSE não aceita este conteúdo → saltar os outros métodos MSE
      // opts.noAudio: só o áudio é incompatível → no fim tentar o mesmo método sem som
      function fail(why, opts) {
        if (my !== session) return;
        if (done) {
          // o som MP2 no MSE deixou a imagem arrancar mas o <video> rebentou uns segundos depois
          // (a TV aceita audio/mpeg mas não o descodifica): religa já com o som por software
          if (opts && opts.mpa && !m.swAudio && !m.noAudio && m.run === runMpegts && typeof SwAudio !== 'undefined' && SwAudio.supported()) {
            rememberMethod(ch, variant(m, 'som-sw').name);
            retries = 0;
          }
          lost(ch, my, why + (m.run !== runAV ? snap() : ''));
          return;
        }
        done = true;
        clearTimeout(attemptTimer);
        errors.push(m.name + (why ? ': ' + why : '') + (m.run !== runAV ? snap() : ''));
        opts = opts || {};
        var fam = m.name.split('-')[0];
        for (var i = list.length - 1; i > n; i--) {
          if ((opts.skipMse && list[i].mse) || (opts.skipFamily && list[i].name.split('-')[0] === fam && !isVariant(list[i]))) list.splice(i, 1);
        }
        if (opts.mpa && !isVariant(m)) {
          // som MPEG que o MSE não descodifica: 1.º por software (Web Audio), 2.º dentro de MP4
          var vs = [];
          if (typeof SwAudio !== 'undefined' && SwAudio.supported() && m.run === runMpegts) vs.push(variant(m, 'som-sw'));
          if (opts.mpa === 'mp4') vs.push(variant(m, 'som-mp4'));
          list.splice.apply(list, [n + 1, 0].concat(vs));
        }
        // o som por software falhou: tenta ainda o mesmo método com o som MPEG dentro de MP4
        if (opts.swFail && mseOK('audio/mp4; codecs="mp3"') && !list.some(function (x) { return x.mp4Audio; })) list.splice(n + 1, 0, variant(m, 'som-mp4'));
        if (opts.noAudio && !m.noAudio && !list.some(function (x) { return x.noAudio; })) { var v = variant(m, 'sem-som'); v.audio = opts.audio; list.push(v); }
        if (loadState) loadState.total = list.length;
        attempt(n + 1);
      }
      attemptTimer = setTimeout(function () { fail('sem resposta'); }, NODATA_MS);
      try { m.run(m.url, ok, fail, data, m); } catch (e) { fail(e.message); }
    }
    attempt(0);
  }

  // ligação perdida depois de já estar a dar
  function lost(ch, my, why) {
    if (my !== session) return;
    stopWatch();
    if (retries++ < 3) {
      toast('Ligação perdida, a religar…', 2000, 'refresh');
      beginLoading(ch);
      setTimeout(function () { if (my === session) start(ch); }, 600 + retries * 700);
    } else {
      teardown();
      giveUp(ch, 'O canal parou de responder', why || '');
    }
  }

  // ---------- vigia de reprodução ----------
  // Imagem parada (currentTime não avança): mostra o spinner, tenta saltar buracos no buffer e,
  // ao fim de STALL_MS, volta a ligar.
  function watch(ch, my) {
    stopWatch();
    if (!vid || vid.style.display === 'none') return;   // AVPlay tem os seus próprios eventos
    var lastT = -1, stuckSince = 0, shown = false;
    watchTimer = setInterval(function () {
      if (my !== session) { stopWatch(); return; }
      if (document.hidden || vid.paused) { stuckSince = 0; return; }
      var t = vid.currentTime;
      if (t !== lastT) {
        lastT = t; stuckSince = 0;
        if (shown) { shown = false; show('spinner', false); }
        return;
      }
      var now = Date.now();
      if (!stuckSince) { stuckSince = now; return; }
      var dt = now - stuckSince;
      if (dt > 1500 && !shown) { shown = true; show('spinner', true); }
      if (dt > 2000) {
        // buraco no buffer: há dados mais à frente → salta para lá
        var b = vid.buffered;
        for (var i = 0; i < b.length; i++) {
          if (b.start(i) > t + 0.1 && b.end(i) - b.start(i) > 0.5) { try { vid.currentTime = b.start(i) + 0.1; } catch (e) {} return; }
          if (b.start(i) <= t && b.end(i) - t > 3) { try { vid.currentTime = b.end(i) - 1.5; } catch (e) {} return; }
        }
      }
      if (dt > STALL_MS) { shown = false; show('spinner', false); lost(ch, my, 'imagem parada'); }
    }, 1000);
  }
  function stopWatch() { clearInterval(watchTimer); watchTimer = null; }

  function useVideo() { $('av').style.display = 'none'; vid.style.display = 'block'; }

  function runMpegts(url, ok, fail, data, m) {
    useVideo();
    var src = { type: 'mpegts', isLive: true, url: url };
    vinfo = null;
    window.__xtMpa = infoHook;
    if (m.noAudio || m.swAudio) src.hasAudio = false;
    if (m.swAudio) {
      // o mpegts.js (dropAudio) passa os PES de som MP2 ao SwAudio; o vídeo segue sozinho para o MSE
      sw = SwAudio.Player(vid, {
        onInfo: infoHook,
        onReady: function (i) { mediaDesc = (mediaDesc ? mediaDesc + ' · ' : '') + 'mp2 ' + i.sampleRate + ' Hz por software'; },
        onError: function (why) {
          sw = null;
          // a imagem já está a dar: fica sem som em vez de religar em ciclo
          if (vid.currentTime > 0 && !vid.paused) { toast('Som não suportado pela TV (' + why + ') — sem som', 5000, 'warn'); return; }
          fail('som por software: ' + why, { swFail: true });
        }
      });
    }
    var mpaMse = false;   // som MPEG (MP2) a ir para o MSE (audio/mpeg ou dentro de MP4)
    function mpaFail(why) {
      if (!m.mp4Audio && !mpaBroken) { mpaBroken = true; store(STORE + '_mpaBroken', true); }
      fail((why ? why + ' · ' : '') + 'áudio MPEG (MP2) não suportado pelo browser' + (m.mp4Audio ? ' (nem em MP4)' : ''),
        { skipMse: true, noAudio: true, mpa: mseOK('audio/mp4; codecs="mp3"') ? 'mp4' : true, audio: 'MPEG (MP2)' });
    }
    mp = mpegts.createPlayer(src, {
      enableWorker: true,                       // remux fora da thread da interface (FHD em CPUs de TV)
      dropAudio: !!(m.noAudio || m.swAudio),    // (opção acrescentada ao lib/mpegts.js) ignora a faixa de som do TS
      mp3InMp4: !!m.mp4Audio,                   // (idem) som MPEG dentro de MP4 em vez de SourceBuffer audio/mpeg
      enableStashBuffer: true, stashInitialSize: 128 * 1024,
      lazyLoad: false, deferLoadAfterSourceOpen: false,
      // buffer para trás curto: os canais FHD (8–15 Mb/s) enchiam o SourceBuffer da TV (QuotaExceeded)
      autoCleanupSourceBuffer: true, autoCleanupMaxBackwardDuration: 30, autoCleanupMinBackwardDuration: 15,
      // latência: acelera ligeiramente em vez de saltar (sem cortes de imagem); salta só se ficar muito atrás
      // com som por software a velocidade fica sempre 1× (o som segue o relógio do vídeo sem esticar)
      liveSync: !m.swAudio, liveSyncMaxLatency: 5, liveSyncTargetLatency: 3, liveSyncPlaybackRate: 1.1,
      liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: 14, liveBufferLatencyMinRemain: 3
    });
    mp.on(mpegts.Events.MEDIA_INFO, function (mi) {
      if (!mi) return;
      var v = mi.videoCodec, a = mi.audioCodec;
      mediaDesc = [mi.width && mi.height ? mi.width + '×' + mi.height + (mi.interlaced ? 'i' : 'p') + (mi.fps ? Math.round(mi.fps) : '') : '',
        v + (v && !mseOK('video/mp4; codecs="' + v + '"') ? ' (MSE diz não)' : ''), a].filter(Boolean).join(' · ');
      // só se confia no isTypeSupported para os codecs "difíceis" (HEVC, AC-3/E-AC-3, Opus, FLAC);
      // os restantes (H.264, AAC, MP2/MP3) deixam-se falhar pelo caminho normal
      if (v && /^(hvc1|hev1)/i.test(v) && !mseOK('video/mp4; codecs="' + v + '"')) { fail('vídeo ' + v + ' não suportado', { skipMse: true }); return; }
      if (a && /^(ac-3|ec-3|opus|flac)/i.test(a) && mi.hasAudio !== false && !m.noAudio && !mseOK('audio/mp4; codecs="' + a + '"')) {
        fail('áudio ' + a + ' não suportado', { skipMse: true, noAudio: true, audio: a });
        return;
      }
      // Som MPEG (MP1/MP2/MP3, típico dos canais DVB "Full HD"): o mpegts.js entrega-o num SourceBuffer
      // audio/mpeg que muitas TVs Samsung aceitam mas não descodificam (sobretudo MP2) — a imagem fica à
      // espera do som e nunca arranca. Dá-lhe pouco tempo e passa para o leitor nativo da TV.
      if (a === 'mp3' && !m.noAudio && !m.swAudio) {
        if (m.mp4Audio) mediaDesc += ' (som em MP4)';
        mpaMse = true;
        // isTypeSupported('audio/mpeg') diz "sim" mas a TV já falhou antes: passa logo ao som por software
        if (!m.mp4Audio && (!mseOK('audio/mpeg') || mpaBroken)) { mpaFail(); return; }
        clearTimeout(mpaTimer);
        mpaTimer = setTimeout(function () { if (vid.readyState < 3 || vid.currentTime === 0) mpaFail(); }, MPA_MS);
      }
    });
    mp.on(mpegts.Events.STATISTICS_INFO, function (s) { if (s && (s.speed > 0 || s.decodedFrames > 0)) data(); });
    // um erro do <video> faz o mpegts.js emitir um ERROR por cada appendBuffer recusado:
    // só o primeiro conta (antes cada um gastava uma religação e o canal desistia logo)
    var errored = false;
    function mediaErr(msg) {
      if (errored) return; errored = true;
      if (vid.error && vid.error.message) msg += ' [' + String(vid.error.message).slice(0, 120) + ']';
      // som MP2 no MSE: a TV diz que aceita audio/mpeg mas o descodificador rebenta → som por software
      if (mpaMse) { mpaFail(msg); return; }
      fail(msg, /MSE|Format|Codec|Unsupported|PIPELINE|DEMUXER|DECODE/i.test(msg) ? { skipMse: true } : null);
    }
    mp.on(mpegts.Events.ERROR, function (type, detail, info) {
      mediaErr(String(detail || type) + (info && info.msg ? ' (' + info.msg + ')' : ''));
    });
    mp.attachMediaElement(vid);
    vid.onerror = function () { if (vid.error) mediaErr('video err' + vid.error.code); };
    vid.onplaying = function () { clearTimeout(mpaTimer); ok(); };
    mp.load();
    playVid(function () { return mp.play(); });
  }

  // Autoplay: se o browser recusar play() com som (NotAllowedError, típico do Chrome sem gesto),
  // arranca sem som em vez de ficar parado no primeiro frame, e repõe o som no primeiro gesto.
  var unmuteOnGesture = false;
  function playVid(play) {
    var p; try { p = play(); } catch (e) { return; }
    if (!p || !p.catch) return;
    var s = session;
    p.catch(function (e) {
      if (s !== session || !e || e.name !== 'NotAllowedError') return;
      vid.muted = true; unmuteOnGesture = true;
      var q = vid.play(); if (q && q.catch) q.catch(function () {});
    });
  }
  ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!unmuteOnGesture || !vid) return;
      unmuteOnGesture = false; vid.muted = false;
      if (vid.paused) { var q = vid.play(); if (q && q.catch) q.catch(function () {}); }
    }, true);
  });

  function runHls(url, ok, fail, data) {
    useVideo();
    hls = new Hls({
      enableWorker: true, lowLatencyMode: false,
      maxBufferLength: 12, maxMaxBufferLength: 30, backBufferLength: 20, maxBufferSize: 30 * 1000 * 1000,
      liveSyncDurationCount: 3, liveMaxLatencyDurationCount: 7, maxLiveSyncPlaybackRate: 1.1,
      abrEwmaDefaultEstimate: 8000000,          // começa numa qualidade alta em vez da mais baixa
      capLevelToPlayerSize: false, startFragPrefetch: true,
      manifestLoadingTimeOut: 8000, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 3,
      fragLoadingTimeOut: 15000, fragLoadingMaxRetry: 4, nudgeMaxRetry: 6
    });
    var recovered = 0;
    hls.on(Hls.Events.ERROR, function (ev, d) {
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR && recovered++ < 2) { try { hls.recoverMediaError(); return; } catch (e) {} }
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && recovered++ < 2 && d.details !== 'manifestLoadError') { try { hls.startLoad(); return; } catch (e) {} }
      var why = d.details + (d.response && d.response.code ? ' HTTP ' + d.response.code : '');
      fail(why, /incompatible|codec|bufferAddCodec/i.test(d.details || '') ? { skipMse: true } : null);
    });
    hls.on(Hls.Events.MANIFEST_PARSED, function (ev, d) {
      var lv = (d && d.levels) || [];
      if (lv.length > 1) {
        // melhor qualidade que a TV consegue descodificar; o ABR desce se a rede não aguentar
        var best = 0;
        for (var i = 0; i < lv.length; i++) if ((lv[i].bitrate || 0) > (lv[best].bitrate || 0)) best = i;
        hls.startLevel = best;
      }
      playVid(function () { return vid.play(); });
    });
    hls.on(Hls.Events.FRAG_LOADED, function (ev, d) {
      data();
      if (!mediaDesc && hls) {
        var l = hls.levels && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0];
        if (l) mediaDesc = [l.width ? l.width + '×' + l.height : '', l.videoCodec, l.audioCodec].filter(Boolean).join(' · ');
      }
    });
    vid.onplaying = ok;
    hls.loadSource(url);
    hls.attachMedia(vid);
  }

  // <video> nativo: no Tizen usa o leitor de hardware da TV (HEVC, AC-3…), o mesmo das outras apps
  function runNative(url, ok, fail, data) {
    useVideo();
    vid.onplaying = ok;
    vid.onprogress = data;
    vid.onloadedmetadata = function () {
      data();
      if (vid.videoWidth) mediaDesc = vid.videoWidth + '×' + vid.videoHeight + ' (nativo)';
    };
    vid.onerror = function () { fail('video ' + (vid.error ? vid.error.code : '')); };
    vid.src = url;
    playVid(function () { return vid.play(); });
  }

  function runAV(url, ok, fail, data) {
    vid.style.display = 'none'; $('av').style.display = 'block';
    webapis.avplay.open(url);
    webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
    webapis.avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
    try { webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', 3); } catch (e) {}
    try { webapis.avplay.setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=HIGHEST'); } catch (e) {}
    webapis.avplay.setListener({
      onbufferingstart: function () { show('spinner', true); },
      onbufferingprogress: function () { data(); },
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
    var ch = byNum[+numBuf];
    $('numEntry').innerHTML = '<div class="ne-n">' + numBuf + (numBuf.length < 3 ? '<span style="opacity:.35">–</span>' : '') + '</div>' +
      '<div class="ne-c ell">' + (ch ? esc(ch._name) : '&nbsp;') + '</div>';
    show('numEntry', true);
    clearTimeout(numTimer);
    numTimer = setTimeout(commitNumber, 1800);
  }

  function commitNumber() {
    clearTimeout(numTimer);
    var n = parseInt(numBuf, 10); numBuf = '';
    show('numEntry', false);
    var ch = byNum[n];
    if (!ch) { toast('O canal ' + n + ' não existe', 0, 'warn'); return; }
    closeOverlays();
    playChannel(ch, indexOfId(playList, ch._id) >= 0 ? playCat : 0);
    showZap();
  }

  function exitApp() {
    stopAll();
    try { tizen.application.getCurrentApplication().exit(); } catch (x) { history.back(); }
  }

  // ---------- folha de opções (manter OK) e confirmações ----------
  // O Smart Remote não tem teclas coloridas: favoritos e outras ações vivem aqui.
  var sheet = null;   // { title, sub, items: [{ label, icon, run }], sel }
  function openSheet(title, sub, items) {
    sheet = { title: title, sub: sub, items: items, sel: 0 };
    show('sheet', true);
    renderSheet();
  }
  function closeSheet() { sheet = null; show('sheet', false); }
  function renderSheet() {
    $('sheet').innerHTML = '<div class="sh-box"><div class="sh-t">' + esc(sheet.title) + '</div>' +
      (sheet.sub ? '<div class="sh-s">' + esc(sheet.sub) + '</div>' : '') +
      '<ul>' + sheet.items.map(function (it, i) {
        return '<li class="sh-i' + (i === sheet.sel ? ' sel' : '') + '">' + icon(it.icon) + '<span>' + esc(it.label) + '</span></li>';
      }).join('') + '</ul><div class="hints">' + hints([['ud', 'Escolher'], ['ok', 'Confirmar'], ['back', 'Cancelar']]) + '</div></div>';
  }
  function sheetKey(k) {
    if (k === K.UP) sheet.sel = Math.max(0, sheet.sel - 1);
    else if (k === K.DOWN) sheet.sel = Math.min(sheet.items.length - 1, sheet.sel + 1);
    else if (k === K.ENTER) { var it = sheet.items[sheet.sel]; closeSheet(); if (it.run) it.run(); return; }
    else if (isBack(k)) { closeSheet(); return; }
    else return;
    renderSheet();
  }
  function rerender() {
    if (mode === 'zap') { armZapTimer(); renderZap(); }
    else if (mode === 'list') renderList();
    else if (mode === 'home') {
      if (home.tab === 'fav') { home.rows = buildRows('fav'); home.rowSel = clamp(home.rowSel, 0, Math.max(0, home.rows.length - 1));
        if (!home.rows.length) home.focus = 'nav'; else home.rows[home.rowSel].sel = clamp(home.rows[home.rowSel].sel, 0, home.rows[home.rowSel].items.length - 1); }
      renderHome();
    }
  }
  function channelOptions(ch) {
    if (!ch) return;
    var playing = cur && cur._id === ch._id;
    var items = [];
    if (!playing) items.push({ label: 'Ver agora', icon: 'play', run: function () { watch(ch); } });
    items.push({ label: isFav(ch) ? 'Remover dos favoritos' : 'Adicionar aos favoritos', icon: 'heart',
      run: function () {
        toggleFav(ch);
        if (mode === 'list' && categories[L.cat].category_id === '__fav') { L.items = itemsOf(L.cat); L.sel = clamp(L.sel, 0, Math.max(0, L.items.length - 1)); }
        rerender();
      } });
    if (!(mode === 'home' && home.tab === 'guide')) items.push({ label: 'Ver no Guia TV', icon: 'guide', run: function () { openGuideAt(ch); } });
    if (playing && prev) items.push({ label: 'Voltar a ' + prev.ch._name, icon: 'history', run: prevChannel });
    items.push({ label: 'Cancelar', icon: 'clear' });
    var nn = nowNext(ch), now = nn && nn.now;
    openSheet(ch._n + ' · ' + ch._name, now ? 'Agora: ' + now.title : catName(ch), items);
  }
  // abre o canal a partir de qualquer ecrã, mantendo a temática se fizer sentido
  function watch(ch) {
    var ci = mode === 'list' ? L.cat : (mode === 'home' && home.tab === 'guide' ? G.cat : (indexOfId(playList, ch._id) >= 0 ? playCat : 0));
    closeOverlays();
    if (!cur || cur._id !== ch._id) playChannel(ch, ci);
    showZap();
  }
  function openGuideAt(ch) {
    openHome('guide');
    var i = indexOfId(G.list, ch._id);
    if (i < 0) { G.list = allStreams; G.cat = 0; i = indexOfId(G.list, ch._id); }
    G.sel = Math.max(0, i); G.pi = -1;
    renderHome();
  }
  function confirmExit() {
    openSheet('Sair do Xtream Player?', 'O último canal fica guardado para a próxima vez.', [
      { label: 'Continuar a ver', icon: 'play', run: function () { if (mode === 'home') renderHome(); } },
      { label: 'Sair', icon: 'logout', run: exitApp }
    ]);
  }

  // canal com foco no ecrã atual (alvo do "manter OK")
  function focusedChannel() {
    if (mode === 'full') return cur;
    if (mode === 'zap') return zapFocus === 'strip' ? playList[zapSel] : null;
    if (mode === 'list') return L.focus === 'chans' ? L.items[L.sel] : null;
    if (mode === 'home') {
      if (home.focus === 'rows') { var R = home.rows[home.rowSel]; return R && R.items[R.sel]; }
      if (home.focus === 'guide') return G.list[G.sel];
    }
    return null;
  }

  // ---------- input ----------
  function handleKey(k) {
    if (sheet) { sheetKey(k); return true; }

    // números (comandos com teclado numérico ou o teclado virtual "123"): na pesquisa escrevem, no resto vão ao canal
    if (k >= 48 && k <= 57) {
      if (mode === 'home' && home.tab === 'search' && home.focus !== 'nav') { typeQuery(String(k - 48)); home.focus = 'kb'; renderHome(); }
      else numberKey(String(k - 48));
      return true;
    }
    if (numBuf && k === K.ENTER) { commitNumber(); return true; }

    // atalhos opcionais (comandos com teclas coloridas); tudo também é acessível só com setas + OK + Back
    if (k === K.GREEN || k === K.G || k === K.H) { if (mode === 'home') closeOverlays(); else openHome('home'); return true; }
    if (k === K.YELLOW || k === K.Y) { openHome('explore'); return true; }
    if (k === K.RED || k === K.R) { openHome('search'); return true; }
    if (k === K.BLUE || k === K.B) { var fc = focusedChannel(); if (fc) { toggleFav(fc); rerender(); } return true; }
    if (k === K.PLAYPAUSE || k === K.PLAY || k === K.PAUSE) { if (prev) prevChannel(); else toast('Ainda não há canal anterior', 0, 'history'); return true; }

    if (mode === 'home') { homeKey(k); return true; }
    if (mode === 'list') return listKey(k) !== false;

    if (mode === 'full') {
      switch (k) {
        case K.LEFT: showZap(-1); break;
        case K.RIGHT: showZap(1); break;
        case K.ENTER: if (loadState && loadState.slow) { retryCurrent(); break; } showZap(); break;
        case K.INFO: case K.I: showZap(); break;
        case K.UP: openHome('guide'); break;
        case K.DOWN: openList(); break;
        case K.CH_UP: case K.PAGE_UP: zap(1); break;
        case K.CH_DOWN: case K.PAGE_DOWN: zap(-1); break;
        case K.BACK: case K.ESC: case K.BACKSPACE: openHome('home'); break;
        default: return false;
      }
      return true;
    }
    if (mode === 'zap') {
      armZapTimer();
      if (zapFocus === 'act') {
        var acts = zapActions();
        switch (k) {
          case K.LEFT: zapAct = Math.max(0, zapAct - 1); break;
          case K.RIGHT: zapAct = Math.min(acts.length - 1, zapAct + 1); break;
          case K.UP: zapFocus = 'strip'; break;
          case K.ENTER: acts[zapAct].run(); return true;
          case K.CH_UP: case K.PAGE_UP: zap(1); return true;
          case K.CH_DOWN: case K.PAGE_DOWN: zap(-1); return true;
          case K.BACK: case K.ESC: case K.BACKSPACE: zapFocus = 'strip'; break;
          case K.DOWN: break;
          default: return false;
        }
        renderZap();
        return true;
      }
      switch (k) {
        case K.LEFT: showZap(-1); break;
        case K.RIGHT: showZap(1); break;
        case K.ENTER: {
          var ch = playList[zapSel];
          if (ch && cur && ch._id === cur._id) { if (lastError || (loadState && loadState.slow)) { retryCurrent(); renderZap(); } else closeOverlays(); }
          else { playChannel(ch); renderZap(); }
          break;
        }
        case K.UP: openHome('guide'); break;
        case K.DOWN: zapFocus = 'act'; zapAct = 0; renderZap(); break;
        case K.CH_UP: case K.PAGE_UP: zap(1); break;
        case K.CH_DOWN: case K.PAGE_DOWN: zap(-1); break;
        case K.INFO: case K.I: closeOverlays(); break;
        case K.BACK: case K.ESC: case K.BACKSPACE: closeOverlays(); break;
        default: return false;
      }
      return true;
    }
    return false;
  }

  // OK curto = ação normal; OK mantido (≥ 600 ms) = opções do canal com foco (padrão Android TV / Samsung).
  // Quando não há canal com foco, o OK atua logo ao carregar (mais rápido).
  var LONG_MS = 600, okTimer = null, okHeld = false, okFired = false;
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (mode === 'login') { loginKey(e); return; }
    e.preventDefault();
    if (!visible('main') || visible('splash')) return;
    if (k === K.ENTER && !sheet && !numBuf && focusedChannel()) {
      if (e.repeat || okHeld) return;
      okHeld = true; okFired = false;
      clearTimeout(okTimer);
      okTimer = setTimeout(function () {
        okFired = true;
        var ch = focusedChannel();
        if (ch) channelOptions(ch);
      }, LONG_MS);
      return;
    }
    if (k === K.ENTER && e.repeat) return;
    handleKey(k);
  });
  document.addEventListener('keyup', function (e) {
    if (e.keyCode !== K.ENTER || !okHeld) return;
    e.preventDefault();
    okHeld = false;
    clearTimeout(okTimer);
    if (!okFired) handleKey(K.ENTER);
  });
  function visible(id) { return !$(id).classList.contains('hidden'); }

  // ---------- movimento ----------
  //  - body.kb durante ~180 ms após uma tecla → o foco novo "assenta"
  //  - body.rapid enquanto a tecla está premida → sem animações, navegação instantânea
  //  - OK → pequeno "press" no elemento focado
  var kbTimer = null;
  document.addEventListener('keydown', function (e) {
    var b = document.body;
    b.classList.toggle('rapid', !!e.repeat);
    b.classList.remove('kb'); void b.offsetWidth; b.classList.add('kb');
    clearTimeout(kbTimer);
    kbTimer = setTimeout(function () { b.classList.remove('kb'); b.classList.remove('rapid'); }, 180);
    if (e.keyCode === K.ENTER && !e.repeat) {
      var el = document.querySelector('#home:not(.hidden) .card.sel, #zap:not(.hidden) .card.sel, #list:not(.hidden) li.sel, ' +
        '#home:not(.hidden) .set-item.sel, #home:not(.hidden) .prog.sel, #login:not(.hidden) .btn.focused');
      if (el) { el.classList.remove('pressing'); void el.offsetWidth; el.classList.add('pressing');
        setTimeout(function () { el.classList.remove('pressing'); }, 160); }
    }
  });

  // ---------- arranque ----------
  window.addEventListener('load', function () {
    vid = $('vid');
    hasAV = !!(typeof webapis !== 'undefined' && webapis.avplay && webapis.avplay.open);
    registerKeys();
    setInterval(function () {
      updateClock();
      if (mode === 'zap') renderZap();
      else if (mode === 'home' && (home.tab === 'guide' || home.tab === 'home')) renderHome();
    }, 30000);
    updateClock();
    cfg = load(STORE, null);
    if (cfg && cfg.server) loadData(); else showLogin();
    // app em segundo plano: larga o stream (liberta a ligação no servidor); ao voltar, religa
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (cur) stopAll(); }
      else if (cur && !lastError) { retries = 0; start(cur); }
    });
  });
})();
