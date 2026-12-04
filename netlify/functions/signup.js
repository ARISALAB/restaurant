const { validTz, TZ } = require('./_shared/time');
const { normLang } = require('./_shared/i18n');
const admin = require('firebase-admin');
const { getDb } = require('./_shared/firebase');
const { claimInitial } = require('./_shared/slugs');
const { json, preflightOk } = require('./_shared/respond');
const { slugify, notifyOwner, sendVerificationEmail, ADMIN_URL } = require('./_shared/signup');
const { VERIFY_DAYS_MS } = require('./_shared/verify');
const { sendWelcome } = require('./_shared/welcome');
const { termsFields, logTerms } = require('./_shared/terms');
const { limited } = require('./_shared/ratelimit');
const { isDisposable, turnstileOk } = require('./_shared/guard');
// Όριο εγγραφών: 3 ανά IP την ώρα και 30 συνολικά την ώρα (σταματάει αυτόματα scripts)
const SIGNUP_LIMIT = { perIp: 3, global: 30, windowMs: 60 * 60 * 1000 };
const TRIAL_MS = 14 * 24 * 60 * 60 * 1000;


exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflightOk();
  if (event.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'bad_json' }); }

  // Παγίδα για bots: κρυφό πεδίο που οι άνθρωποι δεν βλέπουν
  if (b.website) return json(200, { ok: true });

  const shopName = String(b.shopName || '').replace(/[<>]/g, '').trim();
  const email    = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  const phone    = String(b.phone || '').trim().slice(0, 30);
  const type     = String(b.type || '').trim().slice(0, 40);
  const plan     = String(b.plan || '').trim().slice(0, 60);
  const lang     = normLang(b.lang);   // γλώσσα της σελίδας εγγραφής: el, en, de, fr, it, es, tr, pt
  const tz       = validTz(b.tz) ? b.tz : TZ;   // ζώνη ώρας από τον browser του ιδιοκτήτη

  if (!shopName || !email || !password)       return json(400, { error: 'missing_fields' });
  if (shopName.length > 80)                    return json(400, { error: 'name_too_long' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'invalid_email' });
  if (/@tablereserve\.gr$/i.test(email))       return json(400, { error: "invalid_email" });
  if (password.length < 8)                     return json(400, { error: 'weak_password' });
  if (isDisposable(email))                     return json(400, { error: 'disposable_email' });

  const db = getDb();
  if (await limited(db, event, 'signup', SIGNUP_LIMIT)) return json(429, { error: 'rate_limited' });
  if (!(await turnstileOk(b.cfToken, event)))  return json(400, { error: 'captcha_failed' });

  // Μοναδικό ID καταστήματος από το όνομα
  const base = slugify(shopName);
  let shopId = null;
  for (let i = 1; i <= 50; i++) {
    const candidate = i === 1 ? base : `${base}_${i}`;
    if (!(await db.ref(`shop_details/${candidate}`).get()).exists()) { shopId = candidate; break; }
  }
  if (!shopId) return json(409, { error: 'shop_exists' });

  // Λογαριασμός
  let user;
  try {
    user = await admin.auth().createUser({ email, password, displayName: shopName, emailVerified: false });
  } catch (e) {
    if (e.code === 'auth/email-already-exists') return json(409, { error: 'email_in_use' });
    if (e.code === 'auth/invalid-email')        return json(400, { error: 'invalid_email' });
    if (e.code === 'auth/invalid-password')     return json(400, { error: 'weak_password' });
    console.error('createUser failed', e);
    return json(500, { error: 'create_user_failed' });
  }

  // Εγγραφή στη βάση. Το κατάστημα ενεργοποιείται αμέσως: ο ιδιοκτήτης μπαίνει κατευθείαν στο admin
  // και αποδέχεται τους όρους εκεί (accept-terms). Το email επιβεβαιώνεται παράλληλα· αν δεν
  // επιβεβαιωθεί μέσα σε 7 ημέρες, οι online κρατήσεις μπαίνουν σε παύση (βλ. _shared/verify.js).
  const now = Date.now();
  const terms = b.acceptTerms === true ? termsFields(event, user.uid, 'signup', now) : {};
  try {
    await db.ref().update({
      [`users_to_shops/${user.uid}`]: shopId,
      [`shop_details/${shopId}`]: {
        displayName: shopName, email, status: 'active', source: 'signup',
        createdAt: now, activatedAt: now, lang, phone, type, plan,
        paidUntil: now + TRIAL_MS, billingStatus: 'trial',
        verifyBy: now + VERIFY_DAYS_MS,
        ...terms
      },
      [`shop_profile/${shopId}/info/notificationEmail`]: email,
      [`shop_profile/${shopId}/info/tz`]: tz,
      [`signup_meta/${user.uid}/lastVerifySent`]: now
    });
  } catch (e) {
    console.error('db write failed, rolling back', e);
    await admin.auth().deleteUser(user.uid).catch(() => {});
    return json(500, { error: 'db_write_failed' });
  }

  if (terms.termsVersion) await logTerms(db, shopId, terms).catch(e => console.error('terms log failed', e));

  // Δημόσιο όνομα για το link (tablereserve.gr/<slug>)
  const slug = await claimInitial(db, shopId, shopName);

  try {
    const link = await admin.auth().generateEmailVerificationLink(email, { url: ADMIN_URL });
    await sendVerificationEmail({ to: email, shopName, link, lang });
  } catch (e) { console.error('verification email failed', e); }
  try { await notifyOwner({ shopId, shopName, email, phone, type, plan, status: 'ενεργό, εγγραφή με email (σε αναμονή επιβεβαίωσης email)' }); }
  catch (e) { console.error('owner notify failed', e); }

  // Email καλωσορίσματος με τα 3 βήματα και το βίντεο οδηγιών, στη γλώσσα της εγγραφής
  await sendWelcome(db, shopId);

  // Token για αυτόματη σύνδεση στη σελίδα εγγραφής, ώστε να μπει κατευθείαν στο admin του μαγαζιού
  let loginToken = null;
  try { loginToken = await admin.auth().createCustomToken(user.uid); }
  catch (e) { console.error('custom token failed', e); }

  return json(200, { ok: true, shopId, slug, loginToken });
};
