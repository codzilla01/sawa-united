'use strict';
// Minimal SMTP sender with no dependencies, used to email the owner when a customer request arrives.
// Off unless configured with environment variables:
//   SMTP_HOST, SMTP_PORT (465 SSL | 587 STARTTLS), SMTP_USER, SMTP_PASS, NOTIFY_EMAIL (who receives), SMTP_FROM (optional)
//   SMTP_SECURE = ssl (default for 465) | starttls (default for other ports) | none (tests only)
const net = require('net');
const tls = require('tls');

const clean = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim();           // header values: never allow line breaks
const enc = s => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=');
const addr = s => { const m = /<([^<>\s]+@[^<>\s]+)>/.exec(s) || /([^<>\s]+@[^<>\s]+)/.exec(s); return m ? m[1] : null; };

function config(env = process.env) {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.NOTIFY_EMAIL) return null;
  const port = Number(env.SMTP_PORT) || 465;
  return { host: env.SMTP_HOST, port, user: env.SMTP_USER, pass: env.SMTP_PASS, to: env.NOTIFY_EMAIL, from: env.SMTP_FROM || env.SMTP_USER, secure: env.SMTP_SECURE || (port === 465 ? 'ssl' : 'starttls') };
}

// Talks SMTP: reads multi-line replies, sends one command at a time, checks the reply code.
function session(sock) {
  let buf = '', waiting = null;
  const feed = d => {
    buf += d.toString('utf8');
    for (;;) {
      const lines = buf.split('\r\n'); if (lines.length < 2) return;
      const end = lines.findIndex(l => /^\d{3} /.test(l)); if (end < 0) return;
      const reply = lines.slice(0, end + 1).join('\n'); buf = lines.slice(end + 1).join('\r\n');
      if (waiting) { const w = waiting; waiting = null; w(reply); }
    }
  };
  sock.on('data', feed);
  const read = () => new Promise((res, rej) => { waiting = res; sock.once('error', rej); sock.once('close', () => rej(new Error('connection closed'))); });
  return {
    read, rebind(s) { sock = s; s.on('data', feed); },
    async cmd(line, ok) { if (line != null) sock.write(line + '\r\n'); const r = await read(); if (!ok.includes(Number(r.slice(0, 3)))) throw new Error('SMTP ' + r.split('\n').pop().slice(0, 120)); return r; },
  };
}

// Recipient of the database backup copy (BACKUP_EMAIL); needs the same SMTP_* account.
function backupConfig(env = process.env) {
  const c = env.BACKUP_EMAIL ? config({ ...env, NOTIFY_EMAIL: env.BACKUP_EMAIL }) : null;
  return c;
}

const b64 = buf => Buffer.from(buf).toString('base64').replace(/(.{76})/g, '$1\r\n');
async function send({ subject, text, attachment }, cfg = config()) {
  if (!cfg) return false;
  const from = addr(cfg.from), to = addr(cfg.to); if (!from || !to) throw new Error('bad address');
  const opts = { host: cfg.host, port: cfg.port, servername: cfg.host, timeout: 15000 };
  let sock = cfg.secure === 'ssl' ? tls.connect(opts) : net.connect(opts);
  sock.setTimeout(20000, () => sock.destroy(new Error('timeout')));
  await new Promise((res, rej) => { sock.once(cfg.secure === 'ssl' ? 'secureConnect' : 'connect', res); sock.once('error', rej); });
  const s = session(sock);
  try {
    await s.cmd(null, [220]);
    await s.cmd('EHLO sawaunited.net', [250]);
    if (cfg.secure === 'starttls') {
      await s.cmd('STARTTLS', [220]);
      sock = tls.connect({ socket: sock, servername: cfg.host }); await new Promise((res, rej) => { sock.once('secureConnect', res); sock.once('error', rej); }); s.rebind(sock);
      await s.cmd('EHLO sawaunited.net', [250]);
    }
    await s.cmd('AUTH LOGIN', [334]); await s.cmd(Buffer.from(cfg.user).toString('base64'), [334]); await s.cmd(Buffer.from(cfg.pass).toString('base64'), [235]);
    await s.cmd('MAIL FROM:<' + from + '>', [250]); await s.cmd('RCPT TO:<' + to + '>', [250, 251]); await s.cmd('DATA', [354]);
    const body = b64(Buffer.from(String(text).replace(/\r?\n/g, '\r\n'), 'utf8'));
    const textPart = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body];
    const mark = 'sawa-' + Date.now().toString(36);
    const content = attachment ? ['Content-Type: multipart/mixed; boundary="' + mark + '"', '', '--' + mark, ...textPart, '--' + mark, 'Content-Type: application/gzip', 'Content-Transfer-Encoding: base64', 'Content-Disposition: attachment; filename="' + clean(attachment.name).replace(/"/g, '') + '"', '', b64(attachment.data), '--' + mark + '--'] : textPart;
    const msg = ['From: ' + clean(cfg.from), 'To: ' + clean(cfg.to), 'Subject: ' + enc(clean(subject)), 'Date: ' + new Date().toUTCString(), 'MIME-Version: 1.0', ...content].join('\r\n');
    await s.cmd(msg + '\r\n.', [250]);
    await s.cmd('QUIT', [221]).catch(() => {});
    return true;
  } finally { sock.destroy(); }
}

module.exports = { send, config, backupConfig, clean };
