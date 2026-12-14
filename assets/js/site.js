/* WORA Tech : formulaire de devis, bandeau de consentement et mesure d'audience */
(function () {
  'use strict';
  // ancienne adresse GitHub Pages : on renvoie vers le domaine officiel
  if (location.hostname === 'wora-tech.github.io') {
    location.replace('https://wora-tech.com' + location.pathname + location.search + location.hash);
    return;
  }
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
      '<h2 id="cookie-t">Mesure d’audience</h2>' +
      '<p id="cookie-d">Nous aimerions compter les visites de façon anonyme (GoatCounter, sans cookie publicitaire). ' +
      'Refuser ne change rien au site. <a href="/confidentialite.html#cookies">En savoir plus</a></p>' +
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
  // « Demander un devis » depuis une carte de service : type de projet pré-rempli
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-type]');
    if (!a) return;
    var sel = f.elements.type, t = a.getAttribute('data-type');
    for (var i = 0; i < sel.options.length; i++) {
      if (sel.options[i].text === t) { sel.selectedIndex = i; sel.setAttribute('aria-invalid', 'false'); break; }
    }
  });
  var err = document.getElementById('err');
  var via = 'wa';
  var started = Date.now();
  var rules = {
    nom: function (v) { return v.length >= 2 && v.length <= 80 && /[A-Za-zÀ-ÿ]/.test(v); },
    type: function (v) { return v.length > 0; },
    besoin: function (v) { return v.length >= 15 && v.length <= 1500; },
    telephone: function (v) {
      if (v === '') return via !== 'db' || f.elements.email.value.trim() !== '';
      return v.length <= 30 && v.replace(/\D/g, '').length >= 8 && /^[\d\s+().-]+$/.test(v);
    },
    email: function (v) {
      if (v === '') return via !== 'db' || f.elements.telephone.value.trim() !== '';
      return v.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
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
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', function () {
      if (el.getAttribute('aria-invalid') === 'true') check(n);
      var other = n === 'telephone' ? 'email' : n === 'email' ? 'telephone' : null;
      if (other && f.elements[other].getAttribute('aria-invalid') === 'true') check(other);
    });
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
      telephone: f.elements.telephone.value.trim() || null,
      email: f.elements.email.value.trim() || null,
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
      (f.elements.telephone.value.trim() ? '\nMon téléphone : ' + f.elements.telephone.value.trim() : '') +
      (f.elements.email.value.trim() ? '\nMon e-mail : ' + f.elements.email.value.trim() : '') +
      '\n\nMerci de me recontacter pour un devis.';
    if (via === 'mail') {
      location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Demande de devis : ' + f.elements.type.value) + '&body=' + encodeURIComponent(t);
    } else {
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
    }
  });
})();

/* WORA Tech : animations d'apparition et en-tête au défilement */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');
  var top = document.querySelector('header.top');
  if (top && !top.querySelector('.progress')) {
    var bar = document.createElement('span');
    bar.className = 'progress';
    bar.setAttribute('aria-hidden', 'true');
    top.appendChild(bar);
  }
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      if (top) top.classList.toggle('scrolled', window.scrollY > 8);
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // lien du menu actif selon la section affichée
  var links = Array.prototype.slice.call(document.querySelectorAll('.top nav a[href^="#"]'));
  if ('IntersectionObserver' in window && links.length) {
    var map = {};
    links.forEach(function (a) { var s = document.querySelector(a.getAttribute('href')); if (s) map[s.id] = a; });
    var seen = {};
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) { seen[e.target.id] = e.isIntersecting; });
      var cur = null;
      Object.keys(map).forEach(function (id) { if (seen[id]) cur = id; });
      links.forEach(function (l) { l.removeAttribute('aria-current'); });
      if (cur) map[cur].setAttribute('aria-current', 'true');
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { spy.observe(document.getElementById(id)); });
  }

  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // groupes animés en cascade : chaque enfant arrive avec un léger décalage
  var groups = ['.sec-head', '.cards3', '.also', '.case', '.more', '.tgrid', '.steps', '.grid6', '.cta', '.quote', '.cta-line', '.more-h', '.doc', '.toc', '.faq'];
  var items = [];
  groups.forEach(function (sel) {
    document.querySelectorAll(sel).forEach(function (g) {
      var kids = g.matches('.sec-head,.cards3,.also,.more,.tgrid,.steps,.grid6,.faq') ? g.children : [g];
      Array.prototype.forEach.call(kids, function (el, i) {
        el.classList.add('rv');
        el.style.setProperty('--d', Math.min(i, 5) * 0.09 + 's');
        items.push(el);
      });
      if (g.matches('.steps')) items.push(g);
    });
  });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach(function (el) { io.observe(el); });
})();
