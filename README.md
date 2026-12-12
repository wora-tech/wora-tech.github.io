# WORA Tech

Site vitrine WORA Tech. Adresse officielle : https://wora-tech.com (hébergement OVH « Perso »).
Le dépôt reste publié sur https://wora-tech.github.io/ en attendant la mise en ligne chez OVH.

- `index.html` : page d'accueil
- `confidentialite.html`, `conditions.html` : pages légales
- `404.html` : page d'erreur personnalisée
- `assets/css/site.css`, `assets/js/site.js` : styles et scripts communs (formulaire, bandeau de consentement, statistiques GoatCounter)
- `assets/img/` : images en WebP, `assets/fonts/` : police Plus Jakarta Sans hébergée sur le site
- `sitemap.xml`, `robots.txt`, `site.webmanifest`
- `.htaccess` : configuration Apache pour OVH (HTTPS, www vers sans www, page 404, en-têtes de sécurité, cache)

## Mise en ligne sur OVH

Envoyer dans le dossier `www/` de l'hébergement (FTP ou explorateur OVH) tout le contenu du dépôt
sauf `.git/`, `supabase/` et `README.md`. Les fichiers commençant par un point (`.htaccess`,
`.well-known/`) doivent être envoyés aussi : activer l'affichage des fichiers cachés dans le logiciel FTP.

Aucune clé ni aucun secret ne doit être placé dans ce dépôt : tout ce qui est ici est public.
