// Κοινά εργαλεία για την εγγραφή εστιατορίων
const { Resend } = require('resend');
const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = 'TableReserve <noreply@tablereserve.gr>';
const OWNER_EMAIL = process.env.SIGNUP_NOTIFY_EMAIL || 'info@tablereserve.gr';
const ADMIN_URL = 'https://tablereserve.gr/admin';

// Ελληνικά -> λατινικά για το ID καταστήματος
const GR = {α:'a',ά:'a',β:'v',γ:'g',δ:'d',ε:'e',έ:'e',ζ:'z',η:'i',ή:'i',θ:'th',ι:'i',ί:'i',ϊ:'i',ΐ:'i',κ:'k',λ:'l',μ:'m',ν:'n',ξ:'x',ο:'o',ό:'o',π:'p',ρ:'r',σ:'s',ς:'s',τ:'t',υ:'y',ύ:'y',ϋ:'y',ΰ:'y',φ:'f',χ:'ch',ψ:'ps',ω:'o',ώ:'o'};

function slugify(name) {
  const s = String(name).toLowerCase().replace(/ου/g, 'ou').replace(/ού/g, 'ou').replace(/μπ/g, 'b').replace(/ντ/g, 'nt')
    .replace(/[α-ωάέήίόύώϊϋΐΰς]/g, c => GR[c] || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    .slice(0, 30).replace(/_+$/, '');
  return s.length >= 2 ? s : 'shop';
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

const T = {
  el: {
    subject: 'Επιβεβαιώστε το email σας | TableReserve',
    hello: n => `Καλώς ήρθατε στο TableReserve, ${n}!`,
    body: 'Το κατάστημά σας είναι ήδη ενεργό. Πατήστε το κουμπί για να επιβεβαιώσετε το email σας, ώστε οι online κρατήσεις να συνεχίσουν χωρίς διακοπή μετά τις πρώτες 7 ημέρες.',
    btn: 'Επιβεβαίωση email',
    after: 'Σε αυτό το email θα έρχονται οι ειδοποιήσεις για τις νέες κρατήσεις.',
    ignore: 'Αν δεν δημιουργήσατε εσείς λογαριασμό, αγνοήστε αυτό το email.'
  },
  en: {
    subject: 'Confirm your email | TableReserve',
    hello: n => `Welcome to TableReserve, ${n}!`,
    body: 'Your restaurant is already live. Click the button to confirm your email, so online bookings keep running after the first 7 days.',
    btn: 'Confirm email',
    after: 'This is the address where new booking notifications will arrive.',
    ignore: 'If you did not create an account, you can ignore this email.'
  },
  de: {
    subject: 'Bestätigen Sie Ihre E-Mail | TableReserve',
    hello: n => `Willkommen bei TableReserve, ${n}!`,
    body: 'Ihr Restaurant ist bereits aktiv. Bestätigen Sie Ihre E-Mail-Adresse, damit Online-Reservierungen nach den ersten 7 Tagen ohne Unterbrechung weiterlaufen.',
    btn: 'E-Mail bestätigen',
    after: 'An diese Adresse senden wir die Benachrichtigungen über neue Reservierungen.',
    ignore: 'Wenn Sie kein Konto angelegt haben, können Sie diese E-Mail ignorieren.'
  },
  fr: {
    subject: 'Confirmez votre e-mail | TableReserve',
    hello: n => `Bienvenue sur TableReserve, ${n} !`,
    body: 'Votre restaurant est déjà en ligne. Confirmez votre adresse e-mail pour que les réservations en ligne continuent sans interruption après les 7 premiers jours.',
    btn: "Confirmer l'e-mail",
    after: "C'est à cette adresse que vous recevrez les notifications de nouvelles réservations.",
    ignore: "Si vous n'avez pas créé de compte, ignorez cet e-mail."
  },
  it: {
    subject: 'Conferma la tua email | TableReserve',
    hello: n => `Benvenuto su TableReserve, ${n}!`,
    body: 'Il tuo locale è già attivo. Conferma il tuo indirizzo email, così le prenotazioni online continueranno senza interruzioni dopo i primi 7 giorni.',
    btn: 'Conferma email',
    after: 'A questo indirizzo arriveranno le notifiche delle nuove prenotazioni.',
    ignore: "Se non hai creato tu un account, ignora quest'email."
  },
  es: {
    subject: 'Confirma tu email | TableReserve',
    hello: n => `¡Bienvenido a TableReserve, ${n}!`,
    body: 'Tu restaurante ya está activo. Confirma tu email para que las reservas online sigan sin interrupción después de los primeros 7 días.',
    btn: 'Confirmar email',
    after: 'A esta dirección llegarán los avisos de nuevas reservas.',
    ignore: 'Si no has creado ninguna cuenta, ignora este email.'
  },
  tr: {
    subject: 'E-postanızı doğrulayın | TableReserve',
    hello: n => `TableReserve’e hoş geldiniz, ${n}!`,
    body: 'Restoranınız zaten yayında. İlk 7 günden sonra online rezervasyonların kesintisiz devam etmesi için e-postanızı doğrulayın.',
    btn: 'E-postayı doğrula',
    after: 'Yeni rezervasyon bildirimleri bu adrese gelecek.',
    ignore: 'Hesap oluşturmadıysanız bu e-postayı dikkate almayın.'
  },
  pt: {
    subject: 'Confirme o seu email | TableReserve',
    hello: n => `Bem-vindo ao TableReserve, ${n}!`,
    body: 'O seu restaurante já está ativo. Confirme o seu email para que as reservas online continuem sem interrupção depois dos primeiros 7 dias.',
    btn: 'Confirmar email',
    after: 'É para este endereço que vão chegar os avisos de novas reservas.',
    ignore: 'Se não criou nenhuma conta, ignore este email.'
  }
};

async function sendVerificationEmail({ to, shopName, link, lang }) {
  const t = T[lang] || T.el;
  const { data, error } = await resend.emails.send({
    from: FROM,
    to,
    subject: t.subject,
    html: `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;background:#f0f2f5;margin:0;padding:20px;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;">
    <div style="background:#2563eb;padding:24px 32px;color:#fff;font-size:22px;font-weight:700;">TableReserve</div>
    <div style="padding:32px;">
      <h1 style="font-size:20px;color:#1e293b;margin:0 0 16px;">${esc(t.hello(shopName))}</h1>
      <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px;">${t.body}</p>
      <p style="text-align:center;margin:0 0 24px;">
        <a href="${esc(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:14px 30px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:600;">${t.btn}</a>
      </p>
      <p style="color:#475569;font-size:14px;line-height:1.6;margin:0 0 16px;">${t.after}</p>
      <p style="color:#94a3b8;font-size:12px;margin:0;">${t.ignore}</p>
    </div>
  </div>
</body></html>`
  });
  if (error) throw new Error('resend: ' + (error.message || JSON.stringify(error)));
  return data;
}

async function notifyOwner({ shopId, shopName, email, phone, type, plan, status = 'σε αναμονή επιβεβαίωσης email' }) {
  return resend.emails.send({
    from: FROM,
    to: OWNER_EMAIL,
    subject: `Νέα εγγραφή: ${shopName} (${shopId})`,
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1e293b;">
      <h2 style="margin:0 0 12px;">Νέα εγγραφή στο TableReserve</h2>
      <p><b>Κατάστημα:</b> ${esc(shopName)}<br><b>ID:</b> ${esc(shopId)}<br><b>Email:</b> ${esc(email)}<br>
      <b>Τηλέφωνο:</b> ${esc(phone || '-')}<br><b>Τύπος:</b> ${esc(type || '-')}<br><b>Πλάνο που επέλεξε:</b> ${esc(plan || '-')}</p>
      <p>Κατάσταση: ${esc(status)}.</p>
    </div>`
  });
}

module.exports = { slugify, sendVerificationEmail, notifyOwner, ADMIN_URL };
