// Προστασία της εγγραφής: email μιας χρήσης και Cloudflare Turnstile.
// Το Turnstile ενεργοποιείται μόνο όταν υπάρχει TURNSTILE_SECRET στο Netlify,
// ώστε το deploy να μη σπάσει πριν στηθεί το κλειδί.
const { clientIp } = require('./ratelimit');

let DISPOSABLE = null;
function disposableSet() {
  if (!DISPOSABLE) {
    let list = [];
    try { list = require('disposable-email-domains'); } catch (e) { console.error('disposable list missing', e); }
    DISPOSABLE = new Set(list);
  }
  return DISPOSABLE;
}

// true αν το email είναι από υπηρεσία email μιας χρήσης (και τα subdomains τους)
function isDisposable(email) {
  const domain = String(email).split('@')[1] || '';
  const set = disposableSet();
  const parts = domain.toLowerCase().split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    if (set.has(parts.slice(i).join('.'))) return true;
  }
  return false;
}

// true = πέρασε. Χωρίς TURNSTILE_SECRET δεν ελέγχει τίποτα.
// Αν το Cloudflare δεν απαντήσει, αφήνει την εγγραφή (το rate limit μένει ενεργό).
async function turnstileOk(token, event) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return true;
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    const ip = clientIp(event);
    if (ip) body.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const out = await r.json();
    if (!out.success) console.warn('turnstile rejected', out['error-codes']);
    return !!out.success;
  } catch (e) {
    console.error('turnstile verify failed, allowing', e);
    return true;
  }
}

module.exports = { isDisposable, turnstileOk };
