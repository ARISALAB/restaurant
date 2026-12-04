// Υπενθύμιση στησίματος: 48 ώρες μετά την εγγραφή, αν το κατάστημα δεν έχει ακόμα ωράριο
// ή φωτογραφίες, φεύγει ένα (και μόνο ένα) σύντομο email στη γλώσσα της εγγραφής.
// Τρέχει κάθε ώρα (netlify.toml). Σημάδι: shop_details/<id>/setupNudgeSentAt
const { Resend } = require('resend');
const { getDb } = require('./_shared/firebase');

const resend = new Resend(process.env.RESEND_API_KEY);
const REPLY_TO = process.env.SIGNUP_NOTIFY_EMAIL || 'info@tablereserve.gr';
const SETUP_URL = 'https://tablereserve.gr/admin?tab=profile';
const VIDEO_URL = 'https://youtu.be/meDa6bSU_U4';
const HOUR = 60 * 60 * 1000;
const AFTER = 48 * HOUR;          // πότε στέλνουμε
const UNTIL = 7 * 24 * HOUR;      // μετά από μία εβδομάδα δεν στέλνουμε πια (π.χ. παλιά καταστήματα)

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

function buildNudge({ shopName, lang, missing }) {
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
      <p style="margin:0 0 18px;"><a href="${SETUP_URL}" style="display:inline-block;background:#2563eb;color:#fff;padding:13px 26px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:700;">${esc(t.btn)} →</a></p>
      <p style="margin:0 0 22px;font-size:14px;"><a href="${VIDEO_URL}" style="color:#2563eb;font-weight:700;text-decoration:none;">${esc(t.video)} →</a></p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">${esc(t.help)}</p>
      <p style="margin:0 0 28px;font-size:14px;color:#0f172a;font-weight:700;">${esc(t.sign)}<br><span style="font-weight:400;color:#64748b;">TableReserve</span></p>
    </div>
  </div>
</body></html>`;
  return { from: `${t.from} <noreply@tablereserve.gr>`, subject: t.subject(shopName), html };
}

exports.handler = async () => {
  const db = getDb();
  const now = Date.now();
  const details = (await db.ref('shop_details').get()).val() || {};
  let sent = 0;
  for (const [shop, d] of Object.entries(details)) {
    if (!d || d.status !== 'active' || !d.email || d.setupNudgeSentAt || !d.createdAt) continue;
    const age = now - d.createdAt;
    if (age < AFTER || age > UNTIL) continue;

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
      const m = buildNudge({ shopName: d.displayName || shop, lang: d.lang, missing });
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
