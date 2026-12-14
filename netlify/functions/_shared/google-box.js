// Κουτί «Σύνδεση με Google» για τα email καλωσορίσματος και υπενθύμισης στήσιμου.
// Εμφανίζεται μόνο όταν η σύνδεση με Google Business Profile είναι ρυθμισμένη στο Netlify.
// Τα ονόματα των κουμπιών είναι ίδια με αυτά του admin, για να τα βρίσκει ο ιδιοκτήτης.
const ICON = 'https://tablereserve.gr/guide/google-g.png';
const SETUP_URL = 'https://tablereserve.gr/admin?tab=profile';

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const G = {
  el: { welcomeT: 'Βήματα 1 και 2 με ένα κλικ', nudgeT: 'Με ένα κλικ: από το Google',
    text: 'Αν το μαγαζί σας είναι στο Google Maps, μην πληκτρολογείτε τίποτα. Πατήστε «Σύνδεση με Google» στο admin και περνάνε μόνα τους διεύθυνση, τηλέφωνο, ωράριο, λογότυπο και φωτογραφίες. Με ένα τικ μπαίνει και κουμπί «Κράτηση» στο προφίλ σας στο Google Maps.',
    btn: 'Σύνδεση με Google', note: 'Συνδεθείτε με τον λογαριασμό Google που διαχειρίζεται το προφίλ του μαγαζιού.' },
  en: { welcomeT: 'Steps 1 and 2 in one click', nudgeT: 'In one click: from Google',
    text: "If your restaurant is on Google Maps, don't type anything. Press \"Connect with Google\" in your dashboard and your address, phone, opening hours, logo and photos come over by themselves. One tick also adds a \"Book\" button to your profile on Google Maps.",
    btn: 'Connect with Google', note: 'Sign in with the Google account that manages your restaurant\'s profile.' },
  de: { welcomeT: 'Schritt 1 und 2 mit einem Klick', nudgeT: 'Mit einem Klick: von Google',
    text: 'Wenn Ihr Restaurant auf Google Maps ist, müssen Sie nichts eintippen. Klicken Sie im Dashboard auf „Mit Google verbinden“, und Adresse, Telefon, Öffnungszeiten, Logo und Fotos werden automatisch übernommen. Mit einem Häkchen kommt auch der Button „Reservieren“ in Ihr Profil auf Google Maps.',
    btn: 'Mit Google verbinden', note: 'Melden Sie sich mit dem Google-Konto an, das das Profil Ihres Restaurants verwaltet.' },
  fr: { welcomeT: 'Étapes 1 et 2 en un clic', nudgeT: 'En un clic : depuis Google',
    text: 'Si votre établissement est sur Google Maps, ne tapez rien. Cliquez sur « Se connecter avec Google » dans votre tableau de bord : adresse, téléphone, horaires, logo et photos arrivent tout seuls. Une case à cocher ajoute aussi le bouton « Réserver » à votre fiche sur Google Maps.',
    btn: 'Se connecter avec Google', note: 'Connectez-vous avec le compte Google qui gère la fiche de votre établissement.' },
  it: { welcomeT: 'Passi 1 e 2 con un clic', nudgeT: 'Con un clic: da Google',
    text: 'Se il tuo locale è su Google Maps, non digitare nulla. Premi «Collega con Google» nella dashboard e indirizzo, telefono, orari, logo e foto arrivano da soli. Con una spunta si aggiunge anche il pulsante «Prenota» al tuo profilo su Google Maps.',
    btn: 'Collega con Google', note: "Accedi con l'account Google che gestisce il profilo del locale." },
  es: { welcomeT: 'Pasos 1 y 2 con un clic', nudgeT: 'Con un clic: desde Google',
    text: 'Si tu restaurante está en Google Maps, no escribas nada. Pulsa «Conectar con Google» en tu panel y la dirección, el teléfono, el horario, el logo y las fotos se pasan solos. Con una casilla se añade también el botón «Reservar» a tu perfil en Google Maps.',
    btn: 'Conectar con Google', note: 'Entra con la cuenta de Google que administra el perfil de tu restaurante.' },
  pt: { welcomeT: 'Passos 1 e 2 com um clique', nudgeT: 'Com um clique: a partir do Google',
    text: 'Se o seu restaurante está no Google Maps, não escreva nada. Carregue em «Ligar com o Google» no seu painel e a morada, o telefone, o horário, o logótipo e as fotos passam sozinhos. Com um visto, o botão «Reservar» também aparece no seu perfil no Google Maps.',
    btn: 'Ligar com o Google', note: 'Entre com a conta Google que gere o perfil do seu restaurante.' },
  tr: { welcomeT: '1. ve 2. adım tek tıkla', nudgeT: 'Tek tıkla: Google\'dan',
    text: 'Restoranınız Google Haritalar\'daysa hiçbir şey yazmayın. Panelde "Google ile bağlan"a basın; adres, telefon, çalışma saatleri, logo ve fotoğraflar kendiliğinden gelir. Tek bir işaretle Google Haritalar\'daki profilinize "Rezervasyon" düğmesi de eklenir.',
    btn: 'Google ile bağlan', note: 'Restoranınızın profilini yöneten Google hesabıyla giriş yapın.' },
};

const enabled = () => !!(process.env.GBP_CLIENT_ID && process.env.GBP_CLIENT_SECRET && process.env.GBP_SECRET);

// kind: 'welcome' | 'nudge'
function googleBox(lang, kind) {
  if (!enabled()) return '';
  const t = G[lang] || G.el;
  const title = kind === 'nudge' ? t.nudgeT : t.welcomeT;
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;width:100%;margin:0 0 24px;border:1px solid #dbe3ef;border-left:4px solid #2563eb;border-radius:6px;">
        <tr><td style="padding:18px 18px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>
            <td style="vertical-align:middle;padding:0 10px 0 0;"><img src="${ICON}" width="20" height="20" alt="" style="display:block;border:0;"></td>
            <td style="vertical-align:middle;font-size:15px;line-height:1.3;font-weight:700;color:#0f172a;">${esc(title)}</td>
          </tr></table>
          <p style="margin:10px 0 14px;font-size:14px;line-height:1.55;color:#334155;">${esc(t.text)}</p>
          <a href="${SETUP_URL}" class="btn" style="display:inline-block;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:700;">${esc(t.btn)} →</a>
          <p style="margin:10px 0 0;font-size:12px;line-height:1.45;color:#64748b;">${esc(t.note)}</p>
        </td></tr>
      </table>`;
}

module.exports = { googleBox };
