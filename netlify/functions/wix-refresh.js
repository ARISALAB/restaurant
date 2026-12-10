// Ο ιδιοκτήτης ανοίγει το admin στο tablereserve.gr: αν το κατάστημα ήρθε από το Wix,
// ρωτάμε αμέσως το Wix για τη συνδρομή. Έτσι μια αγορά στο Wix φαίνεται σε δευτερόλεπτα
// και όχι μετά τον καθημερινό συγχρονισμό (wix-sync).
const admin = require('firebase-admin');
const { getDb } = require('./_shared/firebase');
const { json, preflightOk } = require('./_shared/respond');
const { syncWixBilling } = require('./_shared/wix');

const MIN_GAP_MS = 60 * 1000;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflightOk();
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });

  const h = event.headers.authorization || event.headers.Authorization || '';
  if (!h.startsWith('Bearer ')) return json(401, { error: 'no_token' });
  const db = getDb();   // init Firebase Admin before verifyIdToken (cold start)
  let caller;
  try { caller = await admin.auth().verifyIdToken(h.slice(7)); }
  catch { return json(401, { error: 'invalid_token' }); }

  const shop = (await db.ref(`users_to_shops/${caller.uid}`).get()).val();
  if (!shop) return json(404, { error: 'no_shop' });
  const d = (await db.ref(`shop_details/${shop}`).get()).val() || {};
  if (!d.wixInstanceId) return json(200, { ok: true, wix: false });
  if (d.billingUpdatedAt && Date.now() - d.billingUpdatedAt < MIN_GAP_MS) return json(200, { ok: true, wix: true, skipped: true });

  const res = await syncWixBilling(db, d.wixInstanceId, shop);
  return json(200, { ok: true, wix: true, changed: !!res && res.paidUntil !== (d.paidUntil || null), paid: res ? res.paid : null });
};
