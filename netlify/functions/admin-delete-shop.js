// Πλήρης διαγραφή καταστήματος από τον superadmin: λογαριασμοί σύνδεσης, κρατήσεις,
// προφίλ, slugs, σύνδεση Wix. Το terms_log μένει ως αρχείο αποδοχής όρων.
const admin = require('firebase-admin');
const { getDb } = require('./_shared/firebase');
const { json, preflightOk } = require('./_shared/respond');

const SUPERADMIN_UID = process.env.SUPERADMIN_UID || 'cGhWqj5Mtiey6AC8CMpiUZDxAGh1';

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflightOk();
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });

  const db = getDb();
  const h = event.headers.authorization || event.headers.Authorization || '';
  if (!h.startsWith('Bearer ')) return json(401, { error: 'no_token' });
  let caller;
  try { caller = await admin.auth().verifyIdToken(h.slice(7), true); }
  catch { return json(401, { error: 'invalid_token' }); }
  if (caller.uid !== SUPERADMIN_UID) return json(403, { error: 'not_superadmin' });

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'bad_json' }); }
  const shopId = String(b.shopId || '');
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(shopId)) return json(400, { error: 'bad_shop' });

  const links = (await db.ref('users_to_shops').get()).val() || {};
  const uids = Object.keys(links).filter(uid => links[uid] === shopId && uid !== SUPERADMIN_UID);

  let usersDeleted = 0;
  for (const uid of uids) {
    try { await admin.auth().deleteUser(uid); usersDeleted++; }
    catch (e) { if (e.code !== 'auth/user-not-found') console.error('deleteUser', uid, e.message); }
  }

  const upd = {
    [`reservations/${shopId}`]: null,
    [`shop_profile/${shopId}`]: null,
    [`shop_details/${shopId}`]: null,
    [`slot_holds/${shopId}`]: null,
    [`guests/${shopId}`]: null,
    [`waitlist/${shopId}`]: null,
    [`shop_floor/${shopId}`]: null
  };
  uids.forEach(uid => { upd[`users_to_shops/${uid}`] = null; upd[`signup_meta/${uid}`] = null; });

  const slugs = (await db.ref('slugs').get()).val() || {};
  Object.entries(slugs).forEach(([s, v]) => { if (v && v.shop === shopId) upd[`slugs/${s}`] = null; });
  const wix = (await db.ref('wix_sites').get()).val() || {};
  Object.entries(wix).forEach(([inst, v]) => { if (v && v.shop === shopId) upd[`wix_sites/${inst}`] = null; });

  await db.ref().update(upd);
  console.log('admin deleted shop', shopId, 'users', usersDeleted);
  return json(200, { ok: true, usersDeleted });
};
