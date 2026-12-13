// Som MP2 por software.
// Muitos canais DVB "Full HD" têm vídeo H.264 normal e som MPEG-1 Layer II (MP2). O browser da TV
// diz que aceita audio/mpeg no MSE mas não o descodifica, e dentro do TizenBrew não há AVPlay.
// Solução (a mesma do rtp2httpd, stackia/rtp2httpd#529): o vídeo continua no MSE sem faixa de som e o
// MP2 é descodificado aqui (lib/mp2dec.js) e tocado pela Web Audio, acertado pelo relógio do <video>.
//
// O lib/mpegts.js (com dropAudio) entrega os PES de som e, por cada segmento de vídeo, a relação entre
// o tempo original do TS e o tempo no <video>, através de window.__xtMpa(tipo, a, b):
//   ('pes', bytes, pts em 1/90000 s)   ('map', dts original em ms, dts no <video> em ms)
var SwAudio = (function () {
  'use strict';
  var ctx = null;
  var LOOKAHEAD = 0.35;      // s de som agendado à frente
  var JOIN = 0.045;          // desvio até onde as tramas ficam coladas (sem cortes)
  var RESYNC = 0.25;         // desvio do relógio que obriga a reagendar
  var MAXQ = 1250;           // tramas em fila (~30 s)

  function supported() {
    return typeof MP2Decoder !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  function getCtx() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      try { ctx = new C({ latencyHint: 'playback' }); } catch (e) { ctx = new C(); }
    }
    if (ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  // opts: { onReady(info), onError(msg) }
  function Player(video, opts) {
    opts = opts || {};
    var ac = getCtx();
    var gain = ac.createGain();
    gain.connect(ac.destination);
    var dec = new MP2Decoder();
    var buf = new Uint8Array(0), marks = [], lastPts = null;
    var mapOff = null;                 // ms: dts original - dts no <video>
    var pending = [], queue = [], active = [];
    var nextAt = 0, clockOff = null, lastCt = -1, lastCtAt = 0, stalled = true;
    var received = 0, decoded = 0, ready = false, dead = false, dropped = 0, jumps = 0, late = 0;

    function append(bytes) {
      var n = new Uint8Array(buf.length + bytes.length);
      n.set(buf, 0); n.set(bytes, buf.length);
      buf = n;
    }

    function onPes(bytes, pts) {
      if (dead || !bytes || !bytes.length) return;
      received += bytes.length;
      if (pts != null) marks.push({ pos: buf.length, pts: pts / 90 });
      append(bytes);
      decodeAll();
      if (!decoded && received > 64 * 1024) fail('o som não é MPEG-1 Layer II');
    }

    function decodeAll() {
      var p = 0, len = buf.length;
      while (p + 4 <= len) {
        var n = MP2Decoder.frameLength(buf, p);
        if (!n) { p++; continue; }                        // à procura do próximo cabeçalho
        if (p + n > len) break;                            // trama incompleta: espera pelo PES seguinte
        // PTS: o do PES onde a trama começa; senão, o da trama anterior + duração
        var fresh = null;
        while (marks.length && marks[0].pos <= p) fresh = marks.shift();
        var ok = 0;
        try { ok = dec.decode(buf, p); } catch (e) { ok = 0; }
        if (!ok) { p++; continue; }
        var sr = dec.sampleRate, dur = 1152 / sr;
        var pts = fresh && fresh.pts != null ? fresh.pts : (lastPts != null ? lastPts + dur * 1000 : null);
        lastPts = pts;
        p += n;
        if (pts == null) continue;
        decoded++;
        var fr = { pts: pts, dur: dur, sr: sr, ch: dec.channels, l: new Float32Array(dec.left), r: dec.channels > 1 ? new Float32Array(dec.right) : null };
        if (!ready) {
          ready = true;
          if (opts.onReady) opts.onReady({ sampleRate: sr, channels: dec.channels });
        }
        if (mapOff == null) { pending.push(fr); if (pending.length > MAXQ) pending.shift(); }
        else enqueue(fr);
      }
      buf = p >= len ? new Uint8Array(0) : buf.subarray(p);
      for (var i = 0; i < marks.length; i++) marks[i].pos -= p;
      if (buf.length > 256 * 1024) { buf = new Uint8Array(0); marks = []; }   // lixo: recomeça
    }

    function enqueue(fr) {
      fr.t = (fr.pts - mapOff) / 1000;   // segundos no relógio do <video>
      queue.push(fr);
      if (queue.length > MAXQ) { queue.shift(); dropped++; }
    }

    function onMap(orig, out) {
      if (dead || orig == null || out == null) return;
      var off = orig - out;
      var changed = mapOff == null || Math.abs(off - mapOff) > 5;
      mapOff = off;
      if (changed) {
        // primeira relação (ou descontinuidade): (re)calcula o tempo do que está em fila
        var all = queue.concat(pending); queue = []; pending = [];
        for (var i = 0; i < all.length; i++) enqueue(all[i]);
      }
    }

    function stopSources() {
      for (var i = 0; i < active.length; i++) { try { active[i].onended = null; active[i].stop(); } catch (e) {} }
      active = []; nextAt = 0;
    }

    function pump() {
      if (dead) return;
      var now = ac.currentTime, ct = video.currentTime, wall = Date.now();
      if (ac.state === 'suspended' && ac.resume) { try { ac.resume(); } catch (e) {} }
      gain.gain.value = video.muted ? 0 : video.volume;
      // imagem parada (pausa, buffer vazio, canal a carregar): cala e espera
      if (ct !== lastCt) { lastCt = ct; lastCtAt = wall; }
      var still = video.paused || video.readyState < 2 || wall - lastCtAt > 400;
      if (still) {
        if (!stalled) { stalled = true; stopSources(); clockOff = null; }
        trim(ct);
        return;
      }
      stalled = false;
      // relação entre o relógio da Web Audio e o do <video>, suavizada (o currentTime das TVs tem saltos)
      var lat = ac.outputLatency || ac.baseLatency || 0;
      var raw = now - ct - lat;
      if (clockOff == null || Math.abs(raw - clockOff) > RESYNC) {
        if (clockOff != null) stopSources();             // salto (latency chasing, buraco): reagenda
        clockOff = raw;
      } else clockOff += (raw - clockOff) * 0.05;
      while (queue.length) {
        var fr = queue[0], at = fr.t + clockOff;
        if (at > now + LOOKAHEAD) break;
        queue.shift();
        if (nextAt && Math.abs(at - nextAt) < JOIN) at = nextAt;
        else if (nextAt) jumps++;
        if (at < now + 0.005) { nextAt = 0; late++; continue; }  // já passou: descarta
        play(fr, at);
        nextAt = at + fr.dur;
      }
    }

    function trim(ct) {
      // em pausa não acumula som velho
      while (queue.length && queue[0].t + queue[0].dur < ct - 0.5) queue.shift();
    }

    function play(fr, at) {
      var b = ac.createBuffer(2, 1152, fr.sr);
      b.getChannelData(0).set(fr.l);
      b.getChannelData(1).set(fr.r || fr.l);
      var s = ac.createBufferSource();
      s.buffer = b;
      s.connect(gain);
      s.onended = function () { var i = active.indexOf(s); if (i >= 0) active.splice(i, 1); };
      s.start(at);
      active.push(s);
    }

    function fail(msg) {
      if (dead) return;
      destroy();
      if (opts.onError) opts.onError(msg);
    }

    function destroy() {
      if (dead) return;
      dead = true;
      clearInterval(timer);
      if (window.__xtMpa === hook) window.__xtMpa = null;
      stopSources();
      try { gain.disconnect(); } catch (e) {}
      queue = []; pending = []; buf = new Uint8Array(0);
    }

    function hook(kind, a, b) {
      if (kind === 'pes') onPes(a, b);
      else if (kind === 'map') onMap(a, b);
      else if (opts.onInfo) opts.onInfo(kind, a, b);
    }

    window.__xtMpa = hook;
    var timer = setInterval(pump, 40);

    return {
      destroy: destroy,
      stats: function () {
        return { decoded: decoded, queued: queue.length, playing: active.length, dropped: dropped, jumps: jumps, late: late,
          offset: clockOff, ctx: ac.state, rate: ac.sampleRate };
      }
    };
  }

  // Autoplay: o Chrome (e alguns browsers de TV) cria o AudioContext suspenso até haver um gesto
  // (tecla, clique). Retoma-o no primeiro gesto, senão o vídeo anda e o som fica calado.
  function unlock() {
    if (ctx && ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
  }
  ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (ev) {
    document.addEventListener(ev, unlock, true);
  });

  return { supported: supported, Player: Player, unlock: unlock };
})();
