const admin = require('firebase-admin');
const { getDb } = require('./_shared/firebase');
const { json, preflightOk } = require('./_shared/respond');
const { sendWelcome } = require('./_shared/welcome');
const { VERIFY_DAYS_MS } = require('./_shared/verify');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflightOk();
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });

  const db = getDb();
  const h = event.headers.authorization || event.headers.Authorization || '';
  if (!h.startsWith('Bearer ')) return json(401, { error: 'no_token' });

  let caller;
  try { caller = await admin.auth().verifyIdToken(h.slice(7)); }
  catch { return json(401, { error: 'invalid_token' }); }

  // Παλιές εγγραφές που έμειναν "pending" (πριν καταργηθεί η επιβεβαίωση email): ενεργοποιούνται
  // μόλις ο ιδιοκτήτης ανοίξει το admin.
  const shopId = (await db.ref(`users_to_shops/${caller.uid}`).get()).val();
  if (!shopId) return json(404, { error: 'no_shop' });

  const statusRef = db.ref(`shop_details/${shopId}/status`);
  if ((await statusRef.get()).val() === 'pending') {
    const user = await admin.auth().getUser(caller.uid);
    const upd = { status: 'active', activatedAt: Date.now() };
    // Δεν έχει επιβεβαιώσει ακόμα: 7 ημέρες περιθώριο, όπως στις νέες εγγραφές
    if (!user.emailVerified) upd.verifyBy = Date.now() + VERIFY_DAYS_MS;
    await db.ref(`shop_details/${shopId}`).update(upd);
    // Καλωσόρισμα με τα 3 βήματα και το βίντεο οδηγιών (μία φορά)
    await sendWelcome(db, shopId);
  }
  return json(200, { ok: true, shopId });
};
