// Επιβεβαίωση email χωρίς εμπόδιο: ο ιδιοκτήτης δουλεύει αμέσως, αλλά αν δεν επιβεβαιώσει
// μέσα σε 7 ημέρες (shop_details/<id>/verifyBy), οι online κρατήσεις μπαίνουν σε παύση.
// Οι εγγραφές με Google δεν έχουν verifyBy (το email το έχει ήδη επιβεβαιώσει η Google).
const admin = require('firebase-admin');

const VERIFY_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// true = να μη γίνει δεκτή κράτηση
async function emailGateBlocked(db, shop, details, now = Date.now()) {
  if (!details || !details.verifyBy || details.emailVerified || now <= details.verifyBy) return false;
  try {
    const user = await admin.auth().getUserByEmail(details.email);
    if (user.emailVerified) {
      await db.ref(`shop_details/${shop}/emailVerified`).set(true).catch(() => {});
      return false;
    }
  } catch (e) {
    console.error('email gate lookup failed', shop, e.code || e.message);
    return false;   // αν δεν μπορούμε να ελέγξουμε, δεν κόβουμε κρατήσεις
  }
  return true;
}

module.exports = { VERIFY_DAYS_MS, emailGateBlocked };
