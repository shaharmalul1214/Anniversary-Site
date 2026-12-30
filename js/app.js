/* Anniversary site: plain JavaScript, no libraries, no server.
   Works from any static host and straight from the file system (file://). */
(() => {
  "use strict";

  const SITE = window.SITE || {};
  const NAMES = Array.isArray(SITE.partners) && SITE.partners.length === 2 ? SITE.partners : ["לי אור", "שחר"];
  const reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // internal difficulty from data.js (1 easy, 2 medium, 3 hard; missing = medium). Never shown, only used for order:
  // mostly easy questions first and the deeper ones toward the end, with a little mixing so it never feels mechanical
  const level = (d) => (d === 1 || d === 3 ? d : 2);
  const gradual = (items) => items
    .map((x) => ({ x, k: level(x.d) + Math.random() * 1.6 }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.x);
  const fill = (tpl, vars) => String(tpl == null ? "" : tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  const pointsText = (n) => (n === 1 ? "נקודה אחת" : `${n} נקודות`);
  const missesText = (n) => (n === 1 ? "פספוס אחד" : `${n} פספוסים`);
  const scrollTop = () => window.scrollTo(0, 0);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable: fine */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  const HEART_PATH = "M23.6 0c-3.4 0-6.3 2.7-7.6 5.6C14.7 2.7 11.8 0 8.4 0 3.8 0 0 3.8 0 8.4c0 9.4 9.5 11.9 16 21.2 6.1-9.3 16-12.1 16-21.2C32 3.8 28.2 0 23.6 0z";
  const heartSvg = (cls = "") => `<svg class="${cls}" viewBox="0 0 32 30" aria-hidden="true"><path d="${HEART_PATH}"/></svg>`;

  /* ---------- sound (tiny synthesized chimes) + a short buzz on phones; both follow the sound button ---------- */
  const Sound = (() => {
    let on = store.get("ann.sound.v2", true); // on unless turned off
    const ac = () => (window.AnnAudio ? window.AnnAudio.ctx() : null); // shared with the music (js/music.js)
    const tone = (freq, at, dur, type, vol) => {
      const c = ac();
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      const t = c.currentTime + at;
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    // a digital beep, like a kitchen timer's: a square wave, flat, with clean edges
    const beep = (freq, at, dur, vol) => {
      const c = ac();
      if (!c) return;
      const o = c.createOscillator();
      const lp = c.createBiquadFilter();
      const g = c.createGain();
      const t = c.currentTime + at;
      o.type = "square";
      o.frequency.value = freq;
      lp.type = "lowpass";
      lp.frequency.value = 4200;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.setValueAtTime(vol, t + dur - 0.012);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(lp);
      lp.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    };
    const play = (fn) => { if (on) { try { fn(); } catch (e) { /* audio unavailable */ } } };
    return {
      get on() { return on; },
      toggle() { on = !on; store.set("ann.sound.v2", on); if (on) tone(880, 0, 0.3, "sine", 0.05); return on; },
      soft() { play(() => tone(880, 0, 0.3, "sine", 0.05)); },
      flip() { play(() => tone(620, 0, 0.12, "triangle", 0.05)); },
      tick() { play(() => tone(1250, 0, 0.04, "square", 0.015)); },
      match() { play(() => [523.25, 659.25, 783.99].forEach((f, i) => tone(f, i * 0.08, 0.5, "sine", 0.08))); },
      miss() { play(() => { tone(392, 0, 0.35, "triangle", 0.07); tone(311.13, 0.2, 0.55, "triangle", 0.07); }); },
      win() { play(() => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.12, 1, "sine", 0.08))); },
      pip() { play(() => beep(1400, 0, 0.08, 0.05)); }, // a timer's last seconds
      alarm() { play(() => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) beep(2000, r * 0.95 + i * 0.13, 0.07, 0.07); }); }, // time's up: bip-bip-bip-bip ×3
      buzz(pattern) { if (on && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* not supported */ } } },
      dtmf(d) {
        const row = { 1: 697, 2: 697, 3: 697, 4: 770, 5: 770, 6: 770, 7: 852, 8: 852, 9: 852, 0: 941 };
        const col = { 1: 1209, 4: 1209, 7: 1209, 2: 1336, 5: 1336, 8: 1336, 0: 1336, 3: 1477, 6: 1477, 9: 1477 };
        play(() => { tone(row[d], 0, 0.16, "sine", 0.045); tone(col[d], 0, 0.16, "sine", 0.045); });
      },
      ring(times) { play(() => { for (let i = 0; i < times; i++) { tone(400, i * 1.5, 0.95, "sine", 0.035); tone(450, i * 1.5, 0.95, "sine", 0.035); } }); },
      sit() { play(() => [950, 1400, 1800].forEach((f, i) => tone(f, i * 0.33, 0.3, "sine", 0.035))); },
      answer() { play(() => [659.25, 987.77, 1318.5].forEach((f, i) => tone(f, i * 0.11, 0.7, "sine", 0.06))); },
      page() {
        play(() => {
          const c = ac();
          if (!c) return;
          const len = Math.floor(c.sampleRate * 0.34);
          const buf = c.createBuffer(1, len, c.sampleRate);
          const d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.6) * (0.55 + 0.45 * Math.sin(t * 38)); }
          const src = c.createBufferSource();
          src.buffer = buf;
          const bp = c.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = 2600;
          bp.Q.value = 0.6;
          const g = c.createGain();
          g.gain.value = 0.1;
          src.connect(bp);
          bp.connect(g);
          g.connect(c.destination);
          src.start();
        });
      },
    };
  })();

  /* ---------- background: stars + floating hearts ---------- */
  function buildSky() {
    const sky = $("#sky");
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 46; i++) {
      const s = document.createElement("i");
      s.className = "star";
      s.style.cssText = `left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 100).toFixed(2)}%;` +
        `--s:${(1 + Math.random() * 2).toFixed(1)}px;--d:${(2.5 + Math.random() * 4).toFixed(1)}s;--delay:${(-Math.random() * 6).toFixed(1)}s`;
      frag.appendChild(s);
    }
    const hearts = reduceMotion ? 0 : (window.innerWidth < 640 ? 13 : 22);
    for (let i = 0; i < hearts; i++) {
      const h = document.createElement("span");
      const size = 10 + Math.random() * 26;
      h.className = "fheart";
      h.innerHTML = heartSvg();
      h.style.cssText = `left:${(Math.random() * 100).toFixed(2)}%;--size:${size.toFixed(0)}px;` +
        `--dur:${(13 + Math.random() * 14).toFixed(1)}s;--delay:${(-Math.random() * 27).toFixed(1)}s;` +
        `--sway:${(Math.random() * 70 - 35).toFixed(0)}px;--op:${(0.16 + Math.random() * 0.34).toFixed(2)}`;
      frag.appendChild(h);
    }
    sky.appendChild(frag);
  }

  /* hearts burst from a point (matches, prizes, tapping the big heart) */
  function burst(x, y, count = 28) {
    if (reduceMotion) return;
    const layer = $("#fx");
    const colors = ["#ff5c8a", "#ff8fb0", "#ffc8d8", "#f6c97a", "#ff3d74"];
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      const ang = Math.random() * Math.PI * 2;
      const dist = 70 + Math.random() * 170;
      p.className = "burst";
      p.innerHTML = heartSvg();
      p.style.cssText = `left:${x}px;top:${y}px;color:${colors[i % colors.length]};` +
        `--dx:${(Math.cos(ang) * dist).toFixed(0)}px;--dy:${(Math.sin(ang) * dist - 50).toFixed(0)}px;` +
        `--r:${(Math.random() * 90 - 45).toFixed(0)}deg;--sc:${(0.6 + Math.random() * 0.9).toFixed(2)}`;
      layer.appendChild(p);
      setTimeout(() => p.remove(), 1500);
    }
  }
  const burstFrom = (el, count) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, count);
  };

  /* ---------- home ---------- */
  function parseDate(s) {
    const v = String(s || "").trim();
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?$/);
    let d = null;
    if (m) d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
    m = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (m) d = new Date(+m[3], +m[2] - 1, +m[1]);
    return d && !isNaN(d) ? d : null;
  }
  const fmtDate = (d) => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;

  function initHome() {
    const title = SITE.title || "שנה ראשונה ביחד";
    $("#hero-title").textContent = title;
    $("#hero-sub").textContent = SITE.subtitle || "";
    $("#name-a").textContent = NAMES[0];
    $("#name-b").textContent = NAMES[1];
    document.title = `${NAMES[0]} ♥ ${NAMES[1]} · ${title}`;

    const start = parseDate(SITE.startDate);
    const kicker = $("#hero-kicker");
    if (!start) {
      kicker.textContent = "✦ יום השנה הראשון שלנו ✦";
    } else {
      const first = new Date(start);
      first.setFullYear(start.getFullYear() + 1);
      kicker.textContent = `✦ ${fmtDate(start)} — ${fmtDate(first)} ✦`;

      const els = { d: $("#c-days"), h: $("#c-hours"), m: $("#c-mins"), s: $("#c-secs") };
      const tick = () => {
        let ms = Math.max(0, Date.now() - start.getTime());
        const d = Math.floor(ms / 864e5); ms -= d * 864e5;
        const h = Math.floor(ms / 36e5); ms -= h * 36e5;
        const m = Math.floor(ms / 6e4); ms -= m * 6e4;
        els.d.textContent = d;
        els.h.textContent = h;
        els.m.textContent = m;
        els.s.textContent = Math.floor(ms / 1e3);
      };
      tick();
      setInterval(tick, 1000);
      $("#counter").hidden = false;

      const now = new Date();
      const years = now.getFullYear() - start.getFullYear();
      if (years > 0 && now.getMonth() === start.getMonth() && now.getDate() === start.getDate()) {
        const ribbon = $("#ribbon");
        ribbon.textContent = years === 1 ? "🎉 היום בדיוק שנה! 🎉" : years === 2 ? "🎉 היום בדיוק שנתיים! 🎉" : `🎉 היום בדיוק ${years} שנים! 🎉`;
        ribbon.hidden = false;
        setTimeout(() => burst(window.innerWidth / 2, window.innerHeight * 0.3, 40), 900);
      }

      // before the first anniversary: a small countdown under the counter
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const firstDay = new Date(first.getFullYear(), first.getMonth(), first.getDate());
      const left = Math.round((firstDay - today) / 864e5);
      const note = $("#counter-note");
      if (left > 1) note.textContent = `עוד ${left} ימים ליום השנה הראשון 💕`;
      else if (left === 1) note.textContent = "מחר זה קורה: יום השנה הראשון! 💕";
      note.hidden = left < 1;
    }

    $("#big-heart").addEventListener("click", (e) => { burstFrom(e.currentTarget, 26); Sound.soft(); });
  }

  /* ---------- love letter ---------- */
  function initLetter() {
    const L = SITE.letter;
    const spot = $("#letter-spot");
    if (!L || !Array.isArray(L.body) || !L.body.length) { spot.hidden = true; return; }

    const env = $("#envelope");
    const modal = $("#letter-modal");
    const closeBtn = $("#letter-close");
    const paper = $(".letter", modal);
    const body = $("#letter-body");
    const to = $("#letter-to");
    const sign = $("#letter-sign");
    const prev = $("#letter-prev");
    const next = $("#letter-next");

    // body: one paragraph per line. "---" starts a new page, "> " is a big quote, "- " a line in a list,
    // **words** are bold and *words* get a highlighter
    const fmt = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<mark>$1</mark>");
    const pages = [[]];
    L.body.forEach((p) => {
      const s = String(p).trim();
      if (s === "---") pages.push([]);
      else if (s) pages[pages.length - 1].push(s);
    });
    const pageHtml = (items) => {
      let html = "";
      let k = 0; // order of appearance
      for (let j = 0; j < items.length; j++) {
        if (items[j].startsWith("- ")) {
          let lis = "";
          for (; j < items.length && items[j].startsWith("- "); j++) lis += `<li style="--i:${k++}">${fmt(items[j].slice(2))}</li>`;
          j--;
          html += `<ul class="letter-list">${lis}</ul>`;
        } else if (items[j].startsWith("> ")) {
          html += `<blockquote class="letter-quote" style="--i:${k++}">${fmt(items[j].slice(2))}</blockquote>`;
        } else {
          html += `<p style="--i:${k++}">${fmt(items[j])}</p>`;
        }
      }
      return { html, k };
    };
    to.textContent = L.greeting || "";
    sign.innerHTML = esc(L.signature || "").replace(/\n/g, "<br>");
    $("#letter-nav").hidden = pages.length < 2;
    $("#letter-dots").innerHTML = pages.map(() => "<i></i>").join("");
    let page = 0;
    const showPage = (n, turning) => {
      page = Math.max(0, Math.min(pages.length - 1, n));
      const last = page === pages.length - 1;
      const { html, k } = pageHtml(pages[page]);
      body.classList.toggle("page-turn", !!turning); // not "turn": that class belongs to the match game
      body.innerHTML = html;
      to.hidden = page > 0;
      sign.hidden = !last;
      sign.style.setProperty("--i", k);
      prev.style.visibility = page > 0 ? "" : "hidden";
      next.style.visibility = last ? "hidden" : "";
      $$("#letter-dots i").forEach((d, i) => d.classList.toggle("on", i === page));
      paper.scrollTop = 0;
    };
    let turning = false;
    // the old page lifts off the spine: a copy of it turns over the real paper, which already shows the new page
    const turn = (d) => {
      if (modal.hidden || turning || page + d < 0 || page + d >= pages.length) return;
      Sound.page();
      if (reduceMotion) { showPage(page + d, true); return; }
      turning = true;
      const sheet = paper.cloneNode(true);
      sheet.removeAttribute("id");
      sheet.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      sheet.setAttribute("aria-hidden", "true");
      sheet.classList.add("turn-sheet");
      if (d < 0) sheet.classList.add("prev");
      Object.assign(sheet.style, { left: `${paper.offsetLeft}px`, top: `${paper.offsetTop}px`, width: `${paper.offsetWidth}px`, height: `${paper.offsetHeight}px` });
      modal.appendChild(sheet);
      sheet.scrollTop = paper.scrollTop;
      showPage(page + d, true);
      setTimeout(() => { sheet.remove(); turning = false; }, 640);
    };
    prev.addEventListener("click", () => turn(-1));
    next.addEventListener("click", () => turn(1));
    let sx = 0;
    let sy = 0;
    paper.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
    paper.addEventListener("pointerup", (e) => {
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) turn(dx > 0 ? 1 : -1); // RTL: a swipe to the right turns forward, like a Hebrew book
    });

    let opening = false;
    const open = () => {
      showPage(0, false);
      modal.hidden = false;
      document.body.classList.add("no-scroll");
      requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add("show")));
      closeBtn.focus({ preventScroll: true });
      opening = false;
    };
    const close = () => {
      modal.classList.remove("show");
      document.body.classList.remove("no-scroll");
      setTimeout(() => { modal.hidden = true; env.classList.remove("open"); }, reduceMotion ? 0 : 380);
      env.focus({ preventScroll: true });
    };
    env.addEventListener("click", () => {
      if (opening) return;
      opening = true;
      env.classList.add("open");
      Sound.soft();
      setTimeout(open, reduceMotion ? 0 : 950);
    });
    closeBtn.addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.addEventListener("keydown", (e) => {
      if (modal.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") turn(1); // RTL: left is forward
      else if (e.key === "ArrowRight") turn(-1);
    });
  }

  /* ---------- top bar ---------- */
  const ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>';
  function initTopbar() {
    const btn = $("#tb-sound");
    const paint = () => {
      btn.innerHTML = Sound.on ? ICON_SOUND_ON : ICON_SOUND_OFF;
      btn.setAttribute("aria-pressed", String(Sound.on));
      btn.title = Sound.on ? "השתקת צלילים" : "הפעלת צלילים";
    };
    paint();
    btn.addEventListener("click", () => { Sound.toggle(); paint(); });
  }

  /* ---------- background music (js/music.js) ---------- */
  function initMusic() {
    const M = window.AnnMusic;
    const btn = $("#tb-music");
    if (!M) { btn.hidden = true; return; }
    const paint = () => {
      btn.classList.toggle("on", M.playing); // bars move while it plays
      btn.classList.toggle("off", !M.wanted); // crossed out only when it was turned off
      btn.setAttribute("aria-pressed", String(M.wanted));
      btn.title = M.playing ? "השתקת המוזיקה" : M.wanted ? "המוזיקה מתחילה בלחיצה הראשונה" : "הפעלת מוזיקה";
    };
    M.onChange(paint);
    paint();
    btn.addEventListener("click", () => M.toggle());

    // while the music plays, the big heart beats with it: lub-dub, at the song's tempo
    const heart = $("#big-heart");
    let raf = 0;
    const pulse = () => {
      raf = 0;
      const ph = M.phase ? M.phase() : -1;
      if (ph < 0 || document.hidden || document.body.dataset.screen !== "home") { heart.classList.remove("synced"); return; }
      heart.classList.add("synced");
      const lub = Math.exp(-ph * 10);
      const dub = ph > 0.16 ? 0.6 * Math.exp(-(ph - 0.16) * 12) : 0;
      heart.style.setProperty("--pulse", (1 + 0.15 * lub + 0.09 * dub).toFixed(3));
      raf = requestAnimationFrame(pulse);
    };
    const kick = () => { if (!raf && !reduceMotion) raf = requestAnimationFrame(pulse); };
    M.onChange(kick);
    window.addEventListener("hashchange", () => setTimeout(kick, 60));
    document.addEventListener("visibilitychange", kick);
    kick();

    // a one-time hint, so the button is easy to find
    const tip = () => {
      if (store.get("ann.music.tip", false)) return;
      store.set("ann.music.tip", true);
      const t = $("#toast");
      t.textContent = "🎵 מוזיקה ברקע · אפשר לכבות למעלה";
      t.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add("show")));
      setTimeout(() => { t.classList.remove("show"); setTimeout(() => { t.hidden = true; }, 450); }, 4500);
    };

    // browsers allow sound only after a tap: the music starts with the first tap anywhere (unless it was turned off)
    const wake = (e) => {
      if (!M.wanted || (e.target && e.target.closest && e.target.closest("#tb-music"))) return;
      window.AnnAudio.ctx();
      if (!M.playing) { M.start(); tip(); }
    };
    ["click", "touchend", "keydown"].forEach((type) => document.addEventListener(type, wake, { capture: true, passive: true }));
  }

  /* =====================================================================
     Mode 1: cards with questions about us
     ===================================================================== */
  const Cards = (() => {
    const KEY = "ann.cards.v2";
    const CAT_ICON = { "חלומות": "✨", "זיכרונות": "📸", "דברים לעשות ביחד": "🧭", "שאלות שלא שואלים ביום־יום": "🌙", "השנה שלנו": "💞" };
    let deck = [];
    let i = 0;
    let started = false;
    let busy = false;
    let askResume = false; // show "continue / start over" before the deck
    const list = () => (Array.isArray(window.CARD_QUESTIONS) ? window.CARD_QUESTIONS : [])
      .map((x) => (typeof x === "string" ? { q: x } : x))
      .filter((x) => x && x.q);

    const card = () => $("#pcard");

    const save = () => store.set(KEY, { order: deck.map((c) => c.q), i });
    function reset() { deck = gradual(list()); i = 0; save(); }

    // the saved deck, matched against the current questions (new ones go to the end, removed ones drop out)
    function load() {
      const saved = store.get(KEY, null);
      if (!saved || !Array.isArray(saved.order)) return false;
      const current = list();
      const byQ = new Map(current.map((c) => [c.q, c]));
      const kept = saved.order.map((q) => byQ.get(q)).filter(Boolean);
      if (!kept.length) return false;
      const keptSet = new Set(kept.map((c) => c.q));
      deck = kept.concat(gradual(current.filter((c) => !keptSet.has(c.q))));
      i = Math.min(Math.max(0, Number(saved.i) || 0), deck.length);
      return true;
    }

    function render() {
      const total = deck.length;
      const resume = askResume && total > 0 && i > 0 && i < total;
      $("#cards-resume").hidden = !resume;
      $("#cards-empty").hidden = total > 0;
      $("#cards-stage").hidden = resume || !total || i >= total;
      $("#cards-end").hidden = resume || !total || i < total;
      $("#c-shuffle").hidden = resume || !total || i >= total;
      // no card numbers or totals anywhere: the deck is for talking, not for counting
      if (resume || i >= total) return;

      const c = deck[i];
      const q = String(c.q);
      $("#pcard-num").textContent = c.c ? `${CAT_ICON[c.c] || "💬"} ${c.c}` : "💬";
      const qEl = $("#pcard-q");
      qEl.textContent = q;
      qEl.className = "pcard-q" + (q.length > 120 ? " xlong" : q.length > 70 ? " long" : "");
      $("#pcard-a").hidden = true;
      $("#pcard-a-text").textContent = c.a || "";
      $("#pcard-hint").hidden = !!c.a;
      $("#c-prev").disabled = i === 0;
      updateReveal();
    }

    function updateReveal() {
      const c = deck[i];
      $("#c-reveal").hidden = !(c && c.a && $("#pcard-a").hidden);
    }

    function reveal() {
      $("#pcard-a").hidden = false;
      Sound.soft();
      updateReveal();
    }

    // dir: +1 next, -1 previous. fly: which way the old card leaves ("out-next" = left, "out-prev" = right)
    function go(dir, fly) {
      if (busy) return;
      const next = i + dir;
      if (next < 0 || next > deck.length) return;
      const el = card();
      const swap = () => {
        i = next;
        save();
        el.classList.add("no-anim");
        el.classList.remove("out-next", "out-prev", "dragging");
        el.style.transform = "";
        el.classList.add("in");
        render();
        void el.offsetWidth; // apply the start position before animating in
        el.classList.remove("no-anim");
        requestAnimationFrame(() => { el.classList.remove("in"); busy = false; });
      };
      busy = true;
      if (reduceMotion || i >= deck.length) { swap(); return; }
      el.classList.remove("dragging");
      el.style.transform = "";
      el.classList.add(fly || (dir > 0 ? "out-next" : "out-prev"));
      Sound.flip();
      setTimeout(swap, 330);
    }

    // drag the card sideways (finger or mouse); past the threshold it flies off and the next card comes
    function initSwipe() {
      const el = card();
      let id = null;
      let sx = 0;
      let sy = 0;
      let dx = 0;
      let tracking = false;
      let dragging = false;
      el.addEventListener("pointerdown", (e) => {
        if (busy || (e.pointerType === "mouse" && e.button !== 0)) return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0;
        tracking = true; dragging = false;
      });
      el.addEventListener("pointermove", (e) => {
        if (!tracking || e.pointerId !== id) return;
        dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (!dragging) {
          if (Math.abs(dx) < 10) return;
          if (Math.abs(dy) > Math.abs(dx)) { tracking = false; return; } // a vertical scroll, not a swipe
          dragging = true;
          el.classList.add("dragging");
          try { el.setPointerCapture(id); } catch (err) { /* synthetic pointer */ }
        }
        el.style.transform = `translateX(${dx}px) rotate(${(dx / 16).toFixed(2)}deg)`;
      });
      const end = (e) => {
        if (!tracking || e.pointerId !== id) return;
        tracking = false;
        if (!dragging) return; // a tap does nothing; the question is already showing
        if (Math.abs(dx) > Math.min(90, el.offsetWidth * 0.25)) {
          go(1, dx < 0 ? "out-next" : "out-prev");
        } else {
          el.classList.remove("dragging");
          el.style.transform = "";
        }
      };
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
    }

    function init() {
      initSwipe();
      $("#c-next").addEventListener("click", () => go(1));
      $("#c-prev").addEventListener("click", () => go(-1));
      $("#c-reveal").addEventListener("click", reveal);
      $("#c-last").addEventListener("click", () => go(-1));
      const restart = () => { reset(); busy = false; card().classList.remove("out-next", "out-prev", "in", "dragging"); card().style.transform = ""; render(); Sound.soft(); };
      $("#c-shuffle").addEventListener("click", restart);
      $("#c-restart").addEventListener("click", restart);
      $("#c-continue").addEventListener("click", () => { askResume = false; render(); Sound.soft(); });
      $("#c-new").addEventListener("click", () => { askResume = false; restart(); });
      document.addEventListener("keydown", (e) => {
        if (document.body.dataset.screen !== "cards" || !$("#letter-modal").hidden) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); go(1); }      // RTL: left = forward
        else if (e.key === "ArrowRight") { e.preventDefault(); go(-1); }
      });
    }

    function enter() {
      if (!started) { started = true; if (!load()) reset(); }
      askResume = i > 0 && i < deck.length;
      render();
    }

    // for the game menu: where the deck stopped, if it's in the middle
    function summary() {
      if (!started && !load()) return "";
      return i > 0 && i < deck.length ? "▶ עצרנו באמצע החפיסה" : "";
    }

    return { init, enter, summary };
  })();

  /* =====================================================================
     Mode 2: "באותו ראש?"
     Both answer in secret and compare. Every match is a point, every miss is counted;
     prizes and punishments unlock only at the milestones set in data.js.
     ===================================================================== */
  const Match = (() => {
    const KEY = "ann.match.v2";
    let st = null;
    let askResume = false; // show "continue / start over" before the saved game
    const T = {};
    const B = {};

    const questions = () => (Array.isArray(window.MATCH_QUESTIONS) ? window.MATCH_QUESTIONS : [])
      .map((x) => (typeof x === "string" ? { q: x } : x))
      .filter((x) => x && x.q);
    // "who" questions (מי מאיתנו…? / למי…?) are answered by tapping one of the two names, and judged by themselves
    const isWho = (q) => /^ל?מי\s/.test(String(q || "").trim());

    /* a timer for the prizes and punishments that take time: "20 שניות", "דקה", "שתי דקות", "5 דקות",
       "עשר הדקות"… in the text; with "לכל אחד" or "כל אחד בתורו" it runs twice, once for each of you */
    const HEB_NUM = { "שתי": 2, "שלוש": 3, "ארבע": 4, "חמש": 5, "שש": 6, "שבע": 7, "שמונה": 8, "תשע": 9, "עשר": 10 };
    function timerOf(text) {
      const t = String(text || "");
      let m;
      let sec = 0;
      if ((m = t.match(/(\d+)\s*שניות/))) sec = Number(m[1]);
      else if ((m = t.match(/(\d+)\s*דקות/))) sec = Number(m[1]) * 60;
      else if ((m = t.match(/(שתי|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר)\s+ה?דקות/))) sec = HEB_NUM[m[1]] * 60;
      else if (/(^|[\s(])דקה(?=[\s,.!:)]|$)/.test(t)) sec = 60;
      return sec ? { sec, turns: /לכל אחד|כל אחד בתורו/.test(t) ? 2 : 1 } : null;
    }
    const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    function timerHtml(text) {
      const t = timerOf(text);
      if (!t) return "";
      return `
            <div class="ctimer" id="m-timer" data-sec="${t.sec}" data-turns="${t.turns}">
              <button type="button" class="ctimer-btn">
                <span class="ctimer-ico" aria-hidden="true">⏱</span>
                <span class="ctimer-time">${clock(t.sec)}</span>
                <span class="ctimer-act">הפעלה</span>
              </button>
              <div class="ctimer-bar" aria-hidden="true"><i></i></div>
              <div class="ctimer-note" role="status">${t.turns > 1 ? "כל אחד בתורו" : ""}</div>
            </div>`;
    }
    function bindTimer() {
      const box = $("#m-timer");
      if (!box) return;
      const total = Number(box.dataset.sec) * 1000;
      const turns = Number(box.dataset.turns) || 1;
      const time = $(".ctimer-time", box);
      const act = $(".ctimer-act", box);
      const bar = $(".ctimer-bar i", box);
      const note = $(".ctimer-note", box);
      let left = total; // ms left in this turn
      let end = 0; // when this turn ends, while it runs (from the clock, so a locked phone doesn't stop it)
      let turn = 1;
      let tick = 0;
      let shown = -1;
      const stop = () => { clearInterval(tick); tick = 0; };
      const draw = () => {
        const s = Math.ceil(left / 1000);
        time.textContent = clock(s);
        bar.style.width = `${(100 * (1 - left / total)).toFixed(2)}%`;
        if (tick && s !== shown && s > 0 && s <= 3) Sound.pip();
        shown = s;
      };
      const over = () => {
        stop();
        box.classList.remove("running");
        box.classList.add("over");
        Sound.alarm();
        Sound.buzz([200, 80, 200, 80, 200]);
        act.textContent = turn < turns ? "התור השני" : "שוב";
        note.textContent = turn < turns ? "הזמן נגמר! עכשיו מתחלפים 🔄" : "הזמן נגמר! 🔔";
      };
      const loop = () => {
        if (!box.isConnected) { stop(); return; }
        left = Math.max(0, end - Date.now());
        draw();
        if (left <= 0) over();
      };
      $(".ctimer-btn", box).addEventListener("click", () => {
        if (tick) { // running: pause
          left = Math.max(0, end - Date.now());
          if (left <= 0) { loop(); return; }
          stop();
          draw();
          box.classList.remove("running");
          act.textContent = "המשך";
          return;
        }
        if (left <= 0) { // the next turn, or once more from the start
          turn = turn < turns ? turn + 1 : 1;
          left = total;
          box.classList.remove("over");
          note.textContent = turns > 1 ? (turn === 2 ? "התור השני" : "כל אחד בתורו") : "";
        }
        end = Date.now() + left;
        box.classList.add("running");
        act.textContent = "עצירה";
        Sound.soft();
        tick = setInterval(loop, 200);
        loop();
      });
      draw();
    }

    const levels = (kind) => {
      const raw = window[kind === "prize" ? "PRIZE_LEVELS" : "PUNISHMENT_LEVELS"];
      return (Array.isArray(raw) ? raw : [])
        .map((l) => ({
          at: Number(l && l.at),
          options: (Array.isArray(l && l.options) ? l.options : [l && (l.reward || l.task || l.text)]).filter(Boolean),
        }))
        .filter((l) => l.at > 0 && l.options.length)
        .sort((a, b) => a.at - b.at);
    };
    // the milestones from data.js, then one more every 10 until the end of the game, picked from the
    // top three levels, so a long game keeps its prizes and punishments coming
    const EXTRA_EVERY = 10;
    function levelsFor(kind, total) {
      const base = levels(kind);
      if (!base.length) return [];
      const out = base.filter((l) => l.at <= total);
      const pool = [].concat(...base.slice(-3).map((l) => l.options));
      for (let at = base[base.length - 1].at + EXTRA_EVERY; at <= total; at += EXTRA_EVERY) out.push({ at, options: pool });
      return out;
    }

    const save = () => (st ? store.set(KEY, st) : store.del(KEY));
    const newRound = (r) => ({ first: r % 2, turn: r % 2, step: 1, ans: ["", ""], match: null, unlock: null, shown: false });

    function start() {
      const all = questions();
      if (!all.length) return;
      st = {
        phase: "answer", qs: gradual(all).map((x) => x.q), total: all.length, round: 0,
        score: 0, misses: 0, log: [], rewards: [], used: [], pc: [0, 0],
        cur: newRound(0), celebrated: false,
      };
      Sound.soft();
      render();
    }

    function quit() { st = null; save(); render(); scrollTop(); }

    /* ---- pieces ---- */
    // a row of milestones: 🎁 ──③──⑤──⑩  (filled up to `count`)
    function ladder(kind, count, total, fresh) {
      const all = levelsFor(kind, total);
      if (!all.length) return "";
      // a window of up to five milestones: the last one reached and the next ones
      const next = all.findIndex((l) => l.at > count);
      const from = next === -1 ? Math.max(0, all.length - 5) : Math.max(0, next - 1);
      const lv = all.slice(from, from + 5);
      let prev = from > 0 ? all[from - 1].at : 0;
      const steps = lv.map((l) => {
        const part = Math.max(0, Math.min(1, (count - prev) / (l.at - prev)));
        prev = l.at;
        const cls = (count >= l.at ? " done" : "") + (fresh && count === l.at ? " fresh" : "");
        return `<span class="lseg"><i style="width:${(part * 100).toFixed(0)}%"></i></span><span class="lnode${cls}">${l.at}</span>`;
      }).join("");
      const label = `${kind === "prize" ? "פרסים" : "עונשים"} ב־${lv.map((l) => l.at).join(", ")}. עד עכשיו: ${count}`;
      return `<div class="ladder ${kind}" role="img" aria-label="${esc(label)}"><span class="lstart" aria-hidden="true">${kind === "prize" ? "🎁" : "😈"}</span>${steps}</div>`;
    }

    function nextHint(kind) {
      const count = kind === "prize" ? st.score : st.misses;
      const lv = levelsFor(kind, st.total);
      if (!lv.length) return "";
      const next = lv.find((l) => l.at > count);
      if (!next) return kind === "prize" ? "כל הפרסים של המשחק כבר אצלכם! 🏆" : "נגמרו העונשים, איזה מזל 😅";
      const need = next.at - count;
      if (need > st.total - (st.round + 1)) return ""; // can't be reached with the questions left
      const first = !lv.some((l) => l.at <= count);
      return kind === "prize"
        ? `עוד ${need === 1 ? "נקודה אחת" : `${need} נקודות`} ל${first ? "פרס הראשון" : "פרס הבא"} 🎁`
        : `עוד ${need === 1 ? "פספוס אחד" : `${need} פספוסים`} ל${first ? "עונש הראשון" : "עונש הבא"} 😈`;
    }
    const hint = (kind) => { const t = nextHint(kind); return t ? `<p class="next-hint">${esc(t)}</p>` : ""; };

    const bar = () => `
      <div class="mbar">
        <span class="mbar-stats">
          <span class="pill win" title="נקודות">💞 <b>${st.score}</b></span>
          <span class="pill miss" title="פספוסים">💔 <b>${st.misses}</b></span>
        </span>
        <button type="button" class="mbar-exit" id="m-exit">יציאה ✕</button>
      </div>`;

    const qcard = (small) => `
      <div class="qcard${small ? " small" : ""}">
        <span class="qcard-k" aria-hidden="true">♥</span>
        <p>${esc(st.qs[st.round])}</p>
      </div>`;

    function setup() {
      const n = questions().length;
      return `
      <div class="panel setup">
        <div class="kicker">✦ משחק התאמות ✦</div>
        <h2 class="page-title sm">באותו ראש?</h2>
        <ol class="rules">
          <li>מופיעה שאלה, וכל אחד עונה בתורו.</li>
          <li>בלי להציץ בתשובה של השני!&nbsp;🙈</li>
          <li>חושפים את התשובות: יש התאמה?</li>
          <li>כל התאמה שווה נקודה&nbsp;💞</li>
          <li>כל פספוס נספר&nbsp;💔</li>
          <li>בתחנות בדרך: פרס&nbsp;🎁 או עונש&nbsp;😈</li>
        </ol>
        <div class="setup-ladders" id="m-ladders"></div>
        <p class="setup-note">מתחילים בקלילות ומעמיקים בהדרגה. אפשר לעצור מתי שרוצים ולהמשיך בפעם אחרת.</p>
        <div><button type="button" class="btn btn-primary btn-lg" id="m-start"${n ? "" : " disabled"}>מתחילים 💞</button></div>
      </div>`;
    }

    T.answer = () => {
      const p = st.cur.turn;
      const name = NAMES[p];
      const second = st.cur.step === 2;
      if (isWho(st.qs[st.round])) {
        return `
      <div class="panel play turn-${p}${second ? " second" : ""}">
        <div class="turn"><span aria-hidden="true">👆</span> התור של <b>${esc(name)}</b></div>
        ${qcard(false)}
        <div class="who-pick" role="group" aria-label="התשובה של ${esc(name)}">
          ${[0, 1].map((k) => `<button type="button" class="who-opt" data-p="${k}">${esc(NAMES[k])}</button>`).join("")}
        </div>
        <div class="peek">בלי להציץ! 🙈</div>
      </div>`;
      }
      return `
      <div class="panel play turn-${p}${second ? " second" : ""}">
        <div class="turn"><span aria-hidden="true">✍️</span> התור של <b>${esc(name)}</b></div>
        ${qcard(false)}
        <label class="sr-only" for="m-ans">התשובה של ${esc(name)}</label>
        <textarea id="m-ans" class="answer-input" rows="2" maxlength="160" placeholder="התשובה של ${esc(name)}…" enterkeyhint="${second ? "done" : "next"}" autocomplete="off"></textarea>
        <div class="peek">בלי להציץ! 🙈</div>
        <button type="button" class="btn btn-primary" id="m-submit" disabled>${second ? "גילוי התשובות ✨" : "שמירה והמשך ✓"}</button>
      </div>`;
    };

    T.reveal = () => {
      const who = isWho(st.qs[st.round]);
      const same = st.cur.ans[0] === st.cur.ans[1];
      return `
      <div class="panel play">
        ${qcard(true)}
        <div class="answers${who ? " who" : ""}">
          ${[0, 1].map((p) => `
            <div class="acard" style="--i:${p}">
              <div class="acard-name">${esc(NAMES[p])}</div>
              <div class="acard-text">${who ? `<span class="acard-pick">${esc(st.cur.ans[p])}</span>` : esc(st.cur.ans[p])}</div>
            </div>`).join("")}
        </div>
        ${who ? `
        <div class="ask">${same ? "💞 שניכם בחרתם אותו דבר!" : "💔 כל אחד בחר מישהו אחר"}</div>
        <div class="judge one">
          <button type="button" class="btn btn-primary" id="m-auto">המשך ←</button>
        </div>` : `
        <div class="ask">נו… יש התאמה?</div>
        <div class="judge">
          <button type="button" class="btn btn-primary" id="m-yes">💞 יש התאמה!</button>
          <button type="button" class="btn btn-ghost" id="m-no">💔 לא ממש</button>
        </div>`}
      </div>`;
    };

    T.result = () => {
      const c = st.cur;
      const u = c.unlock;
      const last = st.round + 1 >= st.total;
      const next = `<button type="button" class="btn btn-primary" id="m-next">${u ? "בוצע ✓ " : ""}${last ? "לתוצאות 🏁" : "לשאלה הבאה"}</button>`;
      if (c.match) {
        return `
        <div class="panel result win${u ? " unlocked" : ""}">
          <div class="result-emoji" aria-hidden="true">${u ? "🎁" : "💞"}</div>
          <h3 class="result-title">יש התאמה!</h3>
          <div class="result-sub">${u ? `הגעתם ל־${pointsText(st.score)}, וזה אומר פרס!` : `+1 נקודה · יש לכם ${pointsText(st.score)}`}</div>
          ${ladder("prize", st.score, st.total, true)}
          ${u ? `
          <div class="coupon">
            <div class="coupon-k">🎁 הפרס שלכם</div>
            <div class="coupon-text">${esc(u.text)}</div>
            ${timerHtml(u.text)}
          </div>` : hint("prize")}
          ${next}
        </div>`;
      }
      return `
        <div class="panel result lose${u ? " unlocked" : ""}">
          <div class="result-emoji" aria-hidden="true">${u ? "😈" : "💔"}</div>
          <h3 class="result-title">${u ? "הגיע הזמן לעונש!" : "אין התאמה הפעם"}</h3>
          <div class="result-sub">${u ? `צברתם ${missesText(st.misses)}` : `פספוס מספר ${st.misses}`}</div>
          ${ladder("punish", st.misses, st.total, true)}
          ${u ? `
          <div class="coupon">
            <div class="coupon-k">😈 עונש מתוק</div>
            <div class="roulette" id="m-roulette">
              ${[0, 1].map((p) => `<span class="rname" data-p="${p}">${esc(NAMES[p])}</span>`).join("")}
            </div>
            <div class="coupon-who" id="m-who">המשימה של <b>${esc(NAMES[u.who])}</b>:</div>
            <div class="coupon-text" id="m-task">${esc(u.text)}</div>
            ${timerHtml(u.text)}
          </div>` : hint("punish")}
          ${next}
        </div>`;
    };

    function tier() {
      const pct = st.total ? Math.floor((st.score / st.total) * 100) : 0;
      const tiers = (Array.isArray(window.FINAL_TIERS) ? window.FINAL_TIERS : []).slice().sort((a, b) => b.min - a.min);
      const t = tiers.find((x) => pct >= x.min) || tiers[tiers.length - 1] || { emoji: "💞", title: "סיימתם!", text: "" };
      return { pct, t };
    }

    T.final = () => {
      const { t } = tier();
      const vars = { score: st.score, total: st.total, misses: st.misses };
      const rewards = st.rewards.map((r) => (r.kind === "prize"
        ? `<li class="rw prize"><span class="rw-k">🎁 ב־${pointsText(r.at)}</span><span class="rw-t">${esc(r.text)}</span></li>`
        : `<li class="rw punish"><span class="rw-k">😈 ב־${missesText(r.at)} · המשימה של ${esc(NAMES[r.who])}</span><span class="rw-t">${esc(r.text)}</span></li>`)).join("");
      const recap = st.log.map((r) => `
        <div class="recap-item ${r.match ? "ok" : "no"}">
          <div class="recap-q"><span aria-hidden="true">${r.match ? "💞" : "💔"}</span> ${esc(r.q)}</div>
          <div class="recap-ans">
            <span><b>${esc(NAMES[0])}:</b> ${esc(r.ans[0])}</span>
            <span><b>${esc(NAMES[1])}:</b> ${esc(r.ans[1])}</span>
          </div>
        </div>`).join("");
      return `
      <div class="panel final">
        <div class="kicker">✦ סוף המשחק ✦</div>
        <div class="meter-heart" id="m-meter">
          <svg viewBox="0 0 32 30" aria-hidden="true">
            <defs><linearGradient id="hm-grad" x1="0" y1="1" x2="0" y2="0">
              <stop id="hm-a" offset="0" stop-color="#ff4f83"/><stop id="hm-b" offset="0" stop-color="#ffffff" stop-opacity="0.1"/>
            </linearGradient></defs>
            <path d="${HEART_PATH}" fill="url(#hm-grad)" stroke="#ffc8d8" stroke-opacity="0.8" stroke-width="0.5"/>
          </svg>
          <div class="meter-num"><span><b id="hm-num">0</b>%</span></div>
        </div>
        <h2 class="final-title">${esc(t.emoji)} ${esc(t.title)}</h2>
        <div class="final-score">${pointsText(st.score)}</div>
        <p class="final-text">${esc(fill(t.text, vars))}</p>
        <div class="final-ladders">${ladder("prize", st.score, st.total)}${ladder("punish", st.misses, st.total)}</div>
        ${rewards
          ? `<h3 class="rw-title">הפרסים והעונשים שלכם</h3><ul class="rw-list">${rewards}</ul>`
          : `<p class="next-hint">הפעם בלי פרסים ובלי עונשים. סיבוב נוסף? 😉</p>`}
        <div class="final-actions">
          <button type="button" class="btn btn-primary" id="m-again">משחק חדש 🔄</button>
          <button type="button" class="btn btn-ghost" id="m-recap-btn" aria-expanded="false" aria-controls="m-recap">כל התשובות 📜</button>
        </div>
        <div class="recap" id="m-recap" hidden>${recap}</div>
      </div>`;
    };

    /* ---- behaviour ---- */
    function bindSetup() {
      const n = questions().length;
      $("#m-ladders").innerHTML = ladder("prize", 0, n) + ladder("punish", 0, n);
      $("#m-start").addEventListener("click", () => { start(); scrollTop(); });
    }

    function bindBar() {
      const b = $("#m-exit");
      if (!b) return;
      let armed = false;
      let timer = 0;
      b.addEventListener("click", () => {
        if (armed) { clearTimeout(timer); quit(); return; }
        armed = true;
        b.classList.add("armed");
        b.textContent = "לצאת? עוד לחיצה";
        timer = setTimeout(() => { armed = false; b.classList.remove("armed"); b.textContent = "יציאה ✕"; }, 3000);
      });
    }

    B.answer = () => {
      const ta = $("#m-ans");
      const btn = $("#m-submit");
      const answered = (v) => {
        const c = st.cur;
        c.ans[c.turn] = v;
        if (c.step === 1) { c.step = 2; c.turn = 1 - c.first; } // same screen, now it's the other one's turn
        else st.phase = "reveal";
        Sound.soft();
        render();
        scrollTop();
      };
      const opts = $$(".who-opt");
      if (opts.length) { // a "who" question: one tap on a name and the phone moves on
        let done = false;
        opts.forEach((o) => o.addEventListener("click", () => {
          if (done) return;
          done = true;
          o.classList.add("picked");
          setTimeout(() => answered(NAMES[Number(o.dataset.p)]), reduceMotion ? 0 : 220);
        }));
        return;
      }
      const submit = () => {
        const v = ta.value.trim();
        if (v) answered(v);
      };
      ta.addEventListener("input", () => { btn.disabled = !ta.value.trim(); });
      ta.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
      });
      btn.addEventListener("click", submit);
      ta.focus({ preventScroll: true });
    };

    B.reveal = () => {
      Sound.flip();
      const judge = (match) => {
        const c = st.cur;
        let unlock = null;
        c.match = match;
        st.used = st.used || [];
        const choose = (options) => { // avoid repeating an option while there are unused ones
          const fresh = options.filter((o) => !st.used.includes(o));
          const choice = pick(fresh.length ? fresh : options);
          st.used.push(choice);
          return choice;
        };
        if (match) {
          st.score++;
          const lv = levelsFor("prize", st.total).find((l) => l.at === st.score);
          if (lv) unlock = { kind: "prize", at: lv.at, text: choose(lv.options) };
        } else {
          st.misses++;
          const lv = levelsFor("punish", st.total).find((l) => l.at === st.misses);
          if (lv) {
            // whoever has had fewer punishments so far; a coin toss when tied
            const who = st.pc[0] === st.pc[1] ? (Math.random() < 0.5 ? 0 : 1) : (st.pc[0] < st.pc[1] ? 0 : 1);
            st.pc[who]++;
            unlock = { kind: "punish", at: lv.at, who, text: fill(choose(lv.options), { me: NAMES[who], other: NAMES[1 - who] }) };
          }
        }
        c.unlock = unlock;
        if (unlock) st.rewards.push(unlock);
        st.log.push({ q: st.qs[st.round], ans: c.ans.slice(), match });
        st.phase = "result";
        render();
        scrollTop();
      };
      const auto = $("#m-auto");
      if (auto) { auto.addEventListener("click", () => judge(st.cur.ans[0] === st.cur.ans[1])); return; }
      $("#m-yes").addEventListener("click", () => judge(true));
      $("#m-no").addEventListener("click", () => judge(false));
    };

    B.result = () => {
      const c = st.cur;
      const u = c.unlock;
      const btn = $("#m-next");
      btn.addEventListener("click", () => {
        if (st.round + 1 >= st.total) {
          st.phase = "final";
        } else {
          st.round++;
          st.cur = newRound(st.round);
          st.phase = "answer";
        }
        render();
        scrollTop();
      });

      bindTimer();
      const timer = $("#m-timer");
      const firstTime = !c.shown;
      c.shown = true;
      save();
      if (!firstTime) {
        if (u && u.kind === "punish") { $$(".rname").forEach((n) => n.classList.toggle("on", Number(n.dataset.p) === u.who)); $("#m-who").classList.add("show"); $("#m-task").classList.add("show"); if (timer) timer.classList.add("show"); }
        return;
      }

      if (c.match) {
        Sound.match();
        setTimeout(() => burstFrom($(".result-emoji"), u ? 46 : 16), 120);
        if (u) { setTimeout(() => Sound.win(), 260); Sound.buzz([30, 50, 30]); }
        return;
      }
      Sound.miss();
      if (!u) return;

      // a little roulette between the two names that slows down and lands on whoever does the punishment
      const names = $$(".rname");
      const who = $("#m-who");
      const task = $("#m-task");
      const land = () => {
        names.forEach((n) => n.classList.toggle("on", Number(n.dataset.p) === u.who));
        who.classList.add("show");
        task.classList.add("show");
        if (timer) timer.classList.add("show");
        btn.disabled = false;
        Sound.buzz(40);
      };
      if (reduceMotion) { land(); return; }
      btn.disabled = true;
      const s0 = Math.random() < 0.5 ? 0 : 1;
      let steps = 11;
      if ((s0 + steps - 1) % 2 !== u.who) steps++;
      let j = 0;
      let delay = 75;
      const step = () => {
        const idx = (s0 + j) % 2;
        names.forEach((n) => n.classList.toggle("on", Number(n.dataset.p) === idx));
        Sound.tick();
        j++;
        if (j < steps) { delay *= 1.17; setTimeout(step, delay); }
        else setTimeout(land, 260);
      };
      setTimeout(step, 600);
    };

    B.final = () => {
      const { pct } = tier();
      const a = $("#hm-a");
      const b = $("#hm-b");
      const num = $("#hm-num");
      const celebrate = !st.celebrated;
      st.celebrated = true;
      save();
      if (celebrate) Sound.win();

      const dur = reduceMotion || !celebrate ? 0 : 1500;
      const t0 = performance.now();
      const frame = (now) => {
        const k = dur ? Math.min(1, (now - t0) / dur) : 1;
        const v = pct * (1 - Math.pow(1 - k, 3));
        const off = (v / 100).toFixed(3);
        a.setAttribute("offset", off);
        b.setAttribute("offset", off);
        num.textContent = Math.round(v);
        if (k < 1) requestAnimationFrame(frame);
        else if (celebrate && pct >= 50) burstFrom($("#m-meter"), 40);
      };
      requestAnimationFrame(frame);

      $("#m-again").addEventListener("click", quit);
      $("#m-recap-btn").addEventListener("click", (e) => {
        const r = $("#m-recap");
        r.hidden = !r.hidden;
        e.currentTarget.setAttribute("aria-expanded", String(!r.hidden));
      });
    };

    function resumeView() {
      const done = st.phase === "final";
      return `
      <div class="panel resume">
        <div class="resume-emoji" aria-hidden="true">${done ? "🏁" : "💞"}</div>
        <h2 class="page-title sm">${done ? "המשחק האחרון הסתיים" : "יש משחק באמצע"}</h2>
        <p class="resume-info">${done ? pointsText(st.score) : `💞 ${pointsText(st.score)} · 💔 ${missesText(st.misses)}`}</p>
        <div class="resume-actions">
          <button type="button" class="btn btn-primary btn-lg" id="m-resume">${done ? "לתוצאות 🏆" : "להמשיך מאיפה שעצרנו ▶"}</button>
          <button type="button" class="btn btn-ghost" id="m-fresh">להתחיל משחק חדש 🔄</button>
        </div>
      </div>`;
    }

    function render() {
      const v = $("#match-view");
      if (st && askResume) {
        v.innerHTML = resumeView();
        $("#m-resume").addEventListener("click", () => { askResume = false; Sound.soft(); render(); scrollTop(); });
        $("#m-fresh").addEventListener("click", () => { askResume = false; quit(); });
        return;
      }
      if (!st) {
        v.innerHTML = setup();
        bindSetup();
        save();
        return;
      }
      v.innerHTML = (st.phase === "final" ? "" : bar()) + T[st.phase]();
      if (st.phase !== "final") bindBar();
      B[st.phase]();
      save();
    }

    function enter() {
      store.del("ann.match.v1"); // state from the first version of the game
      if (!st) {
        const saved = store.get(KEY, null);
        if (saved && saved.phase === "pass") saved.phase = "answer"; // the hand-over screen no longer exists
        st = saved && saved.cur && Array.isArray(saved.qs) && Array.isArray(saved.rewards) && T[saved.phase] ? saved : null;
      }
      askResume = !!st;
      render();
    }

    // for the game menu: a game in the middle, if there is one
    function summary() {
      const g = st || store.get(KEY, null);
      return g && g.phase && g.phase !== "final" && g.total ? "▶ יש משחק באמצע" : "";
    }

    return { enter, summary };
  })();

  /* =====================================================================
     סיבות לאהוב אותך: a jar of notes, one reason per tap
     ===================================================================== */
  const Reasons = (() => {
    const KEY = "ann.reasons.v1";
    let order = [];
    let pos = 0;
    let ready = false;
    const list = () => (Array.isArray(window.REASONS) ? window.REASONS : []).filter(Boolean);
    const save = () => store.set(KEY, { order, pos, n: list().length });

    function load() {
      const n = list().length;
      const saved = store.get(KEY, null);
      if (saved && Array.isArray(saved.order) && saved.n === n && saved.order.length === n) {
        order = saved.order;
        pos = Math.min(Math.max(0, Number(saved.pos) || 0), n);
      } else {
        order = shuffle(list().map((_, k) => k));
        pos = 0;
      }
      ready = true;
    }

    function fillJar() {
      const box = $("#jar-notes");
      if (box.childElementCount) return;
      const colors = ["#ffd1dc", "#ffe7b0", "#ffc2d4", "#fff3e8", "#f9b8c9", "#ffd9a8", "#ffe0ec"];
      for (let k = 0; k < 24; k++) {
        const n = document.createElement("i");
        n.style.cssText = `right:${(6 + Math.random() * 72).toFixed(1)}%;bottom:${(3 + Math.random() * 56).toFixed(1)}%;` +
          `transform:rotate(${(Math.random() * 90 - 45).toFixed(0)}deg);background:${colors[k % colors.length]}`;
        box.appendChild(n);
      }
    }

    function paint(animate) {
      const all = list();
      const done = pos >= all.length;
      $("#reasons-count").textContent = done ? `כל ${all.length} הסיבות נפתחו 💕` : `נפתחו ${pos} מתוך ${all.length}`;
      $("#reasons-more").textContent = pos === 0 ? "לשלוף סיבה 💌" : done ? "לערבב ולהתחיל מחדש 🔀" : "עוד סיבה 💌";
      const note = $("#reason-note");
      note.hidden = !pos;
      if (pos) {
        $("#reason-num").textContent = `סיבה מספר ${pos}`;
        $("#reason-text").textContent = all[order[pos - 1]];
        if (animate && !reduceMotion) { note.classList.remove("pop"); void note.offsetWidth; note.classList.add("pop"); }
      }
      $("#reasons-all").hidden = pos < 2;
      $("#reasons-all-sum").textContent = `כל הסיבות שנפתחו (${pos})`;
      $("#reasons-list").innerHTML = order.slice(0, pos).map((k) => `<li>${esc(all[k])}</li>`).join("");
    }

    function draw() {
      const all = list();
      if (!all.length) return;
      if (pos >= all.length) { order = shuffle(all.map((_, k) => k)); pos = 0; save(); paint(false); Sound.soft(); return; }
      pos++;
      save();
      const jar = $("#jar");
      jar.classList.remove("shake");
      void jar.offsetWidth;
      jar.classList.add("shake");
      Sound.flip();
      setTimeout(() => { paint(true); Sound.soft(); burstFrom($("#reason-note"), 12); }, reduceMotion ? 0 : 280);
    }

    function init() {
      $("#jar").addEventListener("click", draw);
      $("#reasons-more").addEventListener("click", draw);
    }
    function enter() { if (!ready) load(); fillJar(); paint(false); }
    return { init, enter, has: () => list().length > 0 };
  })();

  /* =====================================================================
     השנה שלנו: the year as a story, one moment per screen
     (tap or swipe to move on; tap a photo to see it whole)
     ===================================================================== */
  const Year = (() => {
    const list = () => (Array.isArray(window.TIMELINE) ? window.TIMELINE : [])
      .filter((x) => x && (x.title || x.text || x.photo || (Array.isArray(x.photos) && x.photos.length)));
    const photosOf = (it) => (Array.isArray(it.photos) ? it.photos : it.photo ? [it.photo] : []).filter(Boolean);
    // the cover: YEAR_COVER in data.js, or else the first photos of the year
    const coverPhotos = () => {
      const chosen = (Array.isArray(window.YEAR_COVER) ? window.YEAR_COVER : []).filter(Boolean);
      return (chosen.length ? chosen : items.flatMap(photosOf)).slice(0, 3);
    };
    // text: a string (each new line starts a paragraph) or a list of paragraphs; *words* are bold
    const paras = (t) => (Array.isArray(t) ? t : String(t || "").split(/\n+/)).map((p) => String(p).trim()).filter(Boolean)
      .map((p, i) => `<p style="--pi:${i}">${esc(p).replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>")}</p>`).join("");
    // where each photo sits (x, y, rotation); the first one is on top
    const PILE = [[0, 0, -2], [-16, 8, 5], [14, 14, -6], [-8, 20, 8]];
    const ratio = {}; // photo → width / height, known once it has loaded
    let items = [];
    let cur = -1; // -1 is the cover
    let built = false;
    let lockUntil = 0;
    let pileTimer = 0;

    const place = (el, i, table) => {
      const [x, y, r] = table[Math.min(i, table.length - 1)];
      el.style.setProperty("--tx", `${x}px`);
      el.style.setProperty("--ty", `${y}px`);
      el.style.setProperty("--rot", `${r}deg`);
      el.style.zIndex = String(20 - i);
    };

    // every photo is framed at its own shape and never cropped (--ar = width / height)
    // a photo's real address: opened (decrypted) from the vault, or the plain path without one
    const vault = () => (window.Vault && window.Vault.present ? window.Vault : null);
    const real = (src) => (vault() ? vault().url(src) : src);
    const ar = (src) => ratio[src] || (vault() ? vault().ratio(src) : 0) || 0.75;
    const photo = (src, cap, i, deco) => {
      const style = `--ar:${ar(src).toFixed(4)};--pi:${i}`;
      const url = esc(real(src));
      return deco
        ? `<span class="st-photo deco" data-path="${esc(src)}" style="${style}" aria-hidden="true"><img src="${url}" alt=""></span>`
        : `<button type="button" class="st-photo" data-path="${esc(src)}" data-src="${url}" data-cap="${esc(cap)}" style="${style}" aria-label="הגדלת התמונה"><img src="${url}" alt="${esc(cap)}"></button>`;
    };

    function preload() {
      items.flatMap(photosOf).concat(coverPhotos()).forEach((src) => {
        if (ratio[src]) return;
        const known = vault() ? vault().ratio(src) : 0; // the vault knows every photo's size
        if (known) { ratio[src] = known; return; }
        const im = new Image();
        im.onload = () => {
          ratio[src] = im.naturalWidth / im.naturalHeight;
          $$(".st-photo, .hp").forEach((el) => { if (el.dataset.path === src) el.style.setProperty("--ar", ratio[src].toFixed(4)); });
        };
        im.src = real(src);
      });
    }

    // the last moment, when it has no photo of its own: the year's photos gather into a heart around it
    const isFinale = (k) => k >= 0 && k === items.length - 1 && !photosOf(items[k]).length && items.some((x) => photosOf(x).length);
    function finaleHtml(it) {
      // enough small photos around the curve for the heart to read as a heart (they repeat when the year has fewer)
      const uniq = [...new Set(items.flatMap(photosOf))];
      const all = Array.from({ length: Math.max(24, Math.min(uniq.length, 30)) }, (_, i) => uniq[i % uniq.length]);
      return `
          <div class="st-heart"><div class="st-heart-box">
            ${all.map((src, i) => `<span class="hp" data-path="${esc(src)}" style="--i:${i};--ar:${ar(src).toFixed(4)}" aria-hidden="true"><img src="${esc(real(src))}" alt=""></span>`).join("")}
            <div class="st-heart-title">
              ${it.date ? `<div class="st-date">${esc(it.date)}</div>` : ""}
              ${it.title ? `<h3 class="st-title">${esc(it.title)}</h3>` : ""}
            </div>
          </div></div>
          ${it.text ? `<div class="st-text">${paras(it.text)}</div>` : ""}
          <div class="st-end"><button type="button" class="btn btn-primary" data-st="again">לצפות שוב ↺</button><a class="btn btn-ghost" href="#/">לעמוד הראשי</a></div>`;
    }

    function slideHtml(k) {
      if (k < 0) {
        const cover = coverPhotos();
        return `
          <div class="st-head">
            <div class="kicker">${esc($("#hero-kicker").textContent)}</div>
            <h2 class="page-title">השנה שלנו</h2>
            <p class="st-sub">הרגעים שעשו לנו את השנה</p>
          </div>
          ${cover.length ? `<div class="st-photos st-fan">${cover.map((src, i) => photo(src, "", i, true)).join("")}</div>` : ""}
          <button type="button" class="btn btn-primary btn-lg st-start" data-st="next">להתחיל ♥</button>`;
      }
      const it = items[k];
      const ps = photosOf(it);
      const cap = it.title || it.date || "";
      if (isFinale(k)) return finaleHtml(it);
      return `
          <div class="st-head">
            ${it.date ? `<div class="st-date">${esc(it.date)}</div>` : ""}
            ${it.title ? `<h3 class="st-title">${esc(it.title)}</h3>` : ""}
          </div>
          ${ps.length ? `<div class="st-photos${ps.length > 1 ? " st-pile" : ""}">${ps.map((src, i) => photo(src, cap, i)).join("")}</div>` : ""}
          ${it.text ? `<div class="st-text">${paras(it.text)}</div>` : ""}
          ${k === items.length - 1 ? `<div class="st-end"><button type="button" class="btn btn-primary" data-st="again">לצפות שוב ↺</button><a class="btn btn-ghost" href="#/">לעמוד הראשי</a></div>` : ""}`;
    }

    // the background is the moment's own photo, blurred; two layers crossfade
    function setBg(k) {
      const src = k < 0 ? coverPhotos()[0] : photosOf(items[k])[0];
      const layers = $$(".st-bg-layer");
      const on = layers.find((l) => l.classList.contains("on"));
      const next = layers.find((l) => l !== on) || layers[0];
      next.style.backgroundImage = src ? `url("${encodeURI(real(src))}")` : "";
      next.classList.toggle("plain", !src);
      next.classList.add("on");
      if (on && on !== next) on.classList.remove("on");
    }

    function show(k) {
      const stage = $("#st-stage");
      $$(".st-slide", stage).forEach((old) => {
        if (old.classList.contains("out")) return;
        old.classList.add("out");
        setTimeout(() => old.remove(), reduceMotion ? 0 : 500);
      });
      const it = items[k];
      const el = document.createElement("article");
      el.className = `st-slide in${k < 0 ? " st-cover" : ""}${isFinale(k) ? " finale" : k >= 0 && !photosOf(it).length ? " nophoto" : ""}`;
      el.innerHTML = slideHtml(k);
      stage.appendChild(el);
      // the heart: the photos sit at equal steps along the curve x = 16 sin³t, y = 13 cos t - 5 cos 2t - 2 cos 3t - cos 4t
      // (equal steps of length, not of t, or they bunch up at the dip and the tip and leave gaps on the sides)
      const hps = $$(".hp", el);
      const curve = [];
      for (let j = 0; j <= 720; j++) {
        const t = (j / 720) * Math.PI * 2;
        const pt = [16 * Math.pow(Math.sin(t), 3), 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
        pt.push(j ? curve[j - 1][2] + Math.hypot(pt[0] - curve[j - 1][0], pt[1] - curve[j - 1][1]) : 0);
        curve.push(pt);
      }
      let at = 0;
      hps.forEach((h, i) => {
        const want = (i / hps.length) * curve[720][2];
        while (at < 720 && curve[at][2] < want) at++;
        const [x, y] = curve[at];
        h.style.setProperty("--x", `${(((x + 16) / 32) * 100).toFixed(2)}%`);
        h.style.setProperty("--y", `${(((12 - y) / 29) * 100).toFixed(2)}%`);
        h.style.setProperty("--rot", `${((i * 37) % 17) - 8}deg`);
      });
      if (hps.length) setTimeout(() => { const box = $(".st-heart-box", el); if (box && box.isConnected) box.classList.add("beat"); }, reduceMotion ? 0 : 2300);
      const fan = $(".st-fan", el); // the cover: one photo in front, one to each side
      const s = fan ? Math.round(Math.min(140, fan.clientWidth * 0.28)) : 0;
      const table = fan ? [[0, -6, 1], [-s, 20, -11], [s, 26, 10]] : PILE;
      $$(".st-photo", el).forEach((p, i) => place(p, i, table));
      cur = k;
      $$(".st-bar").forEach((b, i) => { b.classList.toggle("done", i < k); b.classList.toggle("cur", i === k); });
      $("#st-bars").classList.toggle("off", k < 0);
      $("#st-prev").disabled = k < 0;
      $("#st-next").disabled = k >= items.length - 1;
      const hint = $("#st-hint");
      if (k === 0) hint.textContent = "נגיעה במסך ממשיכה לרגע הבא"; // only on the first moment; the cover has its button
      hint.classList.toggle("gone", k !== 0);
      setBg(k);
      pile(el);
      if (k >= 0 && k === items.length - 1) setTimeout(() => burstFrom($(".st-title", el) || el, 34), reduceMotion ? 0 : 650);
    }

    // several photos make a pile: every few seconds the top one slides out and goes to the back
    function pile(el) {
      clearInterval(pileTimer);
      const box = $(".st-pile", el);
      if (!box) return;
      pileTimer = setInterval(() => {
        if (document.body.dataset.screen !== "year" || !box.isConnected) { clearInterval(pileTimer); return; }
        if (!$("#lightbox").hidden || document.hidden) return;
        const ps = $$(".st-photo", box).sort((a, b) => Number(b.style.zIndex) - Number(a.style.zIndex));
        const top = ps[0];
        ["--tx", "--ty", "--rot"].forEach((v) => top.style.setProperty(`${v}0`, top.style.getPropertyValue(v)));
        ps.slice(1).forEach((p, i) => place(p, i, PILE));
        place(top, ps.length - 1, PILE);
        if (reduceMotion) return;
        top.classList.remove("to-back");
        void top.offsetWidth; // restart the animation
        top.classList.add("to-back");
      }, 4200);
    }

    function go(d) {
      const k = cur + d;
      if (k < -1 || k > items.length - 1) return;
      const now = Date.now();
      if (now < lockUntil) return; // let the last change land first
      lockUntil = now + (reduceMotion ? 0 : 300);
      show(k);
      Sound.flip();
    }

    let origin = null; // the small photo the big one opened from
    async function openPhoto(ph) {
      const lb = $("#lightbox");
      const img = $("#lb-img");
      const thumb = $("img", ph);
      const tall = !!(thumb && thumb.naturalWidth && thumb.naturalHeight / thumb.naturalWidth > 2);
      const zoom = !reduceMotion && !tall && !!thumb;
      lb.classList.remove("zooming", "show");
      lb.classList.toggle("tall", tall);
      lb.style.removeProperty("--bg");
      img.style.transition = "none";
      img.style.transform = "";
      img.src = ph.dataset.src;
      img.alt = ph.dataset.cap || "";
      $("#lb-cap").textContent = ph.dataset.cap || "";
      origin = thumb;
      document.body.classList.add("no-scroll");
      if (!zoom) {
        lb.scrollTop = 0;
        lb.hidden = false;
        requestAnimationFrame(() => requestAnimationFrame(() => lb.classList.add("show")));
        return;
      }
      try { await img.decode(); } catch (e) { /* draw it anyway */ }
      lb.classList.add("zooming");
      lb.hidden = false;
      const a = thumb.getBoundingClientRect();
      const b = img.getBoundingClientRect();
      if (b.width && b.height) {
        img.style.transformOrigin = "0 0";
        img.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`;
      }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        lb.classList.add("show");
        img.style.transition = "transform .5s cubic-bezier(.2, .8, .2, 1)";
        img.style.transform = "none";
      }));
    }

    function init() {
      const lb = $("#lightbox");
      const img = $("#lb-img");
      const finish = () => {
        lb.hidden = true;
        lb.classList.remove("tall", "zooming", "show");
        lb.style.removeProperty("--bg");
        img.style.transition = "";
        img.style.transform = "";
        img.removeAttribute("src");
      };
      const close = () => {
        document.body.classList.remove("no-scroll");
        if (lb.classList.contains("zooming") && origin && origin.isConnected && !reduceMotion) {
          // from wherever the photo is now (it may have been dragged) back onto the small one
          const now = getComputedStyle(img).transform;
          img.style.transition = "none";
          img.style.transform = "none";
          const base = img.getBoundingClientRect();
          const to = origin.getBoundingClientRect();
          img.style.transform = now === "none" ? "" : now;
          void img.offsetWidth;
          img.style.transition = "transform .42s cubic-bezier(.4, 0, .2, 1)";
          if (base.width && base.height) img.style.transform = `translate(${to.left - base.left}px, ${to.top - base.top}px) scale(${to.width / base.width}, ${to.height / base.height})`;
          lb.classList.remove("show");
          setTimeout(finish, 430);
        } else {
          lb.classList.remove("show");
          setTimeout(finish, 260);
        }
      };
      // drag the big photo down to put it back
      let drag = null;
      let dragged = false;
      lb.addEventListener("pointerdown", (e) => {
        if (!lb.classList.contains("zooming") || !lb.classList.contains("show")) return;
        drag = { y: e.clientY, dy: 0 };
        dragged = false;
        img.style.transition = "none";
      });
      lb.addEventListener("pointermove", (e) => {
        if (!drag) return;
        drag.dy = Math.max(0, e.clientY - drag.y);
        if (drag.dy > 6) dragged = true;
        img.style.transform = `translate(0px, ${drag.dy}px)`;
        lb.style.setProperty("--bg", String(Math.max(0.15, 1 - drag.dy / 420)));
      });
      const endDrag = () => {
        if (!drag) return;
        const dy = drag.dy;
        drag = null;
        if (dy > 110) { close(); return; }
        img.style.transition = "transform .3s ease";
        img.style.transform = "none";
        lb.style.removeProperty("--bg");
      };
      lb.addEventListener("pointerup", endDrag);
      lb.addEventListener("pointercancel", endDrag);
      lb.addEventListener("click", (e) => {
        if (dragged) { dragged = false; return; }
        if (lb.classList.contains("zooming") || e.target !== img) close();
      });

      const story = $("#story");
      let sx = 0;
      let sy = 0;
      let pid = null;
      let swiped = false;
      story.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        pid = e.pointerId;
        sx = e.clientX;
        sy = e.clientY;
      });
      story.addEventListener("pointerup", (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
        swiped = true;
        setTimeout(() => { swiped = false; }, 80);
        go(dx > 0 ? 1 : -1); // RTL: a swipe to the right moves forward, like turning a page in a Hebrew book
      });
      story.addEventListener("pointercancel", () => { pid = null; });
      story.addEventListener("click", (e) => {
        if (swiped) return;
        const t = e.target;
        const ph = t.closest(".st-photo:not(.deco)");
        if (ph) { openPhoto(ph); return; }
        const act = t.closest("[data-st]");
        if (act) {
          if (act.dataset.st === "again") { show(-1); Sound.soft(); } else go(act.dataset.st === "prev" ? -1 : 1);
          return;
        }
        if (t.closest("a, button")) return;
        go(e.clientX > window.innerWidth * 0.72 ? -1 : 1); // RTL: the right edge goes back, anywhere else forward
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !lb.hidden) { close(); return; }
        if (document.body.dataset.screen !== "year" || !lb.hidden) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); go(1); } // RTL: left is forward
        else if (e.key === "ArrowRight") { e.preventDefault(); go(-1); }
      });
    }

    function enter() {
      const begin = () => {
        const w = $("#st-stage .st-wait");
        if (w) w.remove();
        if (!built) {
          items = list();
          $("#st-bars").innerHTML = items.map(() => '<span class="st-bar"><i></i></span>').join("");
          preload();
          built = true;
        }
        lockUntil = 0;
        show(-1);
      };
      // the photos open (decrypt) in the background after the lock; on a slow phone the story waits for them
      if (vault() && vault().content && !vault().photosReady) {
        $$("#st-stage .st-slide").forEach((n) => n.remove());
        if (!$("#st-stage .st-wait")) $("#st-stage").insertAdjacentHTML("beforeend", '<div class="st-wait" role="status" aria-label="רגע…">❤</div>');
        vault().photos().then(() => { if (document.body.dataset.screen === "year") begin(); });
        return;
      }
      begin();
    }

    return { init, enter, has: () => list().length > 0 };
  })();

  /* ---------- router (hash based, so it works on any static host) ---------- */
  const screens = {
    home: $("#screen-home"),
    game: $("#screen-game"),
    cards: $("#screen-cards"),
    match: $("#screen-match"),
    reasons: $("#screen-reasons"),
    year: $("#screen-year"),
  };
  function route() {
    const name = (location.hash.replace(/^#\/?/, "") || "home").split(/[/?]/)[0];
    const key = screens[name] ? name : "home";
    Object.keys(screens).forEach((k) => { screens[k].hidden = k !== key; });
    document.body.dataset.screen = key;
    scrollTop();
    if (key === "cards") Cards.enter();
    if (key === "match") Match.enter();
    if (key === "reasons") Reasons.enter();
    if (key === "year") Year.enter();
    if (key === "game") {
      [["#cards-resume-badge", Cards.summary()], ["#match-resume-badge", Match.summary()]].forEach(([sel, text]) => {
        const el = $(sel);
        el.textContent = text;
        el.hidden = !text;
      });
    }
  }

  // "add to home screen" as an app; only over http(s), browsers can't read a manifest from file://
  if (/^https?:$/.test(location.protocol)) {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "manifest.webmanifest";
    document.head.appendChild(link);
  }

  /* =====================================================================
     The lock. Riddles, in a random order; every right answer opens a piece of the code.
     When all are open, the pieces line up into... Shachar's phone number (an inside joke:
     she never remembers it). She calls it, and to get in she has to say who is calling.
     The private content opens only with that number (js/vault.js).
     ===================================================================== */
  const Lock = (() => {
    const SAVE = "ann.lock.solved"; // riddles already solved on this device, so a reload doesn't start over
    const STRANGER = ["המממ… לא מכיר אחת כזאת 🤨", "את בטוחה? נשמע לי חשוד 🧐", "רק אחת מורשית להיכנס לפה 😏"];
    let riddles = [];
    let order = [];
    let cur = -1;
    let solved = {};
    let solvedOrder = [];
    let typed = "";
    let misses = 0;
    let strangers = 0;
    let busy = false;
    let done = null;
    let content = null;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const wakeAudio = () => { try { if (window.AnnAudio) window.AnnAudio.ctx(); } catch (e) { /* no audio */ } };
    const msg = (t, kind) => { const el = $("#lock-msg"); el.textContent = t || ""; el.className = `lock-msg${kind ? ` ${kind}` : ""}`; };
    const code = () => riddles.map((_, i) => solved[i] || "").join("");
    const left = () => riddles.map((_, i) => i).filter((i) => solved[i] == null);
    const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ solved, order: solvedOrder })); } catch (e) { /* storage unavailable */ } };
    const fmtNum = (c) => (/^0\d{9}$/.test(c) ? `${c.slice(0, 3)}-${c.slice(3)}` : c);

    /* ---- a voice on the line: Shachar's own recording (encrypted in the vault), heard through a phone line ---- */
    async function voice(name) {
      try {
        if (!Sound.on || !window.AnnAudio) return;
        const bytes = await window.Vault.voice(name);
        const c = window.AnnAudio.ctx();
        if (!bytes || !c) return;
        const buf = await new Promise((res, rej) => c.decodeAudioData(bytes.slice(0), res, rej));
        const src = c.createBufferSource();
        src.buffer = buf;
        // a telephone band (about 300-3400 Hz) with a little presence, so it sounds like the call it is
        const hp = c.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 300;
        const lp = c.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3400;
        const presence = c.createBiquadFilter();
        presence.type = "peaking";
        presence.frequency.value = 1800;
        presence.Q.value = 0.9;
        presence.gain.value = 4;
        const g = c.createGain();
        g.gain.value = 1.3;
        src.connect(hp);
        hp.connect(lp);
        lp.connect(presence);
        presence.connect(g);
        g.connect(c.destination);
        src.start();
      } catch (e) { /* no voice: the bubble says it */ }
    }

    /* ---- the riddles ---- */
    function tray() {
      const chips = solvedOrder.map((i) => `<span class="chip done" data-i="${i}">${esc(solved[i])}</span>`);
      const empty = left().map(() => '<span class="chip empty" aria-hidden="true"></span>');
      $("#lock-tray").innerHTML = chips.concat(empty).join("");
    }
    function slots(state) {
      const n = riddles[cur].n;
      let html = "";
      for (let j = 0; j < n; j++) html += `<i class="${j === typed.length && !state ? "on" : ""}">${esc(typed[j] || "")}</i>`;
      const el = $("#riddle-ans");
      el.innerHTML = html;
      el.className = `riddle-ans${state ? ` ${state}` : ""}`;
      $("#riddle-check").disabled = typed.length !== n;
    }
    function show(i) {
      cur = i;
      typed = "";
      misses = 0;
      const q = $("#riddle-q");
      q.textContent = riddles[i].q;
      q.classList.remove("in");
      void q.offsetWidth; // restart the animation
      q.classList.add("in");
      $("#riddle-hint").hidden = true;
      $("#riddle-skip").hidden = left().length < 2;
      msg("");
      slots();
    }
    function nextRiddle() {
      const l = left();
      if (!l.length) { final(); return; }
      const at = order.indexOf(cur);
      const next = order.slice(at + 1).concat(order.slice(0, at + 1)).find((i) => solved[i] == null && i !== cur);
      show(next != null ? next : l[0]);
    }
    function press(d) {
      if (busy || cur < 0 || typed.length >= riddles[cur].n) return;
      typed += d;
      Sound.tick();
      slots();
    }
    function back() {
      if (busy || !typed) return;
      typed = typed.slice(0, -1);
      Sound.tick();
      slots();
    }
    async function check() {
      if (busy || cur < 0 || typed.length !== riddles[cur].n) return;
      busy = true;
      const r = riddles[cur];
      const ok = r.h ? await Vault.check(cur, typed) : true; // without riddles, the call itself checks the code
      if (ok) {
        solved[cur] = typed;
        solvedOrder.push(cur);
        if (r.h) save();
        slots("ok");
        msg(r.right, "right");
        Sound.match();
        tray();
        await wait(r.h ? 1800 : 300);
        busy = false;
        nextRiddle();
        return;
      }
      misses++;
      msg(r.wrong || "לא… נסי שוב 🙃", "wrong");
      Sound.miss();
      Sound.buzz([40, 60, 40]);
      typed = "";
      slots("shake");
      if (misses >= 2 && r.hint) $("#riddle-hint").hidden = false;
      busy = false;
    }

    /* ---- all open: the pieces line up, and look familiar ---- */
    async function final() {
      busy = true;
      $("#riddle").hidden = true;
      msg("");
      $("#lock-sub").textContent = "כל הספרות אצלך. עכשיו נסדר אותן…";
      $("#lock-final").hidden = false;
      const num = $("#final-number");
      let count = 0;
      const parts = [];
      riddles.forEach((_, i) => {
        parts.push(`<span class="fd" data-i="${i}">${esc(solved[i])}</span>`);
        count += String(solved[i]).length;
        if (count === 3 && /^0\d{9}$/.test(code())) parts.push('<span class="fd dash">-</span>');
      });
      num.innerHTML = parts.join("");
      // each piece flies from where it waited in the tray to its place in the code
      $$(".fd[data-i]", num).forEach((el, k) => {
        const from = $(`#lock-tray .chip[data-i="${el.dataset.i}"]`);
        if (!from || reduceMotion) return;
        const a = from.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        el.style.transition = "none";
        el.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
        void el.offsetWidth;
        el.style.transition = "";
        setTimeout(() => { el.style.transform = ""; }, 80 + k * 90);
      });
      $("#lock-tray").classList.add("gone");
      await wait(reduceMotion ? 200 : 1700);
      $$(".fd.dash", num).forEach((d) => d.classList.add("on"));
      $("#final-line").textContent = "רגע… המספר הזה נראה לך מוכר? 🤔";
      await wait(1400);
      for (const el of $$(".fd[data-i]", num)) {
        for (const d of el.textContent) { Sound.dtmf(d); el.classList.add("lit"); await wait(150); }
      }
      await wait(450);
      $("#final-line").textContent = "זה המספר שלי! 😂 עכשיו כבר לא תשכחי אותו";
      $("#lock-call-btn").hidden = false;
      busy = false;
    }

    /* ---- the call ---- */
    async function call() {
      if (busy) return;
      busy = true;
      if (window.AnnMusic && window.AnnMusic.prime) window.AnnMusic.prime(); // iPhone: sound even on silent, while the tap still counts
      const scr = $("#lock-call");
      scr.classList.remove("fail", "ok", "asking");
      $("#call-name").textContent = fmtNum(code());
      $("#call-state").textContent = "מחייג…";
      $("#lock-dial").hidden = true;
      scr.hidden = false;
      Sound.ring(2);
      const t0 = Date.now();
      try { content = await Vault.unlock(code()); } catch (e) { content = null; }
      await wait(Math.max(0, 2700 - (Date.now() - t0))); // let it ring a little
      if (!content) {
        scr.classList.add("fail");
        $("#call-state").textContent = "המספר שחייגת אינו מחובר";
        Sound.sit();
        await wait(2000);
        solved = {};
        solvedOrder = [];
        save();
        scr.hidden = true;
        $("#lock-dial").hidden = false;
        $("#lock-final").hidden = true;
        $("#lock-call-btn").hidden = true;
        $("#riddle").hidden = false;
        $("#lock-tray").classList.remove("gone");
        tray();
        busy = false;
        nextRiddle();
        return;
      }
      scr.classList.add("ok");
      $("#call-name").textContent = `${NAMES[1]} ❤️`;
      $("#call-state").textContent = "השיחה התקבלה";
      Sound.answer();
      await wait(1200);
      scr.classList.add("asking");
      $("#call-state").textContent = "";
      $("#call-who").hidden = false;
      whoPaint();
      voice("who");
      busy = false;
    }

    /* ---- who is calling? typed like on the old phones: press a digit again and again for its letters ---- */
    const T9 = { 1: ".,!?", 2: "אבג", 3: "דהו", 4: "זחט", 5: "יכלך", 6: "מנסםן", 7: "עפצףץ", 8: "קרש", 9: "ת", 0: " " };
    let whoText = "";
    let pendKey = null;
    let pendIdx = 0;
    let pendTimer = 0;
    function whoPaint() {
      const pend = pendKey != null ? T9[pendKey][pendIdx] : "";
      $("#who-screen").innerHTML = `${esc(whoText)}${pend ? `<u>${pend === " " ? "&nbsp;" : esc(pend)}</u>` : ""}<span class="caret"></span>`;
    }
    function commit() {
      clearTimeout(pendTimer);
      if (pendKey != null) { whoText += T9[pendKey][pendIdx]; pendKey = null; }
      whoPaint();
    }
    function t9(k) {
      if (busy) return;
      if (k === "del") {
        clearTimeout(pendTimer);
        if (pendKey != null) pendKey = null;
        else whoText = whoText.slice(0, -1);
        Sound.tick();
        whoPaint();
        return;
      }
      Sound.dtmf(k);
      if (pendKey === k && T9[k].length > 1) pendIdx = (pendIdx + 1) % T9[k].length;
      else { commit(); pendKey = k; pendIdx = 0; }
      clearTimeout(pendTimer);
      pendTimer = setTimeout(commit, 1100); // a pause settles the letter, like on the old phones
      whoPaint();
    }

    // only one answer gets in
    async function who() {
      if (busy) return;
      commit();
      const v = whoText.replace(/[\u0591-\u05C7"'׳״\s.,!?]/g, "");
      if (!v) return;
      if (v === "ליאור") {
        busy = true;
        $("#who-reply").textContent = "אה, את! 😍 היכנסי, אהובה שלי";
        voice("welcome");
        Sound.win();
        await wait(1800);
        open(content, true);
        return;
      }
      $("#who-reply").textContent = STRANGER[Math.min(strangers, STRANGER.length - 1)];
      strangers++;
      Sound.miss();
      whoText = "";
      whoPaint();
      const box = $("#who-screen");
      box.classList.remove("shake");
      void box.offsetWidth;
      box.classList.add("shake");
    }

    function open(c, fresh) {
      const lock = $("#lock");
      document.body.classList.remove("locked");
      if (done) done(c, fresh);
      if (lock.hidden) return;
      lock.classList.add("open");
      setTimeout(() => { lock.hidden = true; }, reduceMotion ? 0 : 1000);
    }

    function build() {
      riddles = window.Vault.riddles.length ? window.Vault.riddles : [{ q: "מה הקוד?", n: 10, h: "" }];
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { saved = null; }
      if (saved && saved.solved && Array.isArray(saved.order)) {
        solved = saved.solved;
        solvedOrder = saved.order.filter((i) => solved[i] != null && riddles[i]);
      }
      order = shuffle(riddles.map((_, i) => i));
      const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];
      $("#keypad").innerHTML = keys.map((k) => {
        if (!k) return '<span class="key-gap"></span>';
        if (k === "del") return '<button type="button" class="key fn" data-k="del" aria-label="מחיקה">⌫</button>';
        return `<button type="button" class="key" data-k="${k}"><b>${k}</b></button>`;
      }).join("");
      $("#keypad").addEventListener("click", (e) => {
        const b = e.target.closest(".key");
        if (!b) return;
        wakeAudio(); // browsers let sound start only from a tap
        if (b.dataset.k === "del") back();
        else press(b.dataset.k);
      });
      $("#riddle-check").addEventListener("click", () => { wakeAudio(); check(); });
      $("#riddle-skip").addEventListener("click", () => { if (!busy) { Sound.flip(); nextRiddle(); } });
      $("#riddle-hint").addEventListener("click", () => { if (riddles[cur]) { msg(riddles[cur].hint, "hint"); Sound.soft(); } });
      $("#lock-call-btn").addEventListener("click", () => { wakeAudio(); call(); });
      const LETTERS = { 1: ".,?", 2: "אבג", 3: "דהו", 4: "זחט", 5: "יכל", 6: "מנס", 7: "עפצ", 8: "קרש", 9: "ת", 0: "רווח" };
      $("#who-keys").innerHTML = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k) => {
        if (!k) return '<span class="key-gap"></span>';
        if (k === "del") return '<button type="button" class="key fn" data-k="del" aria-label="מחיקה">⌫</button>';
        return `<button type="button" class="key" data-k="${k}"><b>${k}</b><small>${LETTERS[k]}</small></button>`;
      }).join("");
      $("#who-keys").addEventListener("click", (e) => { const b = e.target.closest(".key"); if (b) { wakeAudio(); t9(b.dataset.k); } });
      $("#who-send").addEventListener("click", () => { wakeAudio(); who(); });
      document.addEventListener("keydown", (e) => {
        if ($("#lock").hidden || busy) return;
        if (!$("#call-who").hidden) { // on a computer, a real keyboard can type the name too
          if (/^[\u05D0-\u05EA ]$/.test(e.key)) { commit(); whoText += e.key; whoPaint(); }
          else if (/^[0-9]$/.test(e.key)) t9(e.key);
          else if (e.key === "Backspace") t9("del");
          else if (e.key === "Enter") who();
          return;
        }
        if (!$("#riddle").hidden) {
          if (/^[0-9]$/.test(e.key)) { wakeAudio(); press(e.key); }
          else if (e.key === "Backspace") back();
          else if (e.key === "Enter") { wakeAudio(); check(); }
        } else if (e.key === "Enter" && !$("#lock-call-btn").hidden) { wakeAudio(); call(); }
      });
      tray();
      if (!left().length) { $("#riddle").hidden = true; final(); return; }
      show(order.find((i) => solved[i] == null));
    }

    async function start(onOpen) {
      done = onOpen;
      document.body.classList.add("locked");
      if (/[?&]lock\b/.test(location.search)) { // ?lock shows the riddles again on this device
        window.Vault.forget();
        try { localStorage.removeItem(SAVE); } catch (e) { /* ignore */ }
      }
      const again = await window.Vault.resume(); // opened before on this device
      if (again) { open(again, false); return; }
      build();
      $("#lock").hidden = false;
    }

    return { start };
  })();

  /* ---------- the first look after the lock opens: the home page arrives in a sequence ---------- */
  function intro() {
    if (window.AnnMusic && window.AnnMusic.wanted && !window.AnnMusic.playing) window.AnnMusic.start();
    if (reduceMotion || document.body.dataset.screen !== "home") return;
    document.body.classList.add("intro");
    setTimeout(() => burstFrom($("#big-heart"), 30), 1350);
    setTimeout(() => document.body.classList.remove("intro"), 4300);
  }

  // the private content comes from the vault; the rest of the site starts once it is open
  function boot(content, fresh) {
    if (content) {
      SITE.letter = content.letter || null;
      window.TIMELINE = content.timeline || [];
      window.YEAR_COVER = content.cover || [];
      window.REASONS = content.reasons || [];
      Vault.photos(); // decrypt the photos in the background; the story waits for them if needed
    }
    document.body.classList.remove("locked");
    initHome();
    initLetter();
    initTopbar();
    initMusic();
    Cards.init();
    Reasons.init();
    Year.init();
    $("#tile-year").hidden = !Year.has();
    $("#tile-reasons").hidden = !Reasons.has();
    window.addEventListener("hashchange", route);
    route();
    if (fresh) intro();
  }

  buildSky();
  if (window.Vault && window.Vault.present) Lock.start(boot);
  else boot(null, false);
})();
