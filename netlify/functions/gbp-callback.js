// Επιστροφή από την οθόνη άδειας της Google.
// GET /.netlify/functions/gbp-callback?code=...&state=...
// Αποθηκεύει την άδεια, βρίσκει τα μαγαζιά του λογαριασμού και, αν είναι ένα, περνάει αμέσως τα στοιχεία του.
// Στο τέλος γυρίζει στο admin: /admin?tab=profile&gbp=done|pick|none|denied|error
const { getDb } = require('./_shared/firebase');
const G = require('./_shared/gbp');

const back = (r) => ({ statusCode: 302, headers: { Location: '/admin?tab=profile&gbp=' + r, 'Cache-Control': 'no-store' }, body: '' });

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  if (q.error) return back(q.error === 'access_denied' ? 'denied' : 'error');
  const st = G.readState(q.state);
  if (!st || !q.code || !G.configured()) return back('error');

  const db = getDb();
  // Το μαγαζί πρέπει να ανήκει ακόμα σε αυτόν που ξεκίνησε τη σύνδεση
  const owner = (await db.ref(`users_to_shops/${st.uid}`).get()).val();
  if (owner !== st.shop) return back('error');
  const shop = st.shop;

  let tok;
  try { tok = await G.exchangeCode(q.code); }
  catch (e) { console.error('[gbp-callback] token', e.message); return back('error'); }
  if (!tok.access_token) return back('error');
  if (String(tok.scope || '').indexOf('business.manage') < 0) return back('denied');

  const old = (await db.ref(`gbp/${shop}`).get()).val() || {};
  const rt = tok.refresh_token || (old.rt && G.unseal(old.rt));
  await db.ref(`gbp/${shop}`).update({
    rt: rt ? G.seal(rt) : null, connectedAt: Date.now(), uid: st.uid, revoked: null, noLocations: null,
    sync: old.sync === false ? false : true,
  });

  let locs;
  try { locs = await G.listLocations(tok.access_token); }
  catch (e) { console.error('[gbp-callback] locations', e.message); return back('error'); }

  if (!locs.length) { await db.ref(`gbp/${shop}/noLocations`).set(true); return back('none'); }
  if (locs.length > 1) {
    // Αν το ίδιο μαγαζί ήταν ήδη συνδεδεμένο, το κρατάμε χωρίς να ρωτήσουμε ξανά
    const same = old.location && locs.find(l => l.location === old.location);
    if (!same) { await db.ref(`gbp/${shop}`).update({ choices: locs.slice(0, 50), wantLink: !!st.link }); return back('pick'); }
    locs = [same];
  }

  try {
    const det = (await db.ref(`shop_details/${shop}`).get()).val() || {};
    await G.importLocation(db, shop, tok.access_token, { account: locs[0].account, location: locs[0].location, mode: 'fill', link: !!st.link, bookingUri: G.bookingUri(shop, det) });
  } catch (e) { console.error('[gbp-callback] import', e.message); return back('error'); }
  return back('done');
};
