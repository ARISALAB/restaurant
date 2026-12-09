// Καθημερινός συγχρονισμός με το Google Business Profile (για μαγαζιά με ενεργό «Αυτόματη ενημέρωση»).
// Αν ο ιδιοκτήτης αλλάξει ωράριο, τηλέφωνο ή διεύθυνση στη Google, αλλάζουν και στο TableReserve.
// Κανόνας: ενημερώνουμε ένα πεδίο μόνο αν στο TableReserve είναι ακόμα όπως το φέραμε την τελευταία φορά,
// δηλαδή αν ο ιδιοκτήτης δεν το άλλαξε ο ίδιος εδώ. Τις δικές του αλλαγές δεν τις πατάμε ποτέ.
const { getDb } = require('./_shared/firebase');
const G = require('./_shared/gbp');

exports.handler = async () => {
  if (!G.configured()) return { statusCode: 200, body: 'not configured' };
  const db = getDb();
  const all = (await db.ref('gbp').get()).val() || {};
  let checked = 0, changed = 0;
  for (const [shop, g] of Object.entries(all)) {
    if (!g || !g.rt || g.sync === false || !g.location) continue;
    if (checked >= 300) break;
    checked++;
    try {
      const { at } = await G.accessFor(db, shop);
      if (!at) continue;
      const loc = await G.getLocation(at, g.location);
      const info = (await db.ref(`shop_profile/${shop}/info`).get()).val() || {};
      const last = g.last || {};
      const upd = {};
      const address = G.addrLine(loc.storefrontAddress).slice(0, 120);
      const phone = G.phoneOf(loc);
      const week = G.weekFromGoogle(loc.regularHours);
      const wk = G.weekKey(week);
      if (address && address !== last.address && (info.address || '') === (last.address || '')) {
        upd[`shop_profile/${shop}/info/address`] = address; upd[`gbp/${shop}/last/address`] = address;
      }
      if (phone && phone !== last.phone && (info.phone || '') === (last.phone || '')) {
        upd[`shop_profile/${shop}/info/phone`] = phone; upd[`gbp/${shop}/last/phone`] = phone;
      }
      if (week && wk !== last.hoursKey && G.weekKey(info.hoursWeek) === (last.hoursKey || '')) {
        upd[`shop_profile/${shop}/info/hoursWeek`] = week;
        upd[`shop_profile/${shop}/info/hours`] = G.weekText(week, 'el');
        upd[`shop_profile/${shop}/info/hoursEn`] = G.weekText(week, 'en');
        upd[`gbp/${shop}/last/hoursKey`] = wk;
      }
      if (Object.keys(upd).length) {
        upd[`shop_profile/${shop}/info/updatedAt`] = Date.now();
        upd[`gbp/${shop}/syncedAt`] = Date.now();
        await db.ref().update(upd);
        changed++;
      }
    } catch (e) { console.warn('[gbp-sync]', shop, e.message); }
  }
  console.log(`[gbp-sync] checked ${checked}, changed ${changed}`);
  return { statusCode: 200, body: `checked ${checked}, changed ${changed}` };
};
