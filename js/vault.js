/* =====================================================================
   The vault: the letter, the year's moments, the reasons and the photos are published only
   encrypted (vault/data.js + vault/pNN.js, built by tools/vault.py). The code opens them here
   with WebCrypto: PBKDF2-SHA256 -> AES-GCM. Nothing is sent anywhere.
   ===================================================================== */
(() => {
  "use strict";
  const V = window.VAULT;
  const KEY_STORE = "ann.vault.key"; // the opened key, so this device doesn't ask again
  const enc = new TextEncoder();

  const fromB64 = (s) => {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const toB64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  };
  // the code is a phone number: only its digits count, and +972 means the leading 0
  const normalize = (code) => {
    let d = String(code || "").replace(/\D/g, "");
    if (d.startsWith("972")) d = "0" + d.slice(3);
    return d;
  };
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY_STORE)); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY_STORE, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del() { try { localStorage.removeItem(KEY_STORE); } catch (e) { /* ignore */ } },
  };

  let key = null;
  let content = null;
  const urls = {};
  let photosPromise = null;

  async function open(k, sealed) {
    const all = fromB64(sealed);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, k, all.slice(12));
  }

  async function useKey(k) {
    const plain = await open(k, V.data); // throws on a wrong key (the GCM tag doesn't match)
    content = JSON.parse(new TextDecoder().decode(plain));
    key = k;
    return content;
  }

  async function remember(k) {
    try { store.set({ salt: V.salt, key: toB64(await crypto.subtle.exportKey("raw", k)) }); } catch (e) { /* not essential */ }
  }

  // one encrypted photo file, loaded with a classic <script> (works from file:// as well)
  const loadScript = (src) => new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => { s.remove(); resolve(); };
    s.onerror = () => { s.remove(); reject(new Error("missing " + src)); };
    document.head.appendChild(s);
  });

  async function photo(path) {
    if (urls[path]) return urls[path];
    const meta = content && content.photos && content.photos[path];
    if (!meta) return path;
    window.VAULT_PHOTOS = window.VAULT_PHOTOS || {};
    if (!window.VAULT_PHOTOS[meta.id]) await loadScript(`vault/${meta.id}.js`);
    const plain = await open(key, window.VAULT_PHOTOS[meta.id]);
    delete window.VAULT_PHOTOS[meta.id]; // keep only the decoded image
    urls[path] = URL.createObjectURL(new Blob([plain], { type: meta.type || "image/jpeg" }));
    return urls[path];
  }

  window.Vault = {
    present: !!(V && V.data && V.salt && window.crypto && crypto.subtle),
    get content() { return content; },

    // a code typed on the keypad; resolves with the content, rejects when it's not the code
    async unlock(code) {
      const base = await crypto.subtle.importKey("raw", enc.encode(normalize(code)), "PBKDF2", false, ["deriveKey"]);
      const k = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: fromB64(V.salt), iterations: V.iter, hash: "SHA-256" },
        base, { name: "AES-GCM", length: 256 }, true, ["decrypt"],
      );
      const c = await useKey(k);
      remember(k);
      return c;
    },

    // opened before on this device: resolves with the content, or null
    async resume() {
      const saved = store.get();
      if (!saved || saved.salt !== V.salt || !saved.key) return null;
      try {
        const k = await crypto.subtle.importKey("raw", fromB64(saved.key), { name: "AES-GCM" }, true, ["decrypt"]);
        return await useKey(k);
      } catch (e) {
        store.del();
        return null;
      }
    },

    forget() { store.del(); },

    // the lock's riddles (texts and how many digits each answer has); the answers are only salted hashes
    get riddles() { return V && Array.isArray(V.riddles) ? V.riddles : []; },
    async check(i, answer) {
      const r = this.riddles[i];
      if (!r || !r.h) return false;
      const buf = await crypto.subtle.digest("SHA-256", enc.encode(`${V.rsalt}:${i}:${answer}`));
      const hex = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
      return hex.slice(0, 20) === r.h;
    },

    // one of Shachar's recordings (decrypted bytes), or null when there is none
    async voice(name) {
      const meta = content && content.voices && content.voices[name];
      if (!meta) return null;
      window.VAULT_PHOTOS = window.VAULT_PHOTOS || {};
      if (!window.VAULT_PHOTOS[meta.id]) await loadScript(`vault/${meta.id}.js`);
      return open(key, window.VAULT_PHOTOS[meta.id]);
    },

    // the photo's real address (a blob: URL) once it's open; the original path until then
    url(path) { return urls[path] || path; },
    ratio(path) { const m = content && content.photos && content.photos[path]; return m && m.w && m.h ? m.w / m.h : 0; },
    get photosReady() { return !content || Object.keys(content.photos || {}).every((p) => urls[p]); },
    // open every photo (one at a time, so the first ones are ready soonest)
    photos() {
      if (!photosPromise) {
        photosPromise = (async () => {
          for (const p of Object.keys((content && content.photos) || {})) {
            try { await photo(p); } catch (e) { /* a missing file only hides that photo */ }
          }
        })();
      }
      return photosPromise;
    },
  };
})();
