// Όριο αιτημάτων ανά IP και συνολικά, με μετρητές στη βάση (χωρίς εξωτερική υπηρεσία).
const crypto = require('crypto');

function clientIp(event) {
  const h = event.headers || {};
  return h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim() || '';
}

async function bump(db, path, max, windowMs) {
  const now = Date.now();
  const r = await db.ref(path).transaction(cur => {
    if (!cur || now - cur.start > windowMs) return { start: now, n: 1 };
    if (cur.n >= max) return;            // abort → έφτασε το όριο
    return { start: cur.start, n: cur.n + 1 };
  });
  return !r.committed;
}

// true = να μπλοκαριστεί. Ελέγχει πρώτα την IP, μετά το συνολικό όριο της ομάδας.
async function limited(db, event, bucket, { perIp, global, windowMs }) {
  const ip = clientIp(event);
  if (ip) {
    const key = crypto.createHash('sha256').update(bucket + ':' + ip).digest('hex').slice(0, 32);
    if (await bump(db, `rate_limits/${bucket}/ip/${key}`, perIp, windowMs)) return true;
  }
  if (global && await bump(db, `rate_limits/${bucket}/all`, global, windowMs)) return true;
  return false;
}

module.exports = { limited, clientIp };
