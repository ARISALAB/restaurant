// Σύνδεση με Google Business Profile: ο ιδιοκτήτης δίνει άδεια και τα στοιχεία του μαγαζιού του περνάνε μόνα τους.
//
// Μεταβλητές περιβάλλοντος (Netlify):
//   GBP_CLIENT_ID, GBP_CLIENT_SECRET  → OAuth client (Web) στο Google Cloud project με εγκεκριμένη πρόσβαση στο Business Profile API
//   GBP_SECRET                        → τυχαίο κείμενο 32+ χαρακτήρων (υπογραφή state, κρυπτογράφηση refresh token)
//
// Στη βάση (μόνο ο server διαβάζει/γράφει, δεν υπάρχει κανόνας για το gbp/):
//   gbp/<shop> = { rt (κρυπτογραφημένο), account, location, title, placeId, connectedAt, importedAt,
//                  sync:true|false, last:{ address, phone, hoursKey }, choices:[...], linkSet, linkError }

const crypto = require('crypto');

const SCOPE = 'https://www.googleapis.com/auth/business.manage';
const REDIRECT = 'https://tablereserve.gr/.netlify/functions/gbp-callback';
const CLD_CLOUD = 'djs1rbsbn', CLD_PRESET = 'tablereserve';
const WH_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const G_DAYS = { MONDAY: 'mon', TUESDAY: 'tue', WEDNESDAY: 'wed', THURSDAY: 'thu', FRIDAY: 'fri', SATURDAY: 'sat', SUNDAY: 'sun' };
// Ζώνη ώρας από τη χώρα (μόνο χώρες με μία ζώνη)
const COUNTRY_TZ = {
  GR: 'Europe/Athens', CY: 'Asia/Nicosia', DE: 'Europe/Berlin', AT: 'Europe/Vienna', CH: 'Europe/Zurich', FR: 'Europe/Paris',
  BE: 'Europe/Brussels', NL: 'Europe/Amsterdam', LU: 'Europe/Luxembourg', IT: 'Europe/Rome', MT: 'Europe/Malta', ES: 'Europe/Madrid',
  PT: 'Europe/Lisbon', TR: 'Europe/Istanbul', GB: 'Europe/London', IE: 'Europe/Dublin', BG: 'Europe/Sofia', RO: 'Europe/Bucharest',
  AL: 'Europe/Tirane', MK: 'Europe/Skopje', RS: 'Europe/Belgrade', HR: 'Europe/Zagreb', SI: 'Europe/Ljubljana', PL: 'Europe/Warsaw',
  CZ: 'Europe/Prague', HU: 'Europe/Budapest', SE: 'Europe/Stockholm', DK: 'Europe/Copenhagen', NO: 'Europe/Oslo', FI: 'Europe/Helsinki',
};

const configured = () => !!(process.env.GBP_CLIENT_ID && process.env.GBP_CLIENT_SECRET && process.env.GBP_SECRET);
const key = (purpose) => crypto.createHash('sha256').update(String(process.env.GBP_SECRET) + ':' + purpose).digest();

// ---------- state (υπογεγραμμένο, ισχύει 15 λεπτά) ----------
function makeState(o) {
  const body = Buffer.from(JSON.stringify({ ...o, t: Date.now(), n: crypto.randomBytes(6).toString('hex') })).toString('base64url');
  const sig = crypto.createHmac('sha256', key('state')).update(body).digest('base64url');
  return body + '.' + sig;
}
function readState(s) {
  const [body, sig] = String(s || '').split('.');
  if (!body || !sig) return null;
  const want = crypto.createHmac('sha256', key('state')).update(body).digest('base64url');
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  let o; try { o = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
  if (!o || !o.t || Date.now() - o.t > 15 * 60 * 1000) return null;
  return o;
}

// ---------- κρυπτογράφηση refresh token ----------
function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key('token'), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64url')).join('.');
}
function unseal(s) {
  try {
    const [iv, tag, enc] = String(s).split('.').map(x => Buffer.from(x, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', key('token'), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
  } catch { return null; }
}

// ---------- OAuth ----------
function authUrl(state) {
  const q = new URLSearchParams({
    client_id: process.env.GBP_CLIENT_ID, redirect_uri: REDIRECT, response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q.toString();
}
async function tokenRequest(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GBP_CLIENT_ID, client_secret: process.env.GBP_CLIENT_SECRET, ...params }).toString(),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('token_' + (d.error || r.status)); e.code = d.error; throw e; }
  return d;
}
const exchangeCode = (code) => tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: REDIRECT });
const refreshAccess = async (rt) => (await tokenRequest({ refresh_token: rt, grant_type: 'refresh_token' })).access_token;
async function revoke(token) {
  try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(token), { method: 'POST' }); } catch {}
}
// Πρόσβαση για ένα μαγαζί από το αποθηκευμένο refresh token
async function accessFor(db, shop) {
  const g = (await db.ref(`gbp/${shop}`).get()).val();
  const rt = g && g.rt && unseal(g.rt);
  if (!rt) return { g, at: null };
  try { return { g, at: await refreshAccess(rt) }; }
  catch (e) {
    if (e.code === 'invalid_grant') await db.ref(`gbp/${shop}`).update({ rt: null, revoked: Date.now(), sync: false });
    return { g, at: null };
  }
}

// ---------- Google APIs ----------
async function gapi(at, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('gapi_' + r.status + ' ' + ((d.error && d.error.message) || '')); e.status = r.status; e.body = d; throw e; }
  return d;
}
async function listLocations(at) {
  const out = [];
  let accounts = [];
  let pt = '';
  do {
    const d = await gapi(at, 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20' + (pt ? '&pageToken=' + pt : ''));
    accounts = accounts.concat(d.accounts || []); pt = d.nextPageToken || '';
  } while (pt && accounts.length < 60);
  for (const a of accounts) {
    let lpt = '';
    do {
      const d = await gapi(at, `https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?pageSize=100&readMask=name,title,storefrontAddress,metadata` + (lpt ? '&pageToken=' + lpt : ''));
      (d.locations || []).forEach(l => out.push({
        account: a.name, location: l.name, title: l.title || '',
        address: addrLine(l.storefrontAddress), placeId: (l.metadata && l.metadata.placeId) || '',
      }));
      lpt = d.nextPageToken || '';
    } while (lpt && out.length < 200);
    if (out.length >= 200) break;
  }
  return out;
}
const READ_MASK = 'name,title,phoneNumbers,storefrontAddress,websiteUri,regularHours,profile,latlng,metadata,openInfo';
const getLocation = (at, location) => gapi(at, `https://mybusinessbusinessinformation.googleapis.com/v1/${location}?readMask=${READ_MASK}`);
async function listMedia(at, account, location) {
  // v4: accounts/{a}/locations/{l}/media → μόνο οι φωτογραφίες που ανέβασε ο ίδιος ο ιδιοκτήτης
  const id = String(location).split('/').pop();
  try {
    const d = await gapi(at, `https://mybusiness.googleapis.com/v4/${account}/locations/${id}/media?pageSize=50`);
    return (d.mediaItems || []).filter(m => m.mediaFormat === 'PHOTO' && m.googleUrl);
  } catch (e) { console.warn('[gbp] media', e.message); return []; }
}
// Κουμπί «Κράτηση» στο προφίλ της Google (Place Actions API)
async function setBookingLink(at, location, uri) {
  const base = `https://mybusinessplaceactions.googleapis.com/v1/${location}/placeActionLinks`;
  const cur = await gapi(at, base).catch(() => ({}));
  const links = cur.placeActionLinks || [];
  const ours = links.find(l => String(l.uri || '').indexOf('tablereserve.gr') >= 0 && l.placeActionType === 'DINING_RESERVATION');
  if (ours) {
    if (ours.uri === uri) return 'exists';
    await gapi(at, `https://mybusinessplaceactions.googleapis.com/v1/${ours.name}?updateMask=uri`, { method: 'PATCH', body: JSON.stringify({ uri }) });
    return 'updated';
  }
  await gapi(at, base, { method: 'POST', body: JSON.stringify({ uri, placeActionType: 'DINING_RESERVATION', isPreferred: true }) });
  return 'created';
}

// ---------- μετατροπές ----------
function addrLine(a) {
  if (!a) return '';
  const street = (a.addressLines || []).filter(Boolean).join(', ');
  return [street, [a.postalCode, a.locality].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}
const pad = n => String(n).padStart(2, '0');
// Η Google δίνει λεπτά ακριβείας· το TableReserve δουλεύει ανά μισάωρο
function hm(t, roundUp) {
  let m = ((t && t.hours) || 0) * 60 + ((t && t.minutes) || 0);
  m = roundUp ? Math.ceil(m / 30) * 30 : Math.floor(m / 30) * 30;
  m = m % (24 * 60);
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}
function weekFromGoogle(regularHours) {
  const periods = (regularHours && regularHours.periods) || [];
  if (!periods.length) return null;
  const w = {}; WH_DAYS.forEach(d => w[d] = []);
  periods.forEach(p => {
    const d = G_DAYS[p.openDay]; if (!d) return;
    const o = hm(p.openTime, true), c = hm(p.closeTime, false);
    if (o === c && !(p.openTime && p.closeTime && (p.closeTime.hours === 24))) return;
    w[d].push({ o, c });
  });
  let open = 0;
  WH_DAYS.forEach(d => {
    w[d].sort((a, b) => a.o.localeCompare(b.o));
    w[d] = w[d].slice(0, 3);
    if (w[d].length) open++; else w[d] = 'closed';
  });
  return open ? w : null;
}
const WH_SHORT = { el: ['Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ', 'Κυρ'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };
// Ίδιο κείμενο με το admin (whText)
function weekText(w, lang) {
  const L = lang === 'en' ? 'en' : 'el';
  const k = d => w[d] === 'closed' ? 'closed' : w[d].map(r => r.o + '–' + r.c).join(', ');
  const parts = []; let i = 0;
  while (i < 7) {
    let j = i; while (j + 1 < 7 && k(WH_DAYS[j + 1]) === k(WH_DAYS[i])) j++;
    const days = i === j ? WH_SHORT[L][i] : WH_SHORT[L][i] + '–' + WH_SHORT[L][j];
    const v = k(WH_DAYS[i]);
    parts.push(days + ' ' + (v === 'closed' ? (L === 'en' ? 'closed' : 'κλειστά') : v));
    i = j + 1;
  }
  return parts.join(' · ');
}
const weekKey = w => w ? WH_DAYS.map(d => {
  const v = w[d]; if (!v || v === 'closed') return '-';
  return (Array.isArray(v) ? v : Object.values(v)).filter(r => r && r.o && r.c).map(r => r.o + r.c).join(',') || '-';
}).join('|') : '';
// Link κράτησης με την πηγή Google (ίδιο με το admin: tablereserve.gr/<όνομα>?src=google)
function bookingUri(shop, det) {
  const path = (det && det.slug) || (/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/.test(shop) ? shop.toLowerCase() : null);
  return path ? 'https://tablereserve.gr/' + path + '?src=google' : 'https://tablereserve.gr/?shop=' + encodeURIComponent(shop) + '&src=google';
}
function phoneOf(loc) {
  const p = loc.phoneNumbers && loc.phoneNumbers.primaryPhone;
  return p ? String(p).trim().slice(0, 20) : '';
}

// ---------- φωτογραφίες στο Cloudinary (από το link της Google) ----------
async function toCloudinary(url, shop, kind) {
  const u = String(url).replace(/=[swh]\d+[^/]*$/, '') + '=s1600';
  const body = new URLSearchParams({ file: u, upload_preset: CLD_PRESET, tags: ['tablereserve', shop, kind, 'google'].join(',') });
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLD_CLOUD}/image/upload`, { method: 'POST', body, signal: AbortSignal.timeout(6000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.secure_url) throw new Error('cloudinary ' + ((d.error && d.error.message) || r.status));
  return d.secure_url;
}

// ---------- εισαγωγή ----------
// mode 'fill': συμπληρώνει μόνο ό,τι λείπει (πρώτη σύνδεση)
// mode 'refresh': ενημερώνει διεύθυνση, τηλέφωνο και ωράριο από τη Google (κουμπί «Ενημέρωση τώρα»)
async function importLocation(db, shop, at, { account, location, mode = 'fill', link = false, bookingUri = '' }) {
  const loc = await getLocation(at, location);
  const [profSnap, detSnap] = await Promise.all([db.ref(`shop_profile/${shop}`).get(), db.ref(`shop_details/${shop}`).get()]);
  const prof = profSnap.val() || {}, info = prof.info || {}, det = detSnap.val() || {};
  const upd = {}, got = [];
  const put = (k, v) => { upd[`shop_profile/${shop}/info/${k}`] = v; };
  const force = mode === 'refresh';

  const address = addrLine(loc.storefrontAddress).slice(0, 120);
  const phone = phoneOf(loc);
  const week = weekFromGoogle(loc.regularHours);
  const desc = loc.profile && loc.profile.description ? String(loc.profile.description).slice(0, 600) : '';
  const country = loc.storefrontAddress && loc.storefrontAddress.regionCode;

  if (address && (force || !info.address)) { put('address', address); got.push('address'); }
  if (phone && (force || !info.phone)) { put('phone', phone); got.push('phone'); }
  if (week && (force || !info.hoursWeek)) {
    put('hoursWeek', week); put('hours', weekText(week, 'el')); put('hoursEn', weekText(week, 'en')); got.push('hours');
  }
  if (desc && !info.description) { put('description', desc); got.push('description'); }
  if (!info.tz && country && COUNTRY_TZ[country]) put('tz', COUNTRY_TZ[country]);
  if (Object.keys(upd).length) put('updatedAt', Date.now());
  if (loc.title && !det.displayName) { upd[`shop_details/${shop}/displayName`] = String(loc.title).slice(0, 80); got.push('name'); }

  // Στοιχεία για Reserve with Google: μόνο αν δεν τα έχει ήδη βάλει ο superadmin, χωρίς επαλήθευση
  const placeId = (loc.metadata && loc.metadata.placeId) || '';
  const g0 = det.google || {};
  if (placeId && !g0.placeId) {
    const a = loc.storefrontAddress || {};
    upd[`shop_details/${shop}/google`] = {
      placeId, street: (a.addressLines || [])[0] || '', postalCode: a.postalCode || '', city: a.locality || '', country: country || '',
      lat: loc.latlng && typeof loc.latlng.latitude === 'number' ? loc.latlng.latitude : null,
      lng: loc.latlng && typeof loc.latlng.longitude === 'number' ? loc.latlng.longitude : null,
      verified: false, source: 'gbp', updatedAt: Date.now(),
    };
    got.push('placeId');
  }

  // Φωτογραφίες: λογότυπο, εξώφυλλο και έως 6 στη γκαλερί, μόνο όσα λείπουν
  let photos = 0;
  const media = (!prof.logoPhoto || !prof.coverPhoto || !prof.gallery) ? await listMedia(at, account, location) : [];
  const cat = m => (m.locationAssociation && m.locationAssociation.category) || '';
  const used = new Set();
  const take = (cats) => { const m = media.find(x => cats.includes(cat(x)) && !used.has(x.name)); if (m) used.add(m.name); return m; };
  // Όλα τα ανεβάσματα παράλληλα, για να τελειώνει η εισαγωγή μέσα στο όριο χρόνου του Netlify
  const jobs = [];
  if (!prof.logoPhoto) { const m = take(['LOGO', 'PROFILE']); if (m) jobs.push({ key: `shop_profile/${shop}/logoPhoto`, url: m.googleUrl, kind: 'logo' }); }
  if (!prof.coverPhoto) { const m = take(['COVER']) || take(['EXTERIOR', 'INTERIOR', 'AT_WORK', 'ADDITIONAL']); if (m) jobs.push({ key: `shop_profile/${shop}/coverPhoto`, url: m.googleUrl, kind: 'cover' }); }
  if (!prof.gallery) {
    media.filter(x => !used.has(x.name) && ['FOOD_AND_DRINK', 'INTERIOR', 'EXTERIOR', 'MENU', 'AT_WORK', 'ADDITIONAL', 'TEAMS', 'COMMON_AREA', 'ROOMS'].includes(cat(x)))
      .slice(0, 6).forEach((m, i) => jobs.push({ key: `shop_profile/${shop}/gallery/${Date.now()}_g${i}`, url: m.googleUrl, kind: 'gallery' }));
  }
  const done = await Promise.allSettled(jobs.map(j => toCloudinary(j.url, shop, j.kind)));
  done.forEach((r, i) => {
    if (r.status !== 'fulfilled') { console.warn('[gbp] photo', jobs[i].kind, r.reason && r.reason.message); return; }
    upd[jobs[i].key] = jobs[i].kind === 'gallery' ? { data: r.value, name: '', uploadedAt: Date.now(), source: 'google' } : r.value;
    photos++;
  });
  if (photos) got.push('photos');

  // Κουμπί «Κράτηση» στη Google
  let linkResult = null, linkError = null;
  if (link && bookingUri) {
    try { linkResult = await setBookingLink(at, location, bookingUri); got.push('link'); upd[`shop_profile/${shop}/launch/g`] = Date.now(); }
    catch (e) { linkError = (e.body && e.body.error && e.body.error.status) || String(e.status || 'error'); console.warn('[gbp] link', e.message); }
  }

  upd[`gbp/${shop}/account`] = account;
  upd[`gbp/${shop}/location`] = location;
  upd[`gbp/${shop}/title`] = loc.title || '';
  upd[`gbp/${shop}/placeId`] = placeId || null;
  upd[`gbp/${shop}/importedAt`] = Date.now();
  upd[`gbp/${shop}/choices`] = null;
  upd[`gbp/${shop}/wantLink`] = null;
  upd[`gbp/${shop}/last`] = { address: address || null, phone: phone || null, hoursKey: weekKey(week) || null };
  upd[`gbp/${shop}/result`] = { got, photos, link: linkResult, linkError, at: Date.now() };
  if (linkResult) upd[`gbp/${shop}/linkSet`] = Date.now();
  await db.ref().update(upd);
  return { got, photos, link: linkResult, linkError, title: loc.title || '' };
}

module.exports = {
  configured, makeState, readState, seal, unseal, authUrl, exchangeCode, refreshAccess, revoke, accessFor,
  listLocations, getLocation, importLocation, bookingUri, weekFromGoogle, weekText, weekKey, addrLine, phoneOf,
};
