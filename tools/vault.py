#!/usr/bin/env python3
"""Encrypt the private content of the site into vault/ (the only form that gets published).

    python3 tools/vault.py            # asks for the code (the phone number)
    VAULT_KEY=05xxxxxxxx python3 tools/vault.py

Reads private/personal.json (letter, timeline, cover, collage) and the photos it mentions from
private/photos/, and writes:
    vault/data.js   the encrypted content plus the photo list (sizes, ids)
    vault/pNN.js    one encrypted photo per file, loaded only when needed

Crypto: PBKDF2-HMAC-SHA256 (the code -> a 256-bit key, salt kept in vault/data.js), AES-GCM with
a random 12-byte IV per item, so the browser can open it with WebCrypto (js/vault.js).
Photos that did not change keep their encrypted file, so the git history doesn't grow on every run.
The code itself is never written anywhere.
"""
import base64
import getpass
import hashlib
import json
import os
import pathlib
import re
import struct
import sys

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = pathlib.Path(__file__).resolve().parent.parent
PRIVATE = ROOT / "private"
VAULT = ROOT / "vault"
CACHE = PRIVATE / ".vault-cache.json"
ITER = 1_500_000


def normalize(code):
    digits = re.sub(r"\D", "", code)
    if digits.startswith("972"):
        digits = "0" + digits[3:]
    return digits


def b64(data):
    return base64.b64encode(data).decode("ascii")


def seal(key, plain):
    iv = os.urandom(12)
    return b64(iv + AESGCM(key).encrypt(iv, plain, None))


def image_size(data):
    """(width, height, mime) for JPEG or PNG bytes."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", data[16:24])
        return w, h, "image/png"
    if data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            length = struct.unpack(">H", data[i + 2:i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return w, h, "image/jpeg"
            i += 2 + length
    raise SystemExit("unsupported image (use JPEG or PNG)")


def main():
    personal = json.loads((PRIVATE / "personal.json").read_text())
    code = os.environ.get("VAULT_KEY") or getpass.getpass("הקוד (מספר הטלפון): ")
    code = normalize(code)
    if len(code) < 9:
        raise SystemExit("the code looks too short")

    VAULT.mkdir(exist_ok=True)
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}

    # keep the salt, so the same code gives the same key and unchanged photos can stay as they are
    salt = None
    old = VAULT / "data.js"
    if old.exists() and "--new-salt" not in sys.argv:
        m = re.search(r'"salt":\s*"([^"]+)"', old.read_text())
        if m:
            salt = base64.b64decode(m.group(1))
    salt = salt or os.urandom(16)
    key = hashlib.pbkdf2_hmac("sha256", code.encode(), salt, ITER, 32)
    key_tag = hashlib.sha256(b"vault-cache" + key).hexdigest()[:16]  # local only, to know the key didn't change
    same_key = cache.get("key") == key_tag

    # every photo the content mentions, with a stable id
    paths = []
    for item in personal.get("timeline", []):
        for p in (item.get("photos") or []) + ([item["photo"]] if item.get("photo") else []):
            if p not in paths:
                paths.append(p)
    for p in personal.get("cover", []) + personal.get("collage", []):
        if p not in paths:
            paths.append(p)
    ids = dict(cache.get("ids", {}))
    used = set(ids.values())
    n = 1
    for p in paths:
        if p not in ids:
            while f"p{n:02d}" in used:
                n += 1
            ids[p] = f"p{n:02d}"
            used.add(ids[p])

    manifest = {}
    shas = dict(cache.get("sha", {}))
    rebuilt = 0
    for p in paths:
        src = PRIVATE / p
        if not src.exists():
            raise SystemExit(f"missing photo: {src}")
        data = src.read_bytes()
        w, h, mime = image_size(data)
        pid = ids[p]
        manifest[p] = {"id": pid, "w": w, "h": h, "type": mime}
        sha = hashlib.sha256(data).hexdigest()
        out = VAULT / f"{pid}.js"
        if same_key and shas.get(p) == sha and out.exists():
            continue
        out.write_text(f'window.VAULT_PHOTOS=window.VAULT_PHOTOS||{{}};VAULT_PHOTOS["{pid}"]="{seal(key, data)}";\n')
        shas[p] = sha
        rebuilt += 1

    # voice recordings (private/voice/...): encrypted the same way, as aNN.js; a missing file is skipped
    MIME = {".m4a": "audio/mp4", ".mp4": "audio/mp4", ".aac": "audio/aac", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".caf": "audio/x-caf"}
    voices = {}
    for name, rel in (personal.get("voices") or {}).items():
        src = PRIVATE / rel
        if not src.exists():
            print(f"(no recording yet for '{name}': {src.relative_to(ROOT)})")
            continue
        if rel not in ids:
            n = 1
            while f"a{n:02d}" in used:
                n += 1
            ids[rel] = f"a{n:02d}"
            used.add(ids[rel])
        vid = ids[rel]
        data = src.read_bytes()
        voices[name] = {"id": vid, "type": MIME.get(src.suffix.lower(), "audio/mp4")}
        sha = hashlib.sha256(data).hexdigest()
        out = VAULT / f"{vid}.js"
        if not (same_key and shas.get(rel) == sha and out.exists()):
            out.write_text(f'window.VAULT_PHOTOS=window.VAULT_PHOTOS||{{}};VAULT_PHOTOS["{vid}"]="{seal(key, data)}";\n')
            shas[rel] = sha
            rebuilt += 1
        paths.append(rel)

    # files nobody refers to anymore
    keep = {f"{manifest[p]['id']}.js" for p in manifest} | {f"{v['id']}.js" for v in voices.values()}
    for f in list(VAULT.glob("p*.js")) + list(VAULT.glob("a*.js")):
        if f.name not in keep:
            f.unlink()

    content = {k: personal.get(k) for k in ("letter", "timeline", "cover", "heartSkip", "collage")}
    content["photos"] = manifest
    content["voices"] = voices
    payload = json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    vault = {"v": 1, "kdf": "PBKDF2-SHA256", "iter": ITER, "salt": b64(salt), "data": seal(key, payload)}

    # the lock's riddles: each answer is a slice of the code (n digits), published only as a salted hash
    riddles = personal.get("riddles") or []
    if riddles:
        total = sum(int(r["n"]) for r in riddles)
        if total != len(code):
            raise SystemExit(f"the riddles cover {total} digits, but the code has {len(code)}")
        rsalt = os.urandom(8).hex()
        at = 0
        public = []
        for i, r in enumerate(riddles):
            n = int(r["n"])
            answer = code[at:at + n]
            at += n
            public.append({"q": r["q"], "right": r.get("right", ""), "wrong": r.get("wrong", ""), "hint": r.get("hint", ""), "n": n,
                           "h": hashlib.sha256(f"{rsalt}:{i}:{answer}".encode()).hexdigest()[:20]})
        vault["riddles"] = public
        vault["rsalt"] = rsalt
    (VAULT / "data.js").write_text("window.VAULT = " + json.dumps(vault, ensure_ascii=False) + ";\n")

    CACHE.write_text(json.dumps({"key": key_tag, "ids": {p: ids[p] for p in paths}, "sha": {p: shas[p] for p in paths if p in shas}}, indent=2))
    size = sum(f.stat().st_size for f in VAULT.glob("*.js"))
    print(f"vault ready: {len(manifest)} photos, {len(voices)} recordings ({rebuilt} re-encrypted), {size / 1e6:.1f} MB in vault/")


if __name__ == "__main__":
    main()
