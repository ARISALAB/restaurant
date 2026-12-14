// Προβολή των email μιας κράτησης για τη σελίδα επίδειξης και τα προσχέδια. Δεν αποθηκεύει τίποτα και δεν στέλνει τίποτα.
// POST /.netlify/functions/demo-preview
//   { shop, date, time, guests, name, phone, email, location, occasion, comments, lang }
// ->  200 { ok:true, customer:{subject,html}, shop:{subject,html} }   |   4xx { error }
const { getDb } = require('./_shared/firebase');
const { json, preflightOk } = require('./_shared/respond');
const { googleCalendarUrl } = require('./_shared/calendar');
const { shopTz, fmtTime } = require('./_shared/time');
const { normLang } = require('./_shared/i18n');
const { buildCustomerEmail } = require('./notify-customer');
const { buildShopNewEmail } = require('./notify');

// Καταστήματα επίδειξης, με το καθαρό τους όνομα (slug). Το εσωτερικό ID βρίσκεται από τη βάση.
const DEMO_SLUGS = ['test-restaurant'];

async function isDemoShop(db, shop) {
  if (DEMO_SLUGS.includes(shop)) return true;
  const owners = await Promise.all(DEMO_SLUGS.map(s => db.ref(`slugs/${s}`).get().then(x => x.val()).catch(() => null)));
  return owners.some(o => o && o.shop === shop);
}

const str = (v, max) => (typeof v === 'string' ? v.trim() : '').slice(0, max);

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflightOk();
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });
  try {
    const b = JSON.parse(event.body || '{}');
    const shop = str(b.shop, 60);
    if (!/^[A-Za-z0-9_-]{1,60}$/.test(shop)) return json(400, { error: 'bad_request' });
    const db = getDb();
    // Σελίδα επίδειξης ή προσχέδιο (προεπισκόπηση για τον ιδιοκτήτη πριν την ενεργοποίηση)
    const isDraft = (await db.ref(`shop_details/${shop}/status`).get()).val() === 'draft';
    if (!isDraft && !(await isDemoShop(db, shop))) return json(403, { error: 'not_demo' });
    const date = str(b.date, 10), time = str(b.time, 5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return json(400, { error: 'bad_request' });
    const lang = normLang(b.lang);
    const booking = {
      date, time,
      guests: Math.max(1, Math.min(50, parseInt(b.guests, 10) || 2)),
      name: str(b.name, 100), phone: str(b.phone, 40), email: str(b.email, 120),
      location: str(b.location, 60), occasion: str(b.occasion, 200), comments: str(b.comments, 1000),
    };

    const [details, address, tz] = await Promise.all([
      db.ref(`shop_details/${shop}`).get().then(x => x.val() || {}),
      db.ref(`shop_profile/${shop}/info/address`).get().then(x => x.val() || ''),
      shopTz(db, shop),
    ]);
    const shopName = details.displayName || shop;

    const customer = buildCustomerEmail({
      booking: { ...booking, time: fmtTime(booking.time, tz) }, shopName, lang,
      gcalUrl: googleCalendarUrl({ b: booking, shopName, address, lang, tz }),
      appleUrl: '#', cancelUrl: '#',
      walletUrl: process.env.GOOGLE_WALLET_ISSUER_ID ? '#' : null,
    });
    // Στο demo ο επισκέπτης είναι ο «ιδιοκτήτης», οπότε και το email του καταστήματος στη δική του γλώσσα
    const shopMail = buildShopNewEmail({ booking: { ...booking, time: fmtTime(booking.time, tz) }, shopName, lang });

    return json(200, { ok: true, customer, shop: shopMail });
  } catch (err) {
    console.error('[demo-preview] error:', err);
    return json(500, { error: 'server_error' });
  }
};
