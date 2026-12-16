'use strict';
const crypto = require('crypto');
const totp = require('./totp');

const SESSION_HOURS = 8;       // cookie lifetime; the server-side idle expiry below governs
const IDLE_MS = 30 * 60 * 1000; // a session ends after 30 min of inactivity; only one may be active
// Wrong-code lockout (2FA entry). Counted per client IP, so a stranger guessing codes cannot lock the real admin out.
// A much higher ceiling over all IPs remains as a backstop against guessing spread across many addresses.
const LOCK_WINDOW_MS = 15 * 60 * 1000, LOCK_PER_IP = 8, LOCK_GLOBAL = 40;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const N = 16384;
  const h = crypto.scryptSync(pw, salt, 64, { N, r: 8, p: 1 });
  return `scrypt$${N}$${salt.toString('hex')}$${h.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [alg, N, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt') return false;
  const h = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64, { N: Number(N), r: 8, p: 1 });
  const b = Buffer.from(hash, 'hex');
  return b.length === h.length && crypto.timingSafeEqual(h, b);
}
const DUMMY = hashPassword('dummy-password-for-timing');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function createAuth(db) {
  const q = {
    user: db.prepare('SELECT * FROM users WHERE username=?'),
    failsIp: db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE ok=0 AND ts>? AND ip=?'),
    failsAll: db.prepare('SELECT COUNT(*) c FROM login_attempts WHERE ok=0 AND ts>?'),
    log: db.prepare('INSERT INTO login_attempts(ip,username,ts,ok) VALUES(?,?,?,?)'),
    createSession: db.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES(?,?,?,?)'),
    session: db.prepare('SELECT s.csrf,s.expires_at,u.id,u.username,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash=?'),
    purge: db.prepare('DELETE FROM sessions WHERE expires_at<?'),
    active: db.prepare('SELECT COUNT(*) c FROM sessions WHERE expires_at>=?'),
    delAllSessions: db.prepare('DELETE FROM sessions'),
    touch: db.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=?'),
    purgeAttempts: db.prepare('DELETE FROM login_attempts WHERE ts<?'),
    setPw: db.prepare('UPDATE users SET password_hash=? WHERE id=?'),
    delUserSessions: db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?')
  };

  // TOTP (replay-protected) or a one-time recovery code. Returns true, false, or 'used' for an app code whose
  // time step was already used (e.g. the code just entered on another device): right code, but it cannot be reused.
  function checkSecondFactor(u, code, now) {
    const c = totp.asciiDigits(code).trim();
    if (/^\d{6}$/.test(c.replace(/\s/g, ''))) {
      const step = totp.verify(u.totp_secret, c, now, u.totp_last);
      if (step == null) return totp.used(u.totp_secret, c, now, u.totp_last) ? 'used' : false;
      db.prepare('UPDATE users SET totp_last=? WHERE id=?').run(step, u.id);
      return true;
    }
    const h = sha(c.toLowerCase().replace(/[^a-z0-9]/g, ''));
    let list = []; try { list = JSON.parse(u.recovery || '[]'); } catch {}
    if (!list.includes(h)) return false;
    db.prepare('UPDATE users SET recovery=? WHERE id=?').run(JSON.stringify(list.filter(x => x !== h)), u.id);
    return true;
  }
  const getUser = id => db.prepare('SELECT * FROM users WHERE id=?').get(id);

  return {
    hashPassword,
    twofa: {
      status(userId) { const u = getUser(userId); let left = 0; try { left = JSON.parse(u.recovery || '[]').length; } catch {} return { enabled: !!u.totp_enabled, recoveryLeft: u.totp_enabled ? left : 0 }; },
      // Step 1: needs the password; stores a pending secret (not active until a code is confirmed)
      setup(userId, password) {
        const u = getUser(userId);
        if (!verifyPassword(String(password || ''), u.password_hash)) return { error: 'wrong_password' };
        if (u.totp_enabled) return { error: 'already' };
        const secret = totp.newSecret();
        db.prepare('UPDATE users SET totp_secret=?, totp_enabled=0, totp_last=0 WHERE id=?').run(secret, userId);
        return { secret, spaced: totp.groups(secret), uri: totp.uri(secret, u.username, 'SAWA UNITED') };
      },
      // Step 2: confirm with a code from the app; returns one-time recovery codes (shown once)
      enable(userId, code) {
        const u = getUser(userId);
        if (u.totp_enabled || !u.totp_secret) return { error: 'no_setup' };
        const step = totp.verify(u.totp_secret, code, Date.now(), 0);
        if (step == null) return { error: 'bad_code' };
        const codes = Array.from({ length: 8 }, () => { const x = crypto.randomBytes(5).toString('hex'); return `${x.slice(0, 5)}-${x.slice(5)}`; });
        db.prepare('UPDATE users SET totp_enabled=1, totp_last=?, recovery=? WHERE id=?').run(step, JSON.stringify(codes.map(c => sha(c.replace('-', '')))), userId);
        return { codes };
      },
      disable(userId, password, code) {
        const u = getUser(userId);
        if (!verifyPassword(String(password || ''), u.password_hash)) return { error: 'wrong_password' };
        if (u.totp_enabled && checkSecondFactor(u, String(code || ''), Date.now()) !== true) return { error: 'bad_code' };
        db.prepare('UPDATE users SET totp_secret=NULL, totp_enabled=0, totp_last=0, recovery=NULL WHERE id=?').run(userId);
        return {};
      }
    },
    // Entry without a password (hold the logo). Only one admin session may be active at a time.
    // If 2FA is enabled, a second call must include the code from the authenticator app (or a recovery code):
    // the first call (no code) returns { error: 'need_code' } so the page can prompt for it, without logging a failure.
    // A correct code is accepted straight away, even while another session is active: the code proves who is entering,
    // so the old session is ended and replaced (still one session at a time). Without 2FA nothing proves that,
    // so entry stays refused ('busy') while a session is active.
    enter(code, ip) {
      const now = Date.now();
      q.purge.run(now);
      q.purgeAttempts.run(now - 24 * 3600 * 1000);
      const busy = q.active.get(now).c > 0;
      let u = db.prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1").get();
      u = u && getUser(u.id);
      if (!u || !u.totp_enabled) {
        if (busy) return { error: 'busy' };
        if (!u) {
          const r = db.prepare("INSERT INTO users(username,password_hash,role,must_set_password) VALUES('admin',?,'admin',1)").run(hashPassword(crypto.randomBytes(32).toString('hex')));
          u = getUser(Number(r.lastInsertRowid));
        }
      } else {
        const since = now - LOCK_WINDOW_MS;
        if (q.failsIp.get(since, ip || '').c >= LOCK_PER_IP || q.failsAll.get(since).c >= LOCK_GLOBAL) return { error: 'locked' };
        const c = String(code || '').trim();
        if (!c) return { error: 'need_code' };
        const ok2 = checkSecondFactor(u, c, now);
        if (ok2 === 'used') return { error: 'used_code' }; // only the real code can do this, so it is not counted as a guess
        if (!ok2) { q.log.run(ip || '', 'admin', now, 0); return { error: 'bad_code' }; }
        q.log.run(ip || '', 'admin', now, 1);
        if (busy) q.delAllSessions.run(); // take over: the previous session is signed out
      }
      const token = crypto.randomBytes(32).toString('hex');
      const csrf = crypto.randomBytes(24).toString('hex');
      q.createSession.run(sha(token), u.id, csrf, now + IDLE_MS);
      return { token, maxAge: SESSION_HOURS * 3600 };
    },
    session(token) {
      if (!token) return null;
      const s = q.session.get(sha(token));
      if (!s) return null;
      const now = Date.now();
      if (s.expires_at < now) { q.delSession.run(sha(token)); return null; }
      q.touch.run(now + IDLE_MS, sha(token)); // sliding idle expiry
      const u = getUser(s.id);
      return { userId: s.id, username: s.username, role: s.role, csrf: s.csrf, mustSetPassword: !!(u && u.must_set_password) };
    },
    logout(token) { if (token) q.delSession.run(sha(token)); },
    // First login only: no current password is known (it was auto-generated), so this sets one without verifying it.
    // Refused once must_set_password is already off, so it can't be used to silently reset a real password later.
    setInitialPassword(userId, next) {
      const u = getUser(userId);
      if (!u || !u.must_set_password) return 'not_required';
      db.prepare('UPDATE users SET password_hash=?, must_set_password=0 WHERE id=?').run(hashPassword(next), userId);
      return null;
    },
    changePassword(userId, token, current, next) {
      const row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(userId);
      if (!row || !verifyPassword(String(current || ''), row.password_hash)) return 'wrong_current';
      q.setPw.run(hashPassword(next), userId);
      q.delUserSessions.run(userId, sha(token));
      return null;
    }
  };
}

module.exports = { createAuth, hashPassword };
