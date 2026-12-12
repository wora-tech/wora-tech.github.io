# WORA Tech

Site vitrine WORA Tech. Adresse officielle : https://wora-tech.com (hébergement OVH « Perso »).
L'ancienne adresse https://wora-tech.github.io/ reste publiée par GitHub Pages et renvoie Google vers wora-tech.com.

- `index.html` : page d'accueil
- `confidentialite.html`, `conditions.html` : pages légales
- `404.html` : page d'erreur personnalisée
- `assets/css/site.css`, `assets/js/site.js` : styles et scripts communs (formulaire, bandeau de consentement, statistiques GoatCounter)
- `assets/img/` : images en WebP, `assets/fonts/` : police Plus Jakarta Sans hébergée sur le site
- `sitemap.xml`, `robots.txt`, `site.webmanifest`
- `.htaccess` : configuration Apache pour OVH (HTTPS, www vers sans www, page 404, en-têtes de sécurité, cache)

## Mise en ligne sur OVH

L'hébergement OVH est relié à ce dépôt (Multisite › Git, branche `main`, dossier `www`).
Un webhook GitHub prévient OVH à chaque push sur `main` : toute modification fusionnée est en ligne
sur https://wora-tech.com en quelques minutes, sans FTP. En cas de souci : OVH › Multisite › … ›
« Informations du dernier déploiement », ou « Déployer Git » pour relancer à la main.

Aucune clé ni aucun secret ne doit être placé dans ce dépôt : tout ce qui est ici est public.
