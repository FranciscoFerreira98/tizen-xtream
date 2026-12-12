/* Xtream Player — módulo TizenBrew
 * - Login Xtream Codes (servidor / user / password), guardado na TV
 * - UX inspirada nas boxes de operador: barra de zapping com Agora/A seguir,
 *   lista de canais com programa atual, temáticas, favoritos, canal anterior
 * - Reprodução: AVPlay (se existir) → mpegts.js (TS via MSE) → hls.js → <video> nativo
 *   Quando a app corre dentro do TizenBrew não há acesso a webapis (sem AVPlay),
 *   por isso o caminho normal é mpegts.js / hls.js, diretamente ou via proxy local.
 */
(function () {
  'use strict';

  var PROXY = 'http://127.0.0.1:8092/';
  var STORE = 'xtream_cfg_v1';
  var ROWS = 8;               // linhas visíveis na lista
  var BANNER_MS = 6000;
  var ATTEMPT_MS = 15000;

  var K = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, BACKSPACE: 8,
    CH_UP: 427, CH_DOWN: 428, PAGE_UP: 33, PAGE_DOWN: 34, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    PLAYPAUSE: 10252, INFO: 457, R: 82, G: 71, Y: 89, B: 66, I: 73 };

  var $ = function (id) { return document.getElementById(id); };
  var cfg = null;
  var categories = [], allStreams = [], byNum = {};
  var favs = [];
  var mode = 'login';                 // login | full | list | cats
  var loginSel = 0;
  var listCat = 0, listItems = [], listSel = 0, catSel = 0;
  var playList = [], playCat = 0, cur = null, prev = null;
  var numBuf = '', numTimer = null, bannerTimer = null, toastTimer = null, epgTimer = null, redArmed = 0;
  var hasAV = false, proxyOK = false, useProxyApi = null;

  // ---------- utilitários ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function cleanName(n) { return String(n || '').replace(/^\s*[A-Z]{2,4}\s*[:|]\s*/, '').trim(); }
  function initials(n) {
    var w = cleanName(n).split(/\s+/).filter(Boolean);
    return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || '').charAt(1))).toUpperCase();
  }
  function b64(s) {
    if (!s) return '';
    try { return decodeURIComponent(escape(atob(s))); } catch (e) { try { return atob(s); } catch (x) { return s; } }
  }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  function toast(t, ms) {
    $('toast').textContent = t; show('toast', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { show('toast', false); }, ms || 2500);
  }

  // ---------- teclas do comando ----------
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
  function getEpg(ch) {
    var id = ch.stream_id, c = epgCache[id];
    if (c && Date.now() - c.t < 5 * 60000) return Promise.resolve(c.list);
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
  function nowNext(list) {
    var now = Date.now(), i;
    for (i = 0; i < list.length; i++) if (list[i].start <= now && now < list[i].end) return { now: list[i], next: list[i + 1] };
    for (i = 0; i < list.length; i++) if (list[i].start > now) return { now: null, next: list[i] };
    return { now: null, next: null };
  }
  function progress(p) { return p ? Math.max(0, Math.min(100, (Date.now() - p.start) / (p.end - p.start) * 100)) : 0; }

  // ---------- login ----------
  var loginFields = ['server', 'user', 'pass', 'format', 'loginBtn'];

  function showLogin(msg) {
    mode = 'login';
    stopAll();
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
      byNum = {};
      allStreams.forEach(function (s, i) { s._n = +s.num || (i + 1); byNum[s._n] = s; s._id = String(s.stream_id); });
      var counts = {};
      allStreams.forEach(function (s) { counts[s.category_id] = (counts[s.category_id] || 0) + 1; });
      categories = [{ category_id: '__all', category_name: 'Todos os canais' },
        { category_id: '__fav', category_name: 'Favoritos' }]
        .concat(cats.filter(function (c) { return counts[c.category_id]; }));
      favs = load(STORE + '_favs', []);
      show('spinner', false);

      var last = load(STORE + '_last', null);
      var ci = last ? catIndex(last.cat) : 0;
      if (ci < 0) ci = 0;
      var items = itemsOf(ci);
      var ch = last && items.filter(function (c) { return c._id === String(last.id); })[0];
      if (ch) playChannel(ch, ci);
      else openList(ci);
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
    if (c.category_id === '__fav') return allStreams.filter(function (s) { return favs.indexOf(s._id) >= 0; });
    return allStreams.filter(function (s) { return s.category_id === c.category_id; });
  }

  function isFav(ch) { return ch && favs.indexOf(ch._id) >= 0; }

  function toggleFav(ch) {
    if (!ch) return;
    var i = favs.indexOf(ch._id);
    if (i >= 0) { favs.splice(i, 1); toast('Removido dos favoritos'); }
    else { favs.push(ch._id); toast('★ Adicionado aos favoritos'); }
    store(STORE + '_favs', favs);
    if (categories[listCat] && categories[listCat].category_id === '__fav') {
      listItems = itemsOf(listCat);
      listSel = Math.min(listSel, Math.max(0, listItems.length - 1));
    }
    if (cur && ch._id === cur._id) $('bFav').classList.toggle('hidden', !isFav(cur));
  }

  // ---------- lista de canais ----------
  function openList(ci) {
    if (ci != null) setListCat(ci);
    else if (playCat !== listCat || !listItems.length) setListCat(playCat);
    mode = 'list';
    hideBanner();
    show('cats', false); show('list', true); show('clockTop', true);
    renderList();
  }

  function setListCat(ci) {
    listCat = (ci + categories.length) % categories.length;
    listItems = itemsOf(listCat);
    var i = cur ? indexOfId(listItems, cur._id) : -1;
    listSel = i >= 0 ? i : 0;
  }

  function indexOfId(arr, id) {
    for (var i = 0; i < arr.length; i++) if (arr[i]._id === id) return i;
    return -1;
  }

  function closeOverlays() {
    mode = 'full';
    show('list', false); show('cats', false); show('clockTop', false);
  }

  function logoHTML(ch, cls) {
    return '<span class="' + cls + '">' + (ch.stream_icon
      ? '<img src="' + esc(ch.stream_icon) + '" onerror="this.parentNode.textContent=\'' + esc(initials(ch.name)) + '\'">'
      : esc(initials(ch.name))) + '</span>';
  }

  function renderList() {
    var c = categories[listCat];
    $('lCat').textContent = c.category_name;
    $('lCount').textContent = listItems.length ? (listSel + 1) + ' / ' + listItems.length + ' canais'
      : (c.category_id === '__fav' ? 'Sem favoritos — carrega no botão azul num canal' : 'Sem canais');
    var start = Math.max(0, Math.min(listSel - Math.floor(ROWS / 2), listItems.length - ROWS));
    var html = '';
    for (var i = start; i < Math.min(listItems.length, start + ROWS); i++) {
      var ch = listItems[i], e = epgCache[ch.stream_id], nn = e ? nowNext(e.list) : null;
      var playing = cur && cur._id === ch._id;
      html += '<li class="' + (i === listSel ? 'sel' : '') + '" data-id="' + ch.stream_id + '">' +
        '<span class="n">' + ch._n + '</span>' + logoHTML(ch, 'lg') +
        '<span class="tx"><div class="nm">' + esc(cleanName(ch.name)) + '</div>' +
        '<div class="pg">' + (nn && nn.now ? hhmm(new Date(nn.now.start)) + '  ' + esc(nn.now.title) : (e ? '' : '…')) + '</div>' +
        (nn && nn.now ? '<div class="pb"><i style="width:' + progress(nn.now).toFixed(1) + '%"></i></div>' : '') +
        '</span>' + (isFav(ch) ? '<span class="st">★</span>' : '') + (playing ? '<span class="live"></span>' : '') + '</li>';
    }
    $('chans').innerHTML = html;
    scheduleListEpg(start);
  }

  function scheduleListEpg(start) {
    clearTimeout(epgTimer);
    epgTimer = setTimeout(function () {
      if (mode !== 'list') return;
      var items = listItems.slice(start, start + ROWS);
      items.forEach(function (ch) {
        if (epgCache[ch.stream_id] && Date.now() - epgCache[ch.stream_id].t < 5 * 60000) return;
        getEpg(ch).then(function () { if (mode === 'list') renderListSoft(); });
      });
    }, 350);
  }

  var softTimer = null;
  function renderListSoft() {
    if (softTimer) return;
    softTimer = setTimeout(function () { softTimer = null; if (mode === 'list') renderList(); }, 120);
  }

  function moveList(d) {
    if (!listItems.length) return;
    listSel = Math.max(0, Math.min(listItems.length - 1, listSel + d));
    renderList();
  }

  function wrapList(d) {
    if (!listItems.length) return;
    listSel = (listSel + d + listItems.length) % listItems.length;
    renderList();
  }

  // ---------- temáticas ----------
  function openCats() {
    mode = 'cats';
    catSel = listCat;
    hideBanner();
    show('list', false); show('cats', true); show('clockTop', true);
    renderCats();
  }

  function renderCats() {
    var visible = 13;
    var start = Math.max(0, Math.min(catSel - Math.floor(visible / 2), categories.length - visible));
    var html = '';
    for (var i = start; i < Math.min(categories.length, start + visible); i++) {
      var c = categories[i], n = i === 1 ? favs.length : itemsOf(i).length;
      html += '<li class="' + (i === catSel ? 'sel ' : '') + (i === playCat ? 'cur' : '') + '"><span class="cn">' +
        esc(c.category_name) + '</span><span class="c">' + n + '</span></li>';
    }
    $('catList').innerHTML = html;
  }

  // ---------- barra de zapping ----------
  function showBanner(ch, sticky) {
    if (!ch || mode !== 'full') return;
    $('bNum').textContent = ch._n;
    $('bName').textContent = cleanName(ch.name);
    $('bFav').classList.toggle('hidden', !isFav(ch));
    var img = $('bLogo');
    if (ch.stream_icon) {
      img.style.display = ''; $('bLogoTxt').textContent = '';
      img.onerror = function () { img.style.display = 'none'; $('bLogoTxt').textContent = initials(ch.name); };
      img.src = ch.stream_icon;
    } else { img.style.display = 'none'; $('bLogoTxt').textContent = initials(ch.name); }
    fillEpg(null);
    getEpg(ch).then(function (list) { if (cur === ch || $('bNum').textContent == ch._n) fillEpg(list); });
    tickClock();
    show('banner', true);
    clearTimeout(bannerTimer);
    if (!sticky) bannerTimer = setTimeout(hideBanner, BANNER_MS);
  }

  function fillEpg(list) {
    var nn = list ? nowNext(list) : null;
    var now = nn && nn.now, next = nn && nn.next;
    $('bNowTime').textContent = now ? hhmm(new Date(now.start)) + ' – ' + hhmm(new Date(now.end)) : '';
    $('bNowTitle').textContent = now ? now.title : (list ? 'Sem informação de programa' : 'A carregar…');
    $('bProg').style.width = progress(now) + '%';
    $('bNextTime').textContent = next ? hhmm(new Date(next.start)) : '';
    $('bNextTitle').textContent = next ? next.title : '—';
  }

  function hideBanner() { clearTimeout(bannerTimer); show('banner', false); }

  var DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  var MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function tickClock() {
    var d = new Date();
    $('bClock').textContent = hhmm(d);
    $('clockTop').textContent = hhmm(d);
    $('bDate').textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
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

  function stopAll() { session++; teardown(); show('spinner', false); }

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
    // o último método que funcionou vai primeiro (zapping mais rápido)
    for (var i = 0; i < list.length; i++) if (list[i].name === lastMethod) { list.unshift(list.splice(i, 1)[0]); break; }
    return list;
  }

  function playChannel(ch, ci) {
    if (!ch) return;
    if (cur && cur._id !== ch._id) prev = { ch: cur, cat: playCat };
    if (ci != null) { playCat = ci; playList = itemsOf(ci); }
    if (indexOfId(playList, ch._id) < 0) { playCat = 0; playList = allStreams; }
    cur = ch;
    retries = 0;
    store(STORE + '_last', { cat: categories[playCat].category_id, id: ch._id });
    if (mode === 'list') renderList(); else showBanner(ch);
    start(ch);
  }

  function start(ch) {
    var my = ++session, list = methods(ch), errors = [];
    $('bErr').textContent = '';
    show('spinner', true);
    function attempt(n) {
      if (my !== session) return;
      if (n >= list.length) {
        show('spinner', false);
        var msg = 'Não foi possível reproduzir este canal' + (errors.length ? ' (' + errors.join(' · ') + ')' : '');
        $('bErr').textContent = msg;
        if (mode === 'full') showBanner(ch, true); else toast(msg, 5000);
        return;
      }
      teardown();
      var m = list[n], done = false;
      function ok() {
        if (done || my !== session) return; done = true;
        clearTimeout(attemptTimer);
        show('spinner', false);
        if (lastMethod !== m.name) { lastMethod = m.name; store(STORE + '_method', m.name); }
        m.playing = true;
      }
      function fail(why) {
        if (my !== session) return;
        if (done) { // já estava a dar e caiu: religar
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

  // ---------- navegação ----------
  function zap(d) {
    if (!playList.length) return;
    var i = cur ? indexOfId(playList, cur._id) : -1;
    i = ((i < 0 ? 0 : i + d) + playList.length) % playList.length;
    playChannel(playList[i]);
  }

  function prevChannel() {
    if (!prev) { if (cur) showBanner(cur); return; }
    var p = prev;
    playChannel(p.ch, p.cat);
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
    if (!ch) { toast('Canal ' + n + ' não existe'); return; }
    if (mode !== 'full') closeOverlays();
    playChannel(ch, indexOfId(playList, ch._id) >= 0 ? playCat : 0);
  }

  function logout() {
    if (Date.now() - redArmed < 3000) {
      try { localStorage.removeItem(STORE); } catch (x) {}
      closeOverlays(); hideBanner(); cur = prev = null;
      showLogin('Sessão terminada.');
    } else { redArmed = Date.now(); toast('Carrega de novo no vermelho para terminar sessão'); }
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
      } else if (k === K.BACK) exitApp();
      e.preventDefault();
      return;
    }

    if (k >= 48 && k <= 57) { numberKey(String(k - 48)); e.preventDefault(); return; }
    if (numBuf && k === K.ENTER) { commitNumber(); e.preventDefault(); return; }

    if (k === K.RED || k === K.R) { logout(); e.preventDefault(); return; }

    if (mode === 'full') {
      switch (k) {
        case K.UP: case K.CH_UP: case K.PAGE_UP: zap(1); break;
        case K.DOWN: case K.CH_DOWN: case K.PAGE_DOWN: zap(-1); break;
        case K.ENTER: case K.GREEN: case K.G: openList(); break;
        case K.YELLOW: case K.Y: openList(); openCats(); break;
        case K.LEFT: case K.RIGHT: case K.INFO: case K.I:
          if ($('banner').classList.contains('hidden')) showBanner(cur); else hideBanner(); break;
        case K.BLUE: case K.B: toggleFav(cur); showBanner(cur); break;
        case K.BACK: case K.ESC: case K.BACKSPACE:
          if (!$('banner').classList.contains('hidden') && !prev) hideBanner(); else prevChannel(); break;
        default: return;
      }
    } else if (mode === 'list') {
      switch (k) {
        case K.UP: wrapList(-1); break;
        case K.DOWN: wrapList(1); break;
        case K.CH_UP: case K.PAGE_UP: moveList(-ROWS); break;
        case K.CH_DOWN: case K.PAGE_DOWN: moveList(ROWS); break;
        case K.LEFT: setListCat(listCat - 1); renderList(); break;
        case K.RIGHT: setListCat(listCat + 1); renderList(); break;
        case K.ENTER: {
          var ch = listItems[listSel];
          if (!ch) break;
          if (cur && ch._id === cur._id) { closeOverlays(); showBanner(cur); }
          else { closeOverlays(); playChannel(ch, listCat); }
          break;
        }
        case K.BLUE: case K.B: toggleFav(listItems[listSel]); renderList(); break;
        case K.YELLOW: case K.Y: openCats(); break;
        case K.GREEN: case K.G: case K.BACK: case K.ESC: case K.BACKSPACE: closeOverlays(); if (cur) showBanner(cur); break;
        default: return;
      }
    } else if (mode === 'cats') {
      switch (k) {
        case K.UP: catSel = (catSel - 1 + categories.length) % categories.length; renderCats(); break;
        case K.DOWN: catSel = (catSel + 1) % categories.length; renderCats(); break;
        case K.ENTER: case K.RIGHT: openList(catSel); break;
        case K.LEFT: case K.YELLOW: case K.Y: case K.BACK: case K.ESC: case K.BACKSPACE: openList(listCat); break;
        default: return;
      }
    }
    e.preventDefault();
  });

  // ---------- arranque ----------
  window.addEventListener('load', function () {
    vid = $('vid');
    hasAV = !!(typeof webapis !== 'undefined' && webapis.avplay && webapis.avplay.open);
    registerKeys();
    setInterval(function () {
      tickClock();
      if (mode === 'full' && cur && !$('banner').classList.contains('hidden')) {
        var c = epgCache[cur.stream_id]; if (c) fillEpg(c.list);
      }
    }, 15000);
    tickClock();
    cfg = load(STORE, null);
    if (cfg && cfg.server) loadData(); else showLogin();
  });
})();
