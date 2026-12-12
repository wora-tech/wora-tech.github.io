/* WORA Tech : formulaire de devis, bandeau de consentement et mesure d'audience */
(function () {
  'use strict';
  // anti-clickjacking (doublé par l'en-tête frame-ancestors du .htaccess sur OVH) :
  // on refuse d'être affiché dans le cadre d'un autre site.
  if (window.top !== window.self) {
    try { window.top.location.replace(window.self.location.href); }
    catch (e) { document.documentElement.style.display = 'none'; }
    return;
  }
  var WA = '242066629208';
  var MAIL = 'contact@wora-tech.com';
  // Supabase : la clé publique ne permet QUE d'ajouter une demande (sécurité RLS côté base).
  var SB_URL = 'https://brylghywkkoyiwchwnhp.supabase.co';
  var SB_KEY = 'sb_publishable_5zbIafZN9MMCtOLgn4OXjw_FcctNQhv'; // clé publique, sans danger
  var GC_URL = 'https://wora-tech.goatcounter.com/count';
  var KEY = 'wora-consent';
  var MAX_AGE = 1000 * 60 * 60 * 24 * 180; // on redemande au bout de 6 mois

  /* ---------- stockage sûr ---------- */
  function readConsent() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && (c.v === 'oui' || c.v === 'non') && Date.now() - c.t < MAX_AGE) return c.v;
    } catch (e) {}
    return null;
  }
  function saveConsent(v) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
  }

  /* ---------- mesure d'audience (GoatCounter, sans cookie) ---------- */
  var statsLoaded = false;
  function loadStats() {
    if (statsLoaded || location.protocol !== 'https:') return;
    statsLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter', GC_URL);
    document.head.appendChild(s);
  }

  /* ---------- bandeau ---------- */
  var banner;
  function buildBanner() {
    banner = document.createElement('section');
    banner.className = 'cookie';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-labelledby', 'cookie-t');
    banner.setAttribute('aria-describedby', 'cookie-d');
    banner.hidden = true;
    banner.innerHTML =
      '<h2 id="cookie-t">Votre choix pour la mesure d’audience</h2>' +
      '<p id="cookie-d">Avec votre accord, nous comptons les visites de façon anonyme avec GoatCounter, sans cookie publicitaire ni suivi d’une page à l’autre. ' +
      'Refuser ne change rien à l’utilisation du site. <a href="/confidentialite.html#cookies">En savoir plus</a></p>' +
      '<div class="row"><button type="button" class="btn btn-line" data-c="non">Refuser</button>' +
      '<button type="button" class="btn btn-primary" data-c="oui">Accepter</button></div>';
    banner.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]');
      if (!b) return;
      var v = b.getAttribute('data-c');
      saveConsent(v);
      hideBanner();
      if (v === 'oui') loadStats();
      else if (statsLoaded) location.reload(); // retire le script déjà chargé
    });
    document.body.appendChild(banner);
  }
  function showBanner() {
    if (!banner) buildBanner();
    banner.hidden = false;
    document.body.classList.add('has-cookie');
  }
  function hideBanner() {
    if (banner) banner.hidden = true;
    document.body.classList.remove('has-cookie');
  }

  var consent = readConsent();
  if (consent === 'oui') loadStats();
  else if (consent === null) showBanner();

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-cookies]')) { showBanner(); var f = banner.querySelector('button'); if (f) f.focus(); }
  });

  /* ---------- formulaire de devis ---------- */
  var f = document.getElementById('devis');
  if (!f || f.tagName !== 'FORM') return;
  var err = document.getElementById('err');
  var via = 'wa';
  var started = Date.now();
  var rules = {
    nom: function (v) { return v.length >= 2 && v.length <= 80 && /[A-Za-zÀ-ÿ]/.test(v); },
    type: function (v) { return v.length > 0; },
    besoin: function (v) { return v.length >= 15 && v.length <= 1500; },
    contact: function (v) {
      if (via !== 'db' && v === '') return true; // facultatif pour WhatsApp / e-mail
      return v.length <= 120 && (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || v.replace(/\D/g, '').length >= 8);
    },
    consentement: function () { return via !== 'db' || f.elements.consentement.checked; }
  };
  var ok = document.getElementById('ok');
  var sendBtn = document.getElementById('btn-envoyer');
  if (!SB_URL || !SB_KEY) { if (sendBtn) sendBtn.hidden = true; via = 'wa'; }
  function check(n) {
    var el = f.elements[n];
    var ok = rules[n](el.value.trim());
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    var m = document.getElementById('err-' + n);
    if (m) m.hidden = ok;
    return ok;
  }
  Object.keys(rules).forEach(function (n) {
    var el = f.elements[n];
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', function () { if (el.getAttribute('aria-invalid') === 'true') check(n); });
  });
  f.querySelectorAll('button[type=submit]').forEach(function (b) {
    b.addEventListener('click', function () { via = b.value; });
  });
  function sendToBase() {
    sendBtn.disabled = true;
    sendBtn.textContent = 'Envoi en cours…';
    ok.hidden = true;
    var body = {
      nom: f.elements.nom.value.trim(),
      contact: f.elements.contact.value.trim(),
      type_projet: f.elements.type.value,
      besoin: f.elements.besoin.value.trim(),
      consentement: true,
      page: location.pathname
    };
    fetch(SB_URL + '/rest/v1/demandes_devis', {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      f.reset();
      ok.textContent = 'Merci, votre demande est bien envoyée. Nous vous recontactons sous 48 heures ouvrées.';
      ok.hidden = false;
      ok.focus && ok.setAttribute('tabindex', '-1'); ok.focus();
    }).catch(function () {
      err.textContent = 'L\'envoi n\'a pas abouti. Réessayez dans un instant, ou envoyez votre demande sur WhatsApp.';
      err.hidden = false;
    }).then(function () {
      sendBtn.disabled = false;
      sendBtn.textContent = 'Envoyer la demande';
    });
  }
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    err.textContent = 'Merci de corriger les champs signalés.';
    var bad = Object.keys(rules).filter(function (n) { return !check(n); });
    err.hidden = bad.length === 0;
    if (bad.length) { f.elements[bad[0]].focus(); return; }
    // anti-spam : champ piège rempli ou envoi en moins de 3 secondes = robot
    if (f.elements.site_web.value || Date.now() - started < 3000) return;
    if (window.goatcounter && goatcounter.count) {
      try { goatcounter.count({ path: 'devis-' + via, title: 'Demande de devis', event: true }); } catch (x) {}
    }
    if (via === 'db') { sendToBase(); return; }
    var t = 'Bonjour WORA Tech,\n\nJe m\'appelle ' + f.elements.nom.value.trim() +
      '.\nType de projet : ' + f.elements.type.value +
      '\n\nMon besoin :\n' + f.elements.besoin.value.trim() +
      (f.elements.contact.value.trim() ? '\nPour me répondre : ' + f.elements.contact.value.trim() : '') +
      '\n\nMerci de me recontacter pour un devis.';
    if (via === 'mail') {
      location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Demande de devis : ' + f.elements.type.value) + '&body=' + encodeURIComponent(t);
    } else {
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
    }
  });
})();
