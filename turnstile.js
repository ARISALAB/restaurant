// Cloudflare Turnstile για τη φόρμα εγγραφής.
// Βάλε εδώ το Site Key από το Cloudflare. Όσο είναι κενό, η φόρμα δουλεύει χωρίς έλεγχο.
var TR_TURNSTILE_SITEKEY = '0x4AAAAAAGfZflRBnUPJoE5X';

(function () {
  var token = '';
  var widget = null;
  window.trTurnstileToken = function () {
    var t = token;
    // Κάθε token χρησιμοποιείται μία φορά: ετοιμάζουμε νέο για την επόμενη προσπάθεια
    if (widget !== null && window.turnstile) setTimeout(function () { token = ''; window.turnstile.reset(widget); }, 800);
    return t;
  };
  if (!TR_TURNSTILE_SITEKEY) return;
  window.trTurnstileLoaded = function () {
    var box = document.getElementById('tsBox');
    if (!box) return;
    widget = window.turnstile.render(box, {
      sitekey: TR_TURNSTILE_SITEKEY,
      appearance: 'interaction-only',
      language: document.documentElement.lang || 'auto',
      callback: function (t) { token = t; },
      'expired-callback': function () { token = ''; },
      'error-callback': function () { token = ''; }
    });
  };
  var s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=trTurnstileLoaded&render=explicit';
  s.async = true; s.defer = true;
  document.head.appendChild(s);
})();
