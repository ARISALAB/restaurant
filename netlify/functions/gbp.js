// Σύνδεση με Google Business Profile, από το admin του καταστήματος.
// POST /.netlify/functions/gbp   (Authorization: Bearer <Firebase ID token>)
//   { action:'status' }                    -> { configured, connected, title, sync, importedAt, linkSet, choices, result }
//   { action:'start', link:true|false }    -> { url }   (ο browser πηγαίνει στη Google για άδεια)
//   { action:'pick', location, link }      -> { ok, got, photos, link }   (όταν ο λογαριασμός έχει πολλά μαγαζιά)
//   { action:'refresh' }                   -> { ok, got }   (ξαναπαίρνει διεύθυνση, τηλέφωνο, ωράριο από τη Google)
//   { action:'link' }                      -> { ok, link }  (βάζει το κουμπί «Κράτηση» στη Google)
//   { action:'sync', on:true|false }       -> { ok }
//   { action:'disconnect' }                -> { ok }
const admin = require('firebase-admin');
const { getDb } = require('./_shared/firebase');
const { json, preflightOk } = require('./_shared/respond');
const { limited } = require('./_shared/ratelimit');
const G = require('./_shared/gbp');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflightOk();
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });

  const db = getDb();
  const h = event.headers.authorization || event.headers.Authorization || '';
  if (!h.startsWith('Bearer ')) return json(401, { error: 'no_token' });
  let caller;
  try { caller = await admin.auth().verifyIdToken(h.slice(7)); }
  catch { return json(401, { error: 'invalid_token' }); }
  const shop = (await db.ref(`users_to_shops/${caller.uid}`).get()).val();
  if (!shop) return json(404, { error: 'no_shop' });

  let b = {};
  try { b = JSON.parse(event.body || '{}'); } catch {}
  const action = String(b.action || 'status');

  if (action === 'status') {
    const g = (await db.ref(`gbp/${shop}`).get()).val() || {};
    return json(200, {
      configured: G.configured(), connected: !!g.rt, title: g.title || '', sync: g.sync !== false,
      importedAt: g.importedAt || null, linkSet: g.linkSet || null, revoked: !!g.revoked,
      choices: Array.isArray(g.choices) ? g.choices.map(c => ({ location: c.location, title: c.title, address: c.address })) : null,
      result: g.result || null, noLocations: !!g.noLocations,
    });
  }

  if (!G.configured()) return json(503, { error: 'not_configured' });
  if (await limited(db, event, 'gbp', { perIp: 30, global: 600, windowMs: 60 * 60 * 1000 })) return json(429, { error: 'rate_limited' });

  if (action === 'start') {
    const state = G.makeState({ shop, uid: caller.uid, link: b.link !== false });
    return json(200, { url: G.authUrl(state) });
  }

  if (action === 'disconnect') {
    const g = (await db.ref(`gbp/${shop}`).get()).val() || {};
    const rt = g.rt && G.unseal(g.rt);
    if (rt) await G.revoke(rt);
    await db.ref(`gbp/${shop}`).remove();
    return json(200, { ok: true });
  }

  if (action === 'sync') {
    const g = (await db.ref(`gbp/${shop}/rt`).get()).val();
    if (!g) return json(409, { error: 'not_connected' });
    await db.ref(`gbp/${shop}/sync`).set(!!b.on);
    return json(200, { ok: true });
  }

  const { g, at } = await G.accessFor(db, shop);
  if (!at) return json(409, { error: 'not_connected' });
  const det = (await db.ref(`shop_details/${shop}`).get()).val() || {};

  try {
    if (action === 'pick') {
      const choice = (Array.isArray(g.choices) ? g.choices : []).find(c => c.location === b.location);
      if (!choice) return json(400, { error: 'bad_location' });
      const r = await G.importLocation(db, shop, at, { account: choice.account, location: choice.location, mode: 'fill', link: typeof b.link === 'boolean' ? b.link : g.wantLink === true, bookingUri: G.bookingUri(shop, det) });
      return json(200, { ok: true, ...r });
    }
    if (!g.location) return json(409, { error: 'no_location' });
    if (action === 'refresh') {
      const r = await G.importLocation(db, shop, at, { account: g.account, location: g.location, mode: 'refresh', link: false });
      return json(200, { ok: true, ...r });
    }
    if (action === 'link') {
      const r = await G.importLocation(db, shop, at, { account: g.account, location: g.location, mode: 'fill', link: true, bookingUri: G.bookingUri(shop, det) });
      return json(200, { ok: true, link: r.link, linkError: r.linkError });
    }
  } catch (e) {
    console.error('[gbp]', action, e.message);
    return json(502, { error: 'google_error', status: e.status || null });
  }
  return json(400, { error: 'bad_action' });
};

