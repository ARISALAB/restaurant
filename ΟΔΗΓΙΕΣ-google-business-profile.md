# Σύνδεση με Google Business Profile: στήσιμο και έγκριση από τη Google

Ο ιδιοκτήτης πατάει «Σύνδεση με Google», δίνει άδεια, και περνάνε μόνα τους στο TableReserve η διεύθυνση, το τηλέφωνο, το ωράριο, η περιγραφή, το λογότυπο, το εξώφυλλο, έως 6 φωτογραφίες και το Place ID. Αν το επιλέξει, μπαίνει και το κουμπί «Κράτηση» στο Google Maps. Κάθε μέρα το ωράριο, το τηλέφωνο και η διεύθυνση συγχρονίζονται με το Google, εκτός αν ο ιδιοκτήτης τα έχει αλλάξει ο ίδιος στο TableReserve.

Χρησιμοποιούμε το Google Cloud project **ar-akron-reviews**, γιατί εκεί η Google έχει ήδη εγκρίνει την πρόσβαση στο Business Profile API (Οκτώβριος 2026). Τα API του Business Profile είναι δωρεάν και δεν χρειάζονται λογαριασμό χρέωσης.

---

## Μέρος Α: Στήσιμο (περίπου 15 λεπτά)

### 1. Ενεργοποίηση των API
console.cloud.google.com → project **ar-akron-reviews** → APIs & Services → Library. Βεβαιώσου ότι είναι **Enabled** τα:
- My Business Account Management API
- My Business Business Information API
- My Business Place Actions API
- Google My Business API (χρειάζεται για τις φωτογραφίες)

Τα δύο πρώτα πιθανότατα είναι ήδη ενεργά από τις Κριτικές.

### 2. Οθόνη συναίνεσης (Google Auth Platform → Branding)
- **App name:** TableReserve
- **User support email:** info@tablereserve.gr (ή το ar.akron.services@gmail.com)
- **App logo:** το λογότυπο του TableReserve, 120×120
- **App home page:** https://tablereserve.gr
- **Privacy policy:** https://tablereserve.gr/privacy
- **Terms of service:** https://tablereserve.gr/terms
- **Authorized domains:** tablereserve.gr (και arakronservices.gr, αν το χρησιμοποιούν ακόμα οι Κριτικές)
- **Developer contact:** το email σου

Το widget των Κριτικών δεν επηρεάζεται από το νέο όνομα, γιατί συνδέεται μόνο ο δικός σου λογαριασμός.

### 3. Άδεια (Data Access → Add or remove scopes)
Πρόσθεσε το `https://www.googleapis.com/auth/business.manage`.

### 4. Test users (Audience)
Μέχρι να έρθει η έγκριση, την εφαρμογή μπορούν να τη χρησιμοποιούν μόνο έως 100 test users. Πρόσθεσε:
- ar.akron.services@gmail.com
- τον λογαριασμό Google που διαχειρίζεται το Plaki Meze
- όποιον ιδιοκτήτη θέλεις να το δοκιμάσει νωρίτερα

### 5. OAuth client (Clients → Create client)
- **Type:** Web application
- **Name:** TableReserve web
- **Authorized redirect URIs:** `https://tablereserve.gr/.netlify/functions/gbp-callback`

Κράτα το **Client ID** και το **Client secret**.

### 6. Μεταβλητές στο Netlify
Site **tablereserve.gr** → Site configuration → Environment variables:
- `GBP_CLIENT_ID` = το Client ID
- `GBP_CLIENT_SECRET` = το Client secret
- `GBP_SECRET` = τυχαίο κείμενο 40 χαρακτήρων. Βγάζεις ένα στο Git Bash με `openssl rand -base64 30`. **Μην το αλλάξεις μετά**, γιατί θα χαθούν οι συνδέσεις που ήδη υπάρχουν.

Μετά: Deploys → Trigger deploy → Deploy site. Μέχρι να μπουν οι μεταβλητές, η κάρτα «Συμπλήρωση από το Google» δεν εμφανίζεται πουθενά. Γι' αυτό η αναβάθμιση μπορεί να ανέβει από τώρα χωρίς κίνδυνο.

---

## Μέρος Β: Δοκιμή
1. Μπες στο admin ενός δοκιμαστικού μαγαζιού, με τον ίδιο λογαριασμό Google που είναι test user και διαχειρίζεται ένα προφίλ.
2. Προφίλ → «Σύνδεση με Google». Θα δεις «Η Google δεν έχει επαληθεύσει αυτή την εφαρμογή». Πάτα **Για προχωρημένους → Μετάβαση στο TableReserve**. Η προειδοποίηση φεύγει μετά την έγκριση.
3. Μετά την αποδοχή γυρνάς στο Προφίλ με πράσινο μήνυμα για ό,τι πέρασε.
4. Έλεγξε στο Google Maps ότι εμφανίζεται το κουμπί «Κράτηση». Μπορεί να αργήσει έως μερικές ώρες.
5. **Μη δοκιμάσεις «Αποσύνδεση» στο Plaki Meze αν δεν θέλεις να φύγει η σύνδεση.** Τα στοιχεία μένουν, σταματάει μόνο ο συγχρονισμός.

---

## Μέρος Γ: Αίτηση έγκρισης (Verification)
Google Auth Platform → **Verification Center** → **Prepare for verification**. Τα κείμενα μπαίνουν στα αγγλικά.

### Scope justification (για το business.manage)
> TableReserve is a table reservation platform for restaurants. When a restaurant owner clicks "Connect with Google" in the TableReserve admin, we use the business.manage scope to (1) read the business details of the location they choose (name, address, phone number, website, regular opening hours, description, owner-uploaded photos and Place ID) and copy them into their TableReserve booking page, so they don't have to type them again; (2) only if the owner ticks the option, create a "DINING_RESERVATION" place action link on that location that points to their TableReserve booking page, so guests can book from Google Maps; and (3) once a day, re-read the opening hours, phone number and address so that changes the owner makes on Google also appear on their booking page. We do not modify any other part of the profile, we do not read or reply to reviews, we do not access insights, and we never use the data for advertising. The owner can disconnect at any time from the admin, which revokes the token. No narrower scope gives access to the Business Information and Place Actions APIs.

### Demo video (YouTube, Unlisted, 2–3 λεπτά, οθόνη υπολογιστή, χωρίς ήχο είναι εντάξει)
Η Google θέλει να δει **ολόκληρη τη ροή** και τη **διεύθυνση της σελίδας** στη μπάρα του browser.
1. (0:00) Άνοιξε το tablereserve.gr/admin συνδεδεμένος σε ένα δοκιμαστικό μαγαζί, με κενό ωράριο και χωρίς φωτογραφίες.
2. (0:15) Γύρνα τη γλώσσα του admin στα **English**, πήγαινε στο **Profile** και δείξε την κάρτα «Fill in from Google».
3. (0:25) Δείξε το τικ «Also add the Book button» και πάτα **Connect with Google**.
4. (0:35) Στην οθόνη της Google, φρόντισε να φαίνεται καθαρά το **όνομα TableReserve**, το **client ID στη διεύθυνση** (ανέβασε λίγο το zoom στη μπάρα) και η άδεια «See, edit, create and delete your Google business listings». Πάτα Continue.
5. (1:00) Επιστροφή στο admin: δείξε το πράσινο μήνυμα και μετά, με scroll, τη διεύθυνση, το τηλέφωνο, το ωράριο και τις φωτογραφίες που συμπληρώθηκαν.
6. (1:30) Δείξε την προεπισκόπηση με το κινητό.
7. (1:45) Άνοιξε το προφίλ του μαγαζιού στο Google Maps και δείξε το κουμπί «Κράτηση» (Reserve a table) που οδηγεί στο tablereserve.gr.
8. (2:05) Πίσω στο admin: δείξε τον διακόπτη «Automatic updates» και πάτα **Disconnect**, για να φανεί ότι ο χρήστης μπορεί να ανακαλέσει την άδεια.
9. (2:20) Άνοιξε το tablereserve.gr/privacy και δείξε την ενότητα «Connecting a Google Business Profile».

### Τι να περιμένεις
- Η Google μπορεί να ζητήσει επαλήθευση του tablereserve.gr στο Search Console. Το έχεις ήδη ως Domain property από τον Οκτώβριο.
- Συνήθως απαντούν μέσα σε 3–5 εργάσιμες, αλλά μπορεί να πάρει και μερικές εβδομάδες. Αν στείλουν ερωτήσεις με email, απάντα στο ίδιο thread.
- Μέχρι την έγκριση, όσοι δεν είναι test users βλέπουν «Η πρόσβαση αποκλείστηκε» αν πατήσουν το κουμπί. Γι' αυτό τις μεταβλητές του Netlify βάλε τες **μετά** την έγκριση, εκτός αν θέλεις να δοκιμάσεις πρώτα εσύ. Σε αυτή την περίπτωση, σβήσε προσωρινά το `GBP_CLIENT_ID` όταν τελειώσεις τη δοκιμή, για να κρυφτεί η κάρτα.

---

## Πού είναι ο κώδικας
- `netlify/functions/_shared/gbp.js`: OAuth, κλήσεις στα API της Google, μετατροπή ωραρίου, εισαγωγή, φωτογραφίες στο Cloudinary
- `netlify/functions/gbp.js`: ενέργειες από το admin (status, start, pick, refresh, link, sync, disconnect)
- `netlify/functions/gbp-callback.js`: επιστροφή από την οθόνη άδειας της Google
- `netlify/functions/gbp-sync.js`: καθημερινός συγχρονισμός (`@daily` στο netlify.toml)
- Στη βάση: `gbp/<shop>`. Δεν υπάρχει κανόνας στο database.rules.json, άρα το διαβάζει μόνο ο server. Το refresh token είναι κρυπτογραφημένο με το `GBP_SECRET`.
- Το Place ID μπαίνει και στο `shop_details/<id>/google` με `verified: false`, μόνο αν δεν το έχεις βάλει ήδη στο superadmin. Εσύ απλώς το επαληθεύεις.
