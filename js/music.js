/* Background music for the anniversary site.
   An original slow, moody synth-R&B instrumental (12/8 slow-jam feel, F minor),
   synthesized live with the Web Audio API: no audio files, works offline. */
(() => {
  "use strict";

  /* ---------- one shared AudioContext (music + sound effects) ---------- */
  let ctx = null;
  const resume = (c) => { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } };
  window.AnnAudio = {
    ctx() {
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state !== "running") resume(ctx);
      return ctx;
    },
  };

  /* iPhones silence Web Audio when the ring/silent switch is on. Ask for "playback" audio instead:
     the Audio Session API where it exists, and a looping silent <audio> as the classic fallback. */
  let silentEl = null;
  function silentWav() {
    const rate = 8000;
    const n = rate / 2;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, "data"); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }
  function preferPlayback() {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* not supported */ }
    const iOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!iOS) return;
    try {
      if (!silentEl) {
        silentEl = new Audio(silentWav());
        silentEl.loop = true;
        silentEl.setAttribute("playsinline", "");
      }
      const p = silentEl.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  }

  /* ---------- the song ---------- */
  const BPM = 66;
  const BEAT = 60 / BPM;
  const STEP = BEAT / 3; // 12/8: every beat is three triplet steps
  const BAR = BEAT * 4;  // 12 steps
  const LEVEL = 0.4;     // overall music level (it stays well under the sound effects)
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // 8 bars in F minor: Fm9 · Dbmaj9 · Bbm9 · Csus4→C7 · Fm9 · Dbmaj9 · Ebsus4→Eb · C7(b9)
  const PROG = [
    { bass: 41, pad: [56, 60, 63, 67] },
    { bass: 37, pad: [53, 56, 60, 63] },
    { bass: 34, pad: [56, 60, 61, 65] },
    { bass: 36, pad: [58, 60, 65, 67], pad2: [58, 60, 64, 67] },
    { bass: 41, pad: [56, 60, 63, 67] },
    { bass: 37, pad: [53, 56, 60, 63] },
    { bass: 39, pad: [58, 63, 68, 70], pad2: [58, 63, 67, 70] },
    { bass: 36, pad: [58, 61, 64, 67] },
  ];
  // the melody (original), per bar: [step, length in steps, midi note]
  const MELODY = [
    [[0, 3, 72], [3, 2, 75], [5, 4, 77], [9, 3, 75]],
    [[0, 6, 72], [6, 3, 68], [9, 3, 70]],
    [[0, 3, 73], [3, 3, 72], [6, 3, 68], [9, 3, 65]],
    [[0, 6, 67], [6, 6, 64]],
    [[0, 3, 72], [3, 2, 75], [5, 4, 79], [9, 3, 77]],
    [[0, 3, 75], [3, 3, 72], [6, 6, 68]],
    [[0, 3, 70], [3, 3, 72], [6, 3, 75], [9, 3, 67]],
    [[0, 3, 73], [3, 3, 72], [6, 3, 70], [9, 3, 64]],
  ];

  function impulse(c, seconds, decay) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  // shared effects: compressor → output, a long reverb, a triplet delay; plus a noise buffer for drums
  function buildFx(c) {
    const out = c.createGain();
    out.gain.value = 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    comp.connect(out);
    out.connect(c.destination);

    const rev = c.createConvolver();
    rev.buffer = impulse(c, 3.4, 2.4);
    const revOut = c.createGain();
    revOut.gain.value = 0.6;
    rev.connect(revOut);
    revOut.connect(comp);

    const dly = c.createDelay(2);
    dly.delayTime.value = STEP * 2;
    const dlp = c.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 2400;
    const fb = c.createGain();
    fb.gain.value = 0.33;
    dly.connect(dlp); dlp.connect(fb); fb.connect(dly);
    const dlyOut = c.createGain();
    dlyOut.gain.value = 0.5;
    dlp.connect(dlyOut); dlyOut.connect(comp);

    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    return { out, comp, rev, dly, noise };
  }

  // mix: [dry, reverb send, delay send] per part
  const MIX = {
    pad: [0.38, 0.35, 0], bass: [0.13, 0, 0], kick: [0.42, 0.02, 0], clap: [0.8, 0.6, 0], snap: [1, 0.6, 0],
    hat: [0.35, 0.05, 0], lead: [0.18, 0.16, 0.2], pluck: [0.5, 0.3, 0.6], fx: [0.4, 0.8, 0],
  };

  // per-play entry points; dropping them on pause silences notes that were already scheduled
  function newSession(c, fx, mix = MIX) {
    const master = c.createGain();
    const revSend = c.createGain();
    const dlySend = c.createGain();
    master.connect(fx.comp);
    revSend.connect(fx.rev);
    dlySend.connect(fx.dly);
    const part = (dry, rev, dly) => {
      const input = c.createGain();
      const d = c.createGain(); d.gain.value = dry; input.connect(d); d.connect(master);
      if (rev) { const r = c.createGain(); r.gain.value = rev; input.connect(r); r.connect(revSend); }
      if (dly) { const y = c.createGain(); y.gain.value = dly; input.connect(y); y.connect(dlySend); }
      return input;
    };
    const parts = { master, revSend, dlySend };
    Object.keys(MIX).forEach((k) => { parts[k] = part(...(mix[k] || [0, 0, 0])); });
    return parts;
  }

  /* instruments; e = { c: context, fx: shared effects, s: session parts } */
  function pad(e, notes, t, dur, vel) {
    const { c, s } = e;
    for (const m of notes) {
      for (const [det, pan] of [[-8, -0.45], [8, 0.45]]) {
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = mtof(m);
        o.detune.value = det + rnd(-2, 2);
        const f = c.createBiquadFilter();
        f.type = "lowpass";
        f.Q.value = 0.6;
        f.frequency.setValueAtTime(600, t);
        f.frequency.linearRampToValueAtTime(1600, t + dur * 0.5);
        f.frequency.linearRampToValueAtTime(800, t + dur + 1.3);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vel, t + Math.min(0.9, dur * 0.4));
        g.gain.setValueAtTime(vel, t + dur);
        g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.3);
        o.connect(f);
        f.connect(g);
        if (c.createStereoPanner) {
          const p = c.createStereoPanner();
          p.pan.value = pan;
          g.connect(p);
          p.connect(s.pad);
        } else {
          g.connect(s.pad);
        }
        o.start(t);
        o.stop(t + dur + 1.4);
      }
    }
  }

  function bass(e, m, t, dur, vel) {
    const { c, s } = e;
    const f0 = mtof(m);
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = f0;
    const o2 = c.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = f0 * 2;
    const h = c.createGain();
    h.gain.value = 0.35; // the octave harmonic keeps the bass audible on phone speakers
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.015);
    g.gain.setTargetAtTime(vel * 0.55, t + 0.05, 0.35);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.07);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    o.connect(g); o2.connect(h); h.connect(g); g.connect(lp); lp.connect(s.bass);
    o.start(t); o2.start(t);
    o.stop(t + dur + 0.6); o2.stop(t + dur + 0.6);
  }

  function kick(e, t, vel) {
    const { c, s } = e;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
    const g = c.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(g); g.connect(s.kick);
    o.start(t); o.stop(t + 0.8);
  }

  function noiseHit(e, dest, t, vel, len, type, freq, q) {
    const { c, fx } = e;
    const src = c.createBufferSource();
    src.buffer = fx.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q) f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.02);
  }
  const clap = (e, t, vel) => {
    noiseHit(e, e.s.clap, t, vel * 0.7, 0.018, "bandpass", 1300, 0.8);
    noiseHit(e, e.s.clap, t + 0.011, vel * 0.7, 0.018, "bandpass", 1300, 0.8);
    noiseHit(e, e.s.clap, t + 0.022, vel, 0.22, "bandpass", 1300, 0.8);
  };
  const snap = (e, t, vel) => noiseHit(e, e.s.snap, t, vel, 0.07, "bandpass", 2600, 0.9);
  const hat = (e, t, vel, len = 0.045) => noiseHit(e, e.s.hat, t, vel, len, "highpass", 7500);

  // soft electric piano (FM) for the melody
  function keys(e, m, t, dur, vel) {
    const { c, s } = e;
    const f0 = mtof(m);
    const car = c.createOscillator();
    car.type = "sine";
    car.frequency.value = f0;
    const mod = c.createOscillator();
    mod.type = "sine";
    mod.frequency.value = f0;
    const idx = c.createGain();
    idx.gain.setValueAtTime(f0 * 1.6, t);
    idx.gain.exponentialRampToValueAtTime(f0 * 0.08, t + 0.9);
    mod.connect(idx);
    idx.connect(car.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(vel * 0.35, t + 0.5);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.3);
    car.connect(g); g.connect(s.lead);
    car.start(t); mod.start(t);
    car.stop(t + dur + 1.6); mod.stop(t + dur + 1.6);
  }

  function pluck(e, m, t, vel) {
    const { c, s } = e;
    const o = c.createOscillator();
    o.type = "triangle";
    o.frequency.value = mtof(m);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(s.pluck);
    o.start(t); o.stop(t + 0.4);
  }

  // a rising "whoosh" into the fuller half
  function swell(e, t, len, vel) {
    const { c, fx, s } = e;
    const src = c.createBufferSource();
    src.buffer = fx.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.7;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(5000, t + len);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + len);
    g.gain.linearRampToValueAtTime(0.0001, t + len + 0.05);
    src.connect(f); f.connect(g); g.connect(s.fx);
    src.start(t); src.stop(t + len + 0.1);
  }

  // one bar of the arrangement. A 16-bar cycle: 8 soft bars (pads, bass, snaps) then 8 full bars.
  function scheduleBar(e, n, t) {
    const cyc = n % 16;
    const pass = Math.floor(n / 16);
    const ch = PROG[cyc % 8];
    const full = cyc >= 8;
    const at = (st) => t + st * STEP;

    if (ch.pad2) {
      pad(e, ch.pad, t, BAR / 2, 0.11);
      pad(e, ch.pad2, at(6), BAR / 2, 0.11);
    } else {
      pad(e, ch.pad, t, BAR, 0.11);
    }
    if (n < 2) return; // intro: pads only

    const r = ch.bass;
    bass(e, r, t, 6 * STEP, 0.9);
    bass(e, r, at(7), 1.5 * STEP, 0.6);
    bass(e, r + (cyc % 4 === 3 ? 10 : 7), at(9), 2.6 * STEP, 0.7);

    for (let st = 0; st < 12; st++) {
      const accent = st % 3 === 0 ? 0.55 : st % 3 === 2 ? 0.35 : 0.22;
      hat(e, at(st) + rnd(-0.004, 0.004), accent * (full ? 1 : 0.55) * rnd(0.85, 1.1));
    }
    if (cyc % 4 === 3) {
      for (let k = 0; k < 6; k++) hat(e, at(10) + k * (STEP / 3), 0.16 + k * 0.04);
    }

    if (full) {
      kick(e, t, 0.95);
      kick(e, at(7), 0.7);
      if (cyc % 2) kick(e, at(8), 0.5);
      clap(e, at(3), 0.8);
      clap(e, at(9), 0.8);
      for (let st = 0; st < 12; st++) {
        const notes = ch.pad2 && st >= 6 ? ch.pad2 : ch.pad;
        pluck(e, notes[st % notes.length] + 12, at(st), st % 3 === 0 ? 0.06 : 0.04);
      }
    } else {
      snap(e, at(3), 0.6);
      snap(e, at(9), 0.6);
      if (cyc === 0) kick(e, t, 0.5);
    }
    if (cyc === 7) swell(e, at(6), 6 * STEP, 0.12);

    if (full || cyc >= 4) {
      const lift = full && pass % 2 === 1 ? 12 : 0;
      const vel = (full ? 0.5 : 0.32) * (lift ? 0.7 : 1);
      for (const [st, len, m] of MELODY[cyc % 8]) keys(e, m + lift, at(st) + rnd(0, 0.012), len * STEP, vel * rnd(0.85, 1));
    }
  }

  /* ---------- player ---------- */
  const KEY = "ann.music.v2"; // on unless turned off (v2: earlier test choices are ignored)
  let wanted = true;
  try { const v = localStorage.getItem(KEY); if (v != null) wanted = v === "1"; } catch (e) { /* storage unavailable */ }
  const saveWanted = () => { try { localStorage.setItem(KEY, wanted ? "1" : "0"); } catch (e) { /* ignore */ } };

  let fx = null;
  let sess = null;
  let playing = false;
  let timer = 0;
  let nextBar = 0;
  let anchor = 0; // when a bar started, to know where the beat is
  let barNo = 0;
  let resumeOnShow = false;
  const listeners = [];
  const emit = () => listeners.forEach((fn) => { try { fn(playing); } catch (e) { /* ignore */ } });

  function tick() {
    if (!playing || !ctx) return;
    const now = ctx.currentTime;
    if (nextBar < now + 0.05) { nextBar = now + 0.1; anchor = nextBar; } // the tab was throttled: skip ahead instead of piling up
    const e = { c: ctx, fx, s: sess };
    while (nextBar < now + 2.4) {
      scheduleBar(e, barNo, nextBar);
      nextBar += BAR;
      barNo++;
    }
  }

  function start() {
    const c = window.AnnAudio.ctx();
    if (!c || playing) return;
    if (!fx) fx = buildFx(c);
    preferPlayback();
    sess = newSession(c, fx);
    playing = true;
    const now = c.currentTime;
    fx.out.gain.cancelScheduledValues(now);
    fx.out.gain.setValueAtTime(Math.max(fx.out.gain.value, 0.0001), now);
    fx.out.gain.linearRampToValueAtTime(LEVEL, now + 3);
    nextBar = now + 0.15;
    anchor = nextBar;
    tick();
    clearInterval(timer);
    timer = setInterval(tick, 200);
    emit();
  }

  function stop() {
    if (!playing) return;
    playing = false;
    clearInterval(timer);
    const now = ctx.currentTime;
    const old = sess;
    sess = null;
    [old.master, old.revSend, old.dlySend].forEach((g) => {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + 0.3);
    });
    setTimeout(() => { try { old.master.disconnect(); old.revSend.disconnect(); old.dlySend.disconnect(); } catch (e) { /* ignore */ } }, 400);
    fx.out.gain.cancelScheduledValues(now);
    fx.out.gain.setValueAtTime(fx.out.gain.value, now);
    fx.out.gain.linearRampToValueAtTime(0, now + 0.8);
    if (silentEl) silentEl.pause();
    emit();
  }

  // no music in a hidden tab; it comes back when the page is visible again
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (playing) { resumeOnShow = true; stop(); }
    } else if (resumeOnShow) {
      resumeOnShow = false;
      if (wanted) start();
    }
  });

  // render a stretch of the song offline (used to check levels while developing)
  async function render(seconds = 30, mix = MIX, from = 0) {
    const rate = 44100;
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const oc = new C(2, Math.ceil(rate * seconds), rate);
    const ofx = buildFx(oc);
    ofx.out.gain.value = LEVEL;
    const e = { c: oc, fx: ofx, s: newSession(oc, ofx, mix) };
    for (let t = 0.05, n = from; t < seconds; t += BAR, n++) scheduleBar(e, n, t);
    const buf = await oc.startRendering();
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    let peak = 0;
    const rms = [];
    for (let sec = 0; sec < Math.floor(seconds); sec++) {
      let sum = 0;
      for (let i = sec * rate; i < (sec + 1) * rate; i++) {
        peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
        sum += L[i] * L[i];
      }
      rms.push(Math.round(100 * Math.log10(sum / rate + 1e-12)) / 10);
    }
    return { peak: Math.round(peak * 1000) / 1000, rmsDb: rms };
  }

  window.AnnMusic = {
    get playing() { return playing; },
    get wanted() { return wanted; },
    start,
    stop,
    toggle() {
      if (playing) { wanted = false; stop(); } else { wanted = true; start(); }
      saveWanted();
      return playing;
    },
    onChange(fn) { listeners.push(fn); },
    // where in the beat the song is now (0..1), or -1 when it isn't playing
    phase() {
      if (!playing || !ctx) return -1;
      const t = ctx.currentTime - anchor;
      return t < 0 ? -1 : (t % BEAT) / BEAT;
    },
    prime: preferPlayback, // call from a tap, so an iPhone on silent still plays
    _render: render,
  };
})();
