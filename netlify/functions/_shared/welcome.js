// Email καλωσορίσματος μετά την ενεργοποίηση ενός νέου καταστήματος (εγγραφή με Google ή επιβεβαίωση email).
// Γλώσσα: αυτή της σελίδας εγγραφής (shop_details/<id>/lang). Οι απαντήσεις πάνε στο info@tablereserve.gr.
const { Resend } = require('resend');
const { googleBox } = require('./google-box');
const resend = new Resend(process.env.RESEND_API_KEY);

const VIDEO_URL = 'https://youtu.be/meDa6bSU_U4';
const THUMB_URL = 'https://tablereserve.gr/guide/video-thumb.jpg';
const SETUP_URL = 'https://tablereserve.gr/admin?tab=profile';
const PDF_URL = { el: 'https://tablereserve.gr/guide/TableReserve-odigos-egkatastasis-EL.pdf', en: 'https://tablereserve.gr/guide/TableReserve-setup-guide-EN.pdf' };
const REPLY_TO = process.env.SIGNUP_NOTIFY_EMAIL || 'info@tablereserve.gr';

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const T = {
  el: {
    from: 'Άρης Αλαμπουρινός',
    subject: s => `Το «${s}» είναι έτοιμο: 3 βήματα για την πρώτη κράτηση`,
    hi: 'Γεια σας,',
    intro: s => `είμαι ο Άρης, ο δημιουργός του TableReserve. Ο λογαριασμός του «${s}» είναι έτοιμος. Για να αρχίσετε να δέχεστε κρατήσεις χρειάζονται τρία βήματα, περίπου 10 λεπτά:`,
    s1t: 'Ωράριο', s1: 'Ορίστε τις μέρες και τις ώρες που δέχεστε κρατήσεις και πόσα άτομα χωράτε.',
    s2t: 'Φωτογραφίες', s2: 'Ανεβάστε το λογότυπο και μια φωτογραφία εξωφύλλου, για να βλέπουν οι πελάτες το μαγαζί σας.',
    s3t: 'Link κρατήσεων', s3: 'Αντιγράψτε το link σας και βάλτε το στο Instagram, στο Google και στο site σας.',
    btn: 'Ρύθμιση του μαγαζιού',
    linkLbl: 'Το link κρατήσεών σας:',
    video: 'Δείτε όλο το στήσιμο βήμα βήμα', videoNote: 'βίντεο 4 λεπτών, στα αγγλικά',
    pdf: 'Προτιμάτε γραπτό οδηγό; Κατεβάστε τον σε PDF', pdfNote: '9 σελίδες, για να τον τυπώσετε',
    help: 'Αν κολλήσετε κάπου, απαντήστε σε αυτό το email. Το διαβάζω εγώ.',
    sign: 'Άρης Αλαμπουρινός'
  },
  en: {
    from: 'Aris Alampourinos',
    subject: s => `${s} is ready: 3 steps to your first booking`,
    hi: 'Hi,',
    intro: s => `I'm Aris, the founder of TableReserve. Your account for ${s} is ready. To start taking bookings you need three steps, about 10 minutes:`,
    s1t: 'Opening hours', s1: 'Set the days and times you take bookings and how many guests you can seat.',
    s2t: 'Photos', s2: 'Upload your logo and a cover photo, so guests can see your place.',
    s3t: 'Booking link', s3: 'Copy your link and add it to Instagram, Google and your website.',
    btn: 'Set up your restaurant',
    linkLbl: 'Your booking link:',
    video: 'Watch the full setup step by step', videoNote: '4-minute video',
    pdf: 'Prefer it in writing? Download the PDF guide', pdfNote: '9 pages, ready to print',
    help: 'If you get stuck, just reply to this email. I read every reply myself.',
    sign: 'Aris Alampourinos'
  },
  de: {
    from: 'Aris Alampourinos',
    subject: s => `${s} ist bereit: 3 Schritte zur ersten Reservierung`,
    hi: 'Hallo,',
    intro: s => `ich bin Aris, der Gründer von TableReserve. Ihr Konto für ${s} ist bereit. Damit Sie Reservierungen erhalten, braucht es drei Schritte, etwa 10 Minuten:`,
    s1t: 'Öffnungszeiten', s1: 'Legen Sie fest, an welchen Tagen und zu welchen Zeiten Sie Reservierungen annehmen und wie viele Gäste Platz haben.',
    s2t: 'Fotos', s2: 'Laden Sie Ihr Logo und ein Titelbild hoch, damit Gäste Ihr Lokal sehen.',
    s3t: 'Reservierungslink', s3: 'Kopieren Sie Ihren Link und fügen Sie ihn bei Instagram, Google und auf Ihrer Website ein.',
    btn: 'Restaurant einrichten',
    linkLbl: 'Ihr Reservierungslink:',
    video: 'Die ganze Einrichtung Schritt für Schritt ansehen', videoNote: '4-Minuten-Video, auf Englisch',
    pdf: 'Lieber schriftlich? Anleitung als PDF herunterladen', pdfNote: '9 Seiten zum Ausdrucken, auf Englisch',
    help: 'Wenn Sie nicht weiterkommen, antworten Sie einfach auf diese E-Mail. Ich lese jede Antwort selbst.',
    sign: 'Aris Alampourinos'
  },
  fr: {
    from: 'Aris Alampourinos',
    subject: s => `${s} est prêt : 3 étapes pour votre première réservation`,
    hi: 'Bonjour,',
    intro: s => `je suis Aris, le fondateur de TableReserve. Le compte de ${s} est prêt. Pour commencer à recevoir des réservations, il reste trois étapes, environ 10 minutes :`,
    s1t: 'Horaires', s1: 'Indiquez les jours et heures où vous acceptez des réservations et combien de couverts vous pouvez accueillir.',
    s2t: 'Photos', s2: 'Ajoutez votre logo et une photo de couverture, pour que vos clients voient votre établissement.',
    s3t: 'Lien de réservation', s3: 'Copiez votre lien et ajoutez-le sur Instagram, Google et votre site web.',
    btn: 'Configurer mon restaurant',
    linkLbl: 'Votre lien de réservation :',
    video: 'Voir toute la configuration étape par étape', videoNote: 'vidéo de 4 minutes, en anglais',
    pdf: 'Vous préférez un guide écrit ? Téléchargez-le en PDF', pdfNote: '9 pages à imprimer, en anglais',
    help: 'Si vous bloquez quelque part, répondez simplement à cet e-mail. Je lis chaque réponse moi-même.',
    sign: 'Aris Alampourinos'
  },
  it: {
    from: 'Aris Alampourinos',
    subject: s => `${s} è pronto: 3 passi per la prima prenotazione`,
    hi: 'Ciao,',
    intro: s => `sono Aris, il fondatore di TableReserve. L'account di ${s} è pronto. Per iniziare a ricevere prenotazioni servono tre passi, circa 10 minuti:`,
    s1t: 'Orari', s1: 'Imposta i giorni e gli orari in cui accetti prenotazioni e quanti coperti hai.',
    s2t: 'Foto', s2: 'Carica il logo e una foto di copertina, così i clienti vedono il tuo locale.',
    s3t: 'Link di prenotazione', s3: 'Copia il tuo link e aggiungilo su Instagram, Google e sul tuo sito.',
    btn: 'Configura il locale',
    linkLbl: 'Il tuo link di prenotazione:',
    video: 'Guarda tutta la configurazione passo passo', videoNote: 'video di 4 minuti, in inglese',
    pdf: 'Preferisci una guida scritta? Scaricala in PDF', pdfNote: '9 pagine da stampare, in inglese',
    help: 'Se ti blocchi da qualche parte, rispondi a questa email. Leggo io ogni risposta.',
    sign: 'Aris Alampourinos'
  },
  es: {
    from: 'Aris Alampourinos',
    subject: s => `${s} está listo: 3 pasos para tu primera reserva`,
    hi: 'Hola,',
    intro: s => `soy Aris, el fundador de TableReserve. La cuenta de ${s} está lista. Para empezar a recibir reservas faltan tres pasos, unos 10 minutos:`,
    s1t: 'Horario', s1: 'Indica los días y las horas en que aceptas reservas y cuántos comensales caben.',
    s2t: 'Fotos', s2: 'Sube tu logo y una foto de portada, para que los clientes vean tu local.',
    s3t: 'Enlace de reservas', s3: 'Copia tu enlace y añádelo a Instagram, Google y tu web.',
    btn: 'Configurar mi restaurante',
    linkLbl: 'Tu enlace de reservas:',
    video: 'Mira toda la configuración paso a paso', videoNote: 'vídeo de 4 minutos, en inglés',
    pdf: '¿Prefieres una guía escrita? Descárgala en PDF', pdfNote: '9 páginas para imprimir, en inglés',
    help: 'Si te atascas en algo, responde a este email. Leo cada respuesta yo mismo.',
    sign: 'Aris Alampourinos'
  },
  tr: {
    from: 'Aris Alampourinos',
    subject: s => `${s} hazır: ilk rezervasyon için 3 adım`,
    hi: 'Merhaba,',
    intro: s => `ben Aris, TableReserve'in kurucusuyum. ${s} hesabınız hazır. Rezervasyon almaya başlamak için yaklaşık 10 dakikalık üç adım kaldı:`,
    s1t: 'Çalışma saatleri', s1: 'Rezervasyon kabul ettiğiniz günleri, saatleri ve kaç kişilik yeriniz olduğunu belirleyin.',
    s2t: 'Fotoğraflar', s2: 'Misafirlerin mekânınızı görebilmesi için logonuzu ve bir kapak fotoğrafı yükleyin.',
    s3t: 'Rezervasyon bağlantısı', s3: 'Bağlantınızı kopyalayıp Instagram, Google ve web sitenize ekleyin.',
    btn: 'Restoranımı ayarla',
    linkLbl: 'Rezervasyon bağlantınız:',
    video: 'Tüm kurulumu adım adım izleyin', videoNote: '4 dakikalık video, İngilizce',
    pdf: 'Yazılı rehber mi tercih edersiniz? PDF olarak indirin', pdfNote: 'Yazdırmaya hazır 9 sayfa, İngilizce',
    help: 'Bir yerde takılırsanız bu e-postayı yanıtlamanız yeterli. Her yanıtı kendim okuyorum.',
    sign: 'Aris Alampourinos'
  },
  pt: {
    from: 'Aris Alampourinos',
    subject: s => `${s} está pronto: 3 passos para a primeira reserva`,
    hi: 'Olá,',
    intro: s => `sou o Aris, o fundador do TableReserve. A conta de ${s} está pronta. Para começar a receber reservas faltam três passos, cerca de 10 minutos:`,
    s1t: 'Horário', s1: 'Defina os dias e as horas em que aceita reservas e quantos lugares tem.',
    s2t: 'Fotos', s2: 'Carregue o seu logótipo e uma foto de capa, para os clientes verem o seu espaço.',
    s3t: 'Link de reservas', s3: 'Copie o seu link e adicione-o ao Instagram, ao Google e ao seu site.',
    btn: 'Configurar o restaurante',
    linkLbl: 'O seu link de reservas:',
    video: 'Veja toda a configuração passo a passo', videoNote: 'vídeo de 4 minutos, em inglês',
    pdf: 'Prefere um guia escrito? Descarregue-o em PDF', pdfNote: '9 páginas para imprimir, em inglês',
    help: 'Se ficar com dúvidas, basta responder a este email. Leio cada resposta pessoalmente.',
    sign: 'Aris Alampourinos'
  }
};

function step(n, title, text) {
  return `<tr><td class="num-col" style="vertical-align:top;padding:0 14px 18px 0;width:30px;">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr>
        <td width="30" height="30" align="center" valign="middle" style="width:30px;height:30px;border-radius:15px;background:#0f172a;color:#ffffff;font-size:14px;font-weight:700;line-height:30px;mso-line-height-rule:exactly;text-align:center;vertical-align:middle;padding:0;">${n}</td>
      </tr></table></td>
    <td style="vertical-align:top;padding:4px 0 18px;">
      <p style="margin:0 0 3px;font-size:15px;line-height:1.35;font-weight:700;color:#0f172a;">${esc(title)}</p>
      <p style="margin:0;font-size:14px;line-height:1.5;color:#475569;">${esc(text)}</p></td></tr>`;
}

function buildWelcome({ shopName, slug, lang }) {
  lang = T[lang] ? lang : 'el';
  const t = T[lang];
  const link = slug ? `tablereserve.gr/${slug}` : '';
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  @media only screen and (max-width:480px) {
    .outer { padding:12px 6px !important; }
    .px { padding-left:20px !important; padding-right:20px !important; }
    .btn { display:block !important; text-align:center !important; padding:14px 12px !important; }
    .num-col { padding-right:10px !important; }
  }
</style></head>
<body class="outer" style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
    <div class="px" style="padding:22px 32px;border-bottom:3px solid #2563eb;font-size:20px;font-weight:700;color:#0f172a;">Table<span style="color:#2563eb;">Reserve</span></div>
    <div class="px" style="padding:28px 32px 8px;">
      <p style="margin:0 0 6px;font-size:15px;color:#0f172a;">${esc(t.hi)}</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">${esc(t.intro(shopName))}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;">
        ${step(1, t.s1t, t.s1)}${step(2, t.s2t, t.s2)}${step(3, t.s3t, t.s3)}
      </table>
      ${googleBox(lang, 'welcome')}
      <p style="margin:8px 0 22px;">
        <a href="${SETUP_URL}" class="btn" style="display:inline-block;background:#2563eb;color:#fff;padding:13px 26px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:700;">${esc(t.btn)} →</a>
      </p>
      ${link ? `<p style="margin:0 0 22px;font-size:14px;color:#475569;">${esc(t.linkLbl)}<br>
        <a href="https://${esc(link)}" style="color:#2563eb;font-weight:700;text-decoration:none;font-size:15px;word-break:break-all;">${esc(link)}</a></p>` : ''}
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;width:100%;margin:0 0 24px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <tr><td style="padding:0;">
          <a href="${VIDEO_URL}" style="display:block;text-decoration:none;"><img src="${THUMB_URL}" width="494" alt="${esc(t.video)}" style="display:block;width:100%;max-width:100%;height:auto;border:0;border-radius:8px 8px 0 0;"></a></td></tr>
        <tr><td style="padding:14px 16px 14px;">
          <a href="${VIDEO_URL}" style="color:#0f172a;font-size:15px;line-height:1.35;font-weight:700;text-decoration:none;">${esc(t.video)} →</a>
          <p style="margin:3px 0 0;font-size:13px;color:#64748b;">${esc(t.videoNote)}</p></td></tr>
        <tr><td style="padding:0 16px 14px;border-top:1px solid #e2e8f0;">
          <p style="margin:12px 0 0;font-size:14px;line-height:1.4;"><a href="${lang === 'el' ? PDF_URL.el : PDF_URL.en}" style="color:#2563eb;font-weight:700;text-decoration:none;">${esc(t.pdf)} →</a></p>
          <p style="margin:3px 0 0;font-size:13px;color:#64748b;">${esc(t.pdfNote)}</p></td></tr>
      </table>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">${esc(t.help)}</p>
      <p style="margin:0 0 28px;font-size:14px;color:#0f172a;font-weight:700;">${esc(t.sign)}<br><span style="font-weight:400;color:#64748b;">TableReserve</span></p>
    </div>
  </div>
</body></html>`;
  return { from: `${t.from} <noreply@tablereserve.gr>`, subject: t.subject(shopName), html };
}

// Στέλνει μία φορά ανά κατάστημα (σημάδι shop_details/<id>/welcomeSentAt). Δεν πετάει ποτέ σφάλμα.
async function sendWelcome(db, shopId) {
  try {
    const flag = db.ref(`shop_details/${shopId}/welcomeSentAt`);
    const claimed = await flag.transaction(cur => (cur ? undefined : Date.now()));
    if (!claimed.committed) return;
    const d = (await db.ref(`shop_details/${shopId}`).get()).val() || {};
    if (!d.email) return;
    const m = buildWelcome({ shopName: d.displayName || shopId, slug: d.slug, lang: d.lang });
    const { error } = await resend.emails.send({ ...m, to: d.email, reply_to: REPLY_TO });
    if (error) { await flag.remove(); console.error('welcome send failed', error); }
  } catch (e) { console.error('welcome failed', e); }
}

module.exports = { buildWelcome, sendWelcome };
