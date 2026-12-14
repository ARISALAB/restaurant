// Δύο υπενθυμίσεις, μία φορά η καθεμία, στη γλώσσα της εγγραφής. Τρέχει κάθε ώρα (netlify.toml).
// 1. 48 ώρες μετά την εγγραφή: αν λείπει ωράριο ή φωτογραφίες (σημάδι setupNudgeSentAt).
// 2. 4η ημέρα: αν το μαγαζί έχει στηθεί, δεν έχει έρθει ακόμα καμία κράτηση από πελάτη και ο ιδιοκτήτης δεν έχει τσεκάρει
//    κανένα από τα βήματα «Πώς θα έρθουν οι πρώτες κρατήσεις» (σημάδι launchNudgeSentAt).
const { Resend } = require('resend');
const { getDb } = require('./_shared/firebase');
const { googleBox } = require('./_shared/google-box');

const resend = new Resend(process.env.RESEND_API_KEY);
const REPLY_TO = process.env.SIGNUP_NOTIFY_EMAIL || 'info@tablereserve.gr';
const SETUP_URL = 'https://tablereserve.gr/admin?tab=profile';
const VIDEO_URL = 'https://youtu.be/meDa6bSU_U4';
const HOUR = 60 * 60 * 1000;
const AFTER = 48 * HOUR;          // πότε στέλνουμε
const UNTIL = 7 * 24 * HOUR;      // μετά από μία εβδομάδα δεν στέλνουμε πια (π.χ. παλιά καταστήματα)
const LAUNCH_AFTER = 4 * 24 * HOUR;
const LAUNCH_UNTIL = 10 * 24 * HOUR;

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const T = {
  el: { from: 'Άρης Αλαμπουρινός', subject: s => `Το κατάστημα «${s}» είναι σχεδόν έτοιμο`, hi: 'Γεια σας,',
    intro: s => `το κατάστημα «${s}» έχει ήδη σελίδα κρατήσεων. Λείπουν μόνο αυτά, για να βλέπουν οι πελάτες σας πότε είστε ανοιχτά και πώς είναι το μαγαζί:`,
    hours: 'Ωράριο: ποιες μέρες και ώρες δέχεστε κρατήσεις', photos: 'Φωτογραφίες: λογότυπο και μία φωτογραφία εξωφύλλου',
    btn: 'Ολοκλήρωση σε 5 λεπτά', video: 'Δείτε πώς γίνεται (βίντεο 4 λεπτών)', help: 'Αν κάτι δεν είναι σαφές, απαντήστε σε αυτό το email. Το διαβάζω εγώ.', sign: 'Άρης Αλαμπουρινός' },
  en: { from: 'Aris Alampourinos', subject: s => `${s} is almost ready`, hi: 'Hi,',
    intro: s => `${s} already has a booking page. Just these are missing, so your guests can see when you're open and what your place looks like:`,
    hours: 'Opening hours: the days and times you take bookings', photos: 'Photos: your logo and one cover photo',
    btn: 'Finish in 5 minutes', video: 'See how it\'s done (4-minute video)', help: 'If anything is unclear, just reply to this email. I read every reply myself.', sign: 'Aris Alampourinos' },
  de: { from: 'Aris Alampourinos', subject: s => `${s} ist fast fertig`, hi: 'Hallo,',
    intro: s => `${s} hat bereits eine Reservierungsseite. Es fehlt nur noch das hier, damit Ihre Gäste sehen, wann Sie geöffnet haben und wie Ihr Lokal aussieht:`,
    hours: 'Öffnungszeiten: an welchen Tagen und zu welchen Zeiten Sie Reservierungen annehmen', photos: 'Fotos: Ihr Logo und ein Titelbild',
    btn: 'In 5 Minuten fertigstellen', video: 'So geht es (4-Minuten-Video)', help: 'Wenn etwas unklar ist, antworten Sie einfach auf diese E-Mail. Ich lese jede Antwort selbst.', sign: 'Aris Alampourinos' },
  fr: { from: 'Aris Alampourinos', subject: s => `${s} est presque prêt`, hi: 'Bonjour,',
    intro: s => `${s} a déjà une page de réservation. Il ne manque que ceci, pour que vos clients voient quand vous êtes ouvert et à quoi ressemble votre établissement :`,
    hours: 'Horaires : les jours et heures où vous acceptez des réservations', photos: 'Photos : votre logo et une photo de couverture',
    btn: 'Terminer en 5 minutes', video: 'Voir comment faire (vidéo de 4 minutes)', help: "Si quelque chose n'est pas clair, répondez simplement à cet e-mail. Je lis chaque réponse moi-même.", sign: 'Aris Alampourinos' },
  it: { from: 'Aris Alampourinos', subject: s => `${s} è quasi pronto`, hi: 'Ciao,',
    intro: s => `${s} ha già una pagina di prenotazione. Manca solo questo, perché i tuoi clienti vedano quando sei aperto e com'è il locale:`,
    hours: 'Orari: i giorni e le ore in cui accetti prenotazioni', photos: 'Foto: il logo e una foto di copertina',
    btn: 'Completa in 5 minuti', video: 'Guarda come si fa (video di 4 minuti)', help: "Se qualcosa non è chiaro, rispondi a quest'email. Leggo io ogni risposta.", sign: 'Aris Alampourinos' },
  es: { from: 'Aris Alampourinos', subject: s => `${s} está casi listo`, hi: 'Hola,',
    intro: s => `${s} ya tiene página de reservas. Solo falta esto, para que tus clientes vean cuándo abres y cómo es tu local:`,
    hours: 'Horario: los días y horas en que aceptas reservas', photos: 'Fotos: tu logo y una foto de portada',
    btn: 'Terminar en 5 minutos', video: 'Mira cómo se hace (vídeo de 4 minutos)', help: 'Si algo no está claro, responde a este email. Leo cada respuesta yo mismo.', sign: 'Aris Alampourinos' },
  pt: { from: 'Aris Alampourinos', subject: s => `${s} está quase pronto`, hi: 'Olá,',
    intro: s => `${s} já tem página de reservas. Só falta isto, para os seus clientes verem quando está aberto e como é o espaço:`,
    hours: 'Horário: os dias e horas em que aceita reservas', photos: 'Fotos: o seu logótipo e uma foto de capa',
    btn: 'Terminar em 5 minutos', video: 'Veja como se faz (vídeo de 4 minutos)', help: 'Se algo não estiver claro, responda a este email. Leio todas as respostas.', sign: 'Aris Alampourinos' },
  tr: { from: 'Aris Alampourinos', subject: s => `${s} neredeyse hazır`, hi: 'Merhaba,',
    intro: s => `${s} için rezervasyon sayfası zaten hazır. Müşterilerinizin ne zaman açık olduğunuzu ve mekânınızı görebilmesi için sadece şunlar eksik:`,
    hours: 'Çalışma saatleri: rezervasyon aldığınız günler ve saatler', photos: 'Fotoğraflar: logonuz ve bir kapak fotoğrafı',
    btn: '5 dakikada tamamlayın', video: 'Nasıl yapıldığını izleyin (4 dakikalık video)', help: 'Anlaşılmayan bir şey olursa bu e-postayı yanıtlayın. Her yanıtı kendim okuyorum.', sign: 'Aris Alampourinos' },
};

function buildNudge({ shopName, lang, missing, google = true }) {
  const t = T[lang] || T.el;
  const items = missing.map(k => `<li style="margin:0 0 8px;">${esc(t[k])}</li>`).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="padding:22px 32px;border-bottom:3px solid #2563eb;font-size:20px;font-weight:700;color:#0f172a;">Table<span style="color:#2563eb;">Reserve</span></div>
    <div style="padding:28px 32px 8px;">
      <p style="margin:0 0 6px;font-size:15px;color:#0f172a;">${esc(t.hi)}</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${esc(t.intro(shopName))}</p>
      <ul style="margin:0 0 22px;padding-left:20px;font-size:15px;line-height:1.5;color:#0f172a;">${items}</ul>
      ${google ? googleBox(T[lang] ? lang : 'el', 'nudge') : ''}
      <p style="margin:0 0 18px;"><a href="${SETUP_URL}" style="display:inline-block;background:#2563eb;color:#fff;padding:13px 26px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:700;">${esc(t.btn)} →</a></p>
      <p style="margin:0 0 22px;font-size:14px;"><a href="${VIDEO_URL}" style="color:#2563eb;font-weight:700;text-decoration:none;">${esc(t.video)} →</a></p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">${esc(t.help)}</p>
      <p style="margin:0 0 28px;font-size:14px;color:#0f172a;font-weight:700;">${esc(t.sign)}<br><span style="font-weight:400;color:#64748b;">TableReserve</span></p>
    </div>
  </div>
</body></html>`;
  return { from: `${t.from} <noreply@tablereserve.gr>`, subject: t.subject(shopName), html };
}


const L = {
  el: { subject: s => `Η σελίδα του καταστήματος «${s}» είναι έτοιμη. Οι πελάτες τη βρίσκουν;`, hi: 'Γεια σας,',
    intro: 'η σελίδα κρατήσεών σας είναι online, αλλά δεν έχει έρθει ακόμα κράτηση από πελάτη. Συνήθως ο λόγος είναι απλός: οι πελάτες δεν ξέρουν ότι υπάρχει. Βάλτε το link σε αυτά τα 3 σημεία:',
    g: 'Google Maps: Google Business Profile → Επεξεργασία προφίλ → Κρατήσεις. Από εδώ έρχονται οι περισσότερες κρατήσεις.',
    ig: 'Instagram: Επεξεργασία προφίλ → Σύνδεσμοι → Προσθήκη εξωτερικού συνδέσμου.',
    fb: 'Facebook: στη σελίδα σας, Προσθήκη κουμπιού → Κράτηση.',
    linkLbl: 'Το link σας:', btn: 'Ανοίξτε τη λίστα στο admin', help: 'Αν θέλετε βοήθεια σε κάποιο βήμα, απαντήστε σε αυτό το email.' },
  en: { subject: s => `${s}'s booking page is ready. Can guests find it?`, hi: 'Hi,',
    intro: "your booking page is online, but no guest booking has come in yet. Usually the reason is simple: guests don't know it exists. Put your link in these 3 places:",
    g: 'Google Maps: Google Business Profile → Edit profile → Bookings. Most bookings come from here.',
    ig: 'Instagram: Edit profile → Links → Add external link.',
    fb: 'Facebook: on your page, Add button → Book now.',
    linkLbl: 'Your link:', btn: 'Open the checklist in your dashboard', help: 'If you need help with any step, just reply to this email.' },
  de: { subject: s => `Die Reservierungsseite von ${s} ist fertig. Finden Gäste sie?`, hi: 'Hallo,',
    intro: 'Ihre Reservierungsseite ist online, aber es ist noch keine Gästereservierung eingegangen. Meist ist der Grund einfach: Die Gäste wissen nicht, dass es sie gibt. Setzen Sie Ihren Link an diese 3 Stellen:',
    g: 'Google Maps: Google Unternehmensprofil → Profil bearbeiten → Buchungen. Von hier kommen die meisten Reservierungen.',
    ig: 'Instagram: Profil bearbeiten → Links → Externen Link hinzufügen.',
    fb: 'Facebook: auf Ihrer Seite Button hinzufügen → Jetzt buchen.',
    linkLbl: 'Ihr Link:', btn: 'Checkliste im Dashboard öffnen', help: 'Wenn Sie bei einem Schritt Hilfe brauchen, antworten Sie einfach auf diese E-Mail.' },
  fr: { subject: s => `La page de réservation de ${s} est prête. Vos clients la trouvent-ils ?`, hi: 'Bonjour,',
    intro: "votre page de réservation est en ligne, mais aucune réservation client n'est encore arrivée. La raison est souvent simple : vos clients ne savent pas qu'elle existe. Placez votre lien à ces 3 endroits :",
    g: "Google Maps : fiche Google Business Profile → Modifier le profil → Réservations. C'est d'ici que viennent la plupart des réservations.",
    ig: 'Instagram : Modifier le profil → Liens → Ajouter un lien externe.',
    fb: 'Facebook : sur votre page, Ajouter un bouton → Réserver.',
    linkLbl: 'Votre lien :', btn: 'Ouvrir la liste dans votre tableau de bord', help: "Si vous avez besoin d'aide pour une étape, répondez simplement à cet e-mail." },
  it: { subject: s => `La pagina di prenotazione di ${s} è pronta. I clienti la trovano?`, hi: 'Ciao,',
    intro: 'la tua pagina di prenotazione è online, ma non è ancora arrivata nessuna prenotazione da un cliente. Di solito il motivo è semplice: i clienti non sanno che esiste. Metti il link in questi 3 punti:',
    g: "Google Maps: Profilo dell'attività su Google → Modifica profilo → Prenotazioni. Da qui arriva la maggior parte delle prenotazioni.",
    ig: 'Instagram: Modifica profilo → Link → Aggiungi link esterno.',
    fb: 'Facebook: sulla tua pagina, Aggiungi pulsante → Prenota ora.',
    linkLbl: 'Il tuo link:', btn: "Apri l'elenco nella dashboard", help: "Se ti serve aiuto in un passo, rispondi a quest'email." },
  es: { subject: s => `La página de reservas de ${s} está lista. ¿La encuentran tus clientes?`, hi: 'Hola,',
    intro: 'tu página de reservas está online, pero todavía no ha llegado ninguna reserva de un cliente. Normalmente el motivo es sencillo: los clientes no saben que existe. Pon tu enlace en estos 3 sitios:',
    g: 'Google Maps: Perfil de Empresa de Google → Editar perfil → Reservas. De aquí llegan la mayoría de las reservas.',
    ig: 'Instagram: Editar perfil → Enlaces → Añadir enlace externo.',
    fb: 'Facebook: en tu página, Añadir botón → Reservar.',
    linkLbl: 'Tu enlace:', btn: 'Abrir la lista en tu panel', help: 'Si necesitas ayuda con algún paso, responde a este email.' },
  pt: { subject: s => `A página de reservas de ${s} está pronta. Os clientes encontram-na?`, hi: 'Olá,',
    intro: 'a sua página de reservas está online, mas ainda não chegou nenhuma reserva de um cliente. Normalmente a razão é simples: os clientes não sabem que existe. Ponha o seu link nestes 3 sítios:',
    g: 'Google Maps: Perfil da Empresa no Google → Editar perfil → Reservas. É daqui que chega a maioria das reservas.',
    ig: 'Instagram: Editar perfil → Links → Adicionar link externo.',
    fb: 'Facebook: na sua página, Adicionar botão → Reservar.',
    linkLbl: 'O seu link:', btn: 'Abrir a lista no seu painel', help: 'Se precisar de ajuda em algum passo, responda a este email.' },
  tr: { subject: s => `${s} rezervasyon sayfası hazır. Müşteriler onu buluyor mu?`, hi: 'Merhaba,',
    intro: 'rezervasyon sayfanız yayında, ancak henüz müşteriden rezervasyon gelmedi. Genellikle sebep basittir: müşteriler sayfanın varlığından haberdar değil. Bağlantınızı şu 3 yere koyun:',
    g: 'Google Haritalar: Google İşletme Profili → Profili düzenle → Rezervasyonlar. Rezervasyonların çoğu buradan gelir.',
    ig: 'Instagram: Profili düzenle → Bağlantılar → Harici bağlantı ekle.',
    fb: 'Facebook: sayfanızda Düğme ekle → Rezervasyon yap.',
    linkLbl: 'Bağlantınız:', btn: 'Paneldeki listeyi açın', help: 'Herhangi bir adımda yardıma ihtiyacınız olursa bu e-postayı yanıtlayın.' },
};

function buildLaunch({ shopName, lang, link }) {
  const t = L[lang] || L.el, w = T[lang] || T.el;
  const items = ['g', 'ig', 'fb'].map(k => `<li style="margin:0 0 10px;">${esc(t[k])}</li>`).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="padding:22px 32px;border-bottom:3px solid #2563eb;font-size:20px;font-weight:700;color:#0f172a;">Table<span style="color:#2563eb;">Reserve</span></div>
    <div style="padding:28px 32px 8px;">
      <p style="margin:0 0 6px;font-size:15px;color:#0f172a;">${esc(t.hi)}</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${esc(t.intro)}</p>
      <ol style="margin:0 0 20px;padding-left:20px;font-size:15px;line-height:1.5;color:#0f172a;">${items}</ol>
      <p style="margin:0 0 20px;font-size:14px;color:#475569;">${esc(t.linkLbl)}<br><a href="${esc(link)}" style="color:#2563eb;font-weight:700;text-decoration:none;font-size:15px;word-break:break-all;">${esc(link.replace(/^https:\/\//, ''))}</a></p>
      <p style="margin:0 0 22px;"><a href="https://tablereserve.gr/admin" style="display:inline-block;background:#2563eb;color:#fff;padding:13px 26px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:700;">${esc(t.btn)} →</a></p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">${esc(t.help)}</p>
      <p style="margin:0 0 28px;font-size:14px;color:#0f172a;font-weight:700;">${esc(w.sign)}<br><span style="font-weight:400;color:#64748b;">TableReserve</span></p>
    </div>
  </div>
</body></html>`;
  return { from: `${w.from} <noreply@tablereserve.gr>`, subject: t.subject(shopName), html };
}

async function hasGuestBooking(db, shop) {
  const r = (await db.ref(`reservations/${shop}`).get()).val() || {};
  return Object.values(r).some(b => b && !b.test && !b.sample && b.createdBy !== 'admin');
}


async function launchNudge(db, shop, d, now) {
  const launch = (await db.ref(`shop_profile/${shop}/launch`).get()).val() || {};
  if (launch.ig || launch.fb || launch.g || launch.site) return false;   // έχει ήδη ξεκινήσει να το μοιράζεται
  // Μόνο αν το μαγαζί έχει στηθεί (ωράριο ή φωτογραφία): αλλιώς δεν έχει νόημα να μοιραστεί ακόμα
  const prof = (await db.ref(`shop_profile/${shop}`).get()).val() || {};
  if (!(prof.info && prof.info.hoursWeek) && !prof.coverPhoto && !prof.logoPhoto) return false;
  if (await hasGuestBooking(db, shop)) return false;
  const flag = db.ref(`shop_details/${shop}/launchNudgeSentAt`);
  const claimed = await flag.transaction(cur => (cur ? undefined : now));
  if (!claimed.committed) return false;
  try {
    const link = 'https://tablereserve.gr/' + (d.slug || shop);
    const m = buildLaunch({ shopName: d.displayName || shop, lang: d.lang, link });
    const { error } = await resend.emails.send({ ...m, to: d.email, reply_to: REPLY_TO });
    if (error) { await flag.remove(); console.error('launch nudge send failed', shop, error); return false; }
    console.log('launch nudge sent', shop);
    return true;
  } catch (e) {
    await flag.remove().catch(() => {});
    console.error('launch nudge failed', shop, e);
    return false;
  }
}

exports.handler = async () => {
  const db = getDb();
  const now = Date.now();
  const details = (await db.ref('shop_details').get()).val() || {};
  let sent = 0;
  for (const [shop, d] of Object.entries(details)) {
    if (!d || d.status !== 'active' || !d.email || !d.createdAt) continue;
    const age = now - d.createdAt;

    // 2. Η 4η ημέρα: καμία κράτηση από πελάτη ακόμα
    if (!d.launchNudgeSentAt && age >= LAUNCH_AFTER && age <= LAUNCH_UNTIL) {
      if (await launchNudge(db, shop, d, now)) sent++;
      continue;
    }

    // 1. 48 ώρες: λείπει ωράριο ή φωτογραφίες
    if (d.setupNudgeSentAt || age < AFTER || age > UNTIL) continue;

    const prof = (await db.ref(`shop_profile/${shop}`).get()).val() || {};
    const missing = [];
    if (!(prof.info && prof.info.hoursWeek)) missing.push('hours');
    if (!prof.coverPhoto && !prof.logoPhoto) missing.push('photos');
    if (!missing.length) continue;

    // Μία φορά ανά κατάστημα, ακόμα κι αν τρέξουν δύο εκτελέσεις ταυτόχρονα
    const flag = db.ref(`shop_details/${shop}/setupNudgeSentAt`);
    const claimed = await flag.transaction(cur => (cur ? undefined : now));
    if (!claimed.committed) continue;

    try {
      // Αν έχει ήδη συνδεθεί με το Google, δεν του ξαναπροτείνουμε τη σύνδεση
      const google = !(await db.ref(`gbp/${shop}/rt`).get()).val();
      const m = buildNudge({ shopName: d.displayName || shop, lang: d.lang, missing, google });
      const { error } = await resend.emails.send({ ...m, to: d.email, reply_to: REPLY_TO });
      if (error) { await flag.remove(); console.error('nudge send failed', shop, error); continue; }
      sent++;
      console.log('setup nudge sent', shop, missing.join(','));
    } catch (e) {
      await flag.remove().catch(() => {});
      console.error('nudge failed', shop, e);
    }
  }
  return { statusCode: 200, body: `sent ${sent}` };
};

module.exports.buildNudge = buildNudge;
module.exports.buildLaunch = buildLaunch;
