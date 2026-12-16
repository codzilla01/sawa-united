'use strict';
// RFC 6238 TOTP (SHA-1, 6 digits, 30 s) — compatible with Google Authenticator, Microsoft Authenticator, Authy, 1Password...
const crypto = require('crypto');

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += ALPHA[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += ALPHA[(val << (5 - bits)) & 31];
  return out;
}
function unbase32(s) {
  let bits = 0, val = 0; const out = [];
  for (const c of String(s).toUpperCase().replace(/[^A-Z2-7]/g, '')) { val = (val << 5) | ALPHA.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
const newSecret = () => base32(crypto.randomBytes(20));

function hotp(secret, counter) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, '0');
}
const STEP = 30;
// Phones with an Arabic keyboard may type ٠-٩ (or Persian ۰-۹): treat them as 0-9.
const asciiDigits = s => (typeof s === 'string' ? s : typeof s === 'number' ? String(s) : '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x6F0));
// Returns the matching time step (so the caller can reject replays) or null. Accepts ±1 step of clock drift.
function verify(secret, code, now = Date.now(), lastStep = 0) {
  code = asciiDigits(code).replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return null;
  const cur = Math.floor(now / 1000 / STEP);
  for (const d of [0, -1, 1]) {
    const step = cur + d;
    if (step <= lastStep) continue;
    const exp = Buffer.from(hotp(secret, step)), got = Buffer.from(code);
    if (crypto.timingSafeEqual(exp, got)) return step;
  }
  return null;
}
// True when the code is right but its time step was already used (a replay, or the same code typed twice).
function used(secret, code, now = Date.now(), lastStep = 0) {
  code = asciiDigits(code).replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return false;
  const cur = Math.floor(now / 1000 / STEP);
  return [0, -1, 1].some(d => cur + d <= lastStep && crypto.timingSafeEqual(Buffer.from(hotp(secret, cur + d)), Buffer.from(code)));
}
const uri = (secret, account, issuer) => `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP}`;
const groups = s => s.match(/.{1,4}/g).join(' ');

module.exports = { newSecret, verify, used, hotp, uri, groups, base32, unbase32, asciiDigits };
