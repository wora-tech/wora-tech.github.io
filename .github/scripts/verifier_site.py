"""WORA Tech : contrôle du site avant mise en ligne.

Lancé par GitHub Actions sur chaque PR et chaque push sur main.
Vérifie, sans rien télécharger : titres et descriptions, liens et fichiers internes,
données structurées (JSON-LD), textes alternatifs, sitemap, absence de clés secrètes.
Usage : python3 .github/scripts/verifier_site.py [dossier]
"""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote

RACINE = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
DOMAINE = "https://wora-tech.com"
PAGES = ["index.html", "404.html", "confidentialite.html", "conditions.html", "merci.html"]
erreurs = []


def erreur(page, msg):
    erreurs.append(f"{page} : {msg}")


class Lecteur(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids, self.liens, self.imgs, self.jsonld = set(), [], [], []
        self.titre, self.description, self.canonical = None, None, None
        self._dans_titre = self._dans_jsonld = False
        self._buf = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            if a["id"] in self.ids:
                self.liens.append(("__doublon__", a["id"]))
            self.ids.add(a["id"])
        if tag == "title":
            self._dans_titre, self._buf = True, ""
        elif tag == "meta" and a.get("name") == "description":
            self.description = a.get("content", "")
        elif tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        elif tag == "script" and a.get("type") == "application/ld+json":
            self._dans_jsonld, self._buf = True, ""
        if tag == "img":
            self.imgs.append(a)
        for attr in ("href", "src"):
            if a.get(attr) and tag in ("a", "link", "script", "img", "source"):
                self.liens.append((attr, a[attr]))

    def handle_endtag(self, tag):
        if tag == "title" and self._dans_titre:
            self.titre, self._dans_titre = self._buf.strip(), False
        elif tag == "script" and self._dans_jsonld:
            self.jsonld.append(self._buf)
            self._dans_jsonld = False

    def handle_data(self, data):
        if self._dans_titre or self._dans_jsonld:
            self._buf += data


lus = {}
for page in PAGES:
    chemin = RACINE / page
    if not chemin.exists():
        erreur(page, "page manquante")
        continue
    p = Lecteur()
    p.feed(chemin.read_text(encoding="utf-8"))
    lus[page] = p

titres = {}
for page, p in lus.items():
    if not p.titre:
        erreur(page, "pas de <title>")
    else:
        titres.setdefault(p.titre, []).append(page)
    if not p.description or len(p.description) < 50:
        erreur(page, "meta description absente ou trop courte (50 caractères minimum)")
    elif len(p.description) > 200:
        erreur(page, f"meta description trop longue ({len(p.description)} caractères, 200 maximum)")
    if page != "404.html" and (not p.canonical or not p.canonical.startswith(DOMAINE)):
        erreur(page, "lien canonical absent ou hors de wora-tech.com")
    for img in p.imgs:
        if "alt" not in img:
            erreur(page, f"image sans attribut alt : {img.get('src')}")
    for bloc in p.jsonld:
        try:
            json.loads(bloc)
        except ValueError as e:
            erreur(page, f"JSON-LD invalide : {e}")
    for attr, url in p.liens:
        if attr == "__doublon__":
            erreur(page, f"id en double : {url}")
            continue
        u = urlparse(url)
        if u.scheme in ("mailto", "tel", "data", "javascript") or (u.scheme and u.netloc not in ("wora-tech.com", "")):
            continue
        if u.scheme == "http":
            erreur(page, f"lien non sécurisé (http) : {url}")
        cible = page if not u.path else unquote(u.path).lstrip("/")
        if u.path and not u.path.startswith("/"):
            cible = str((Path(page).parent / unquote(u.path)))
        if cible == "":
            cible = "index.html"
        if cible.endswith("/"):
            cible += "index.html"
        if not (RACINE / cible).is_file():
            erreur(page, f"fichier introuvable : {url}")
            continue
        if u.fragment and cible in lus and u.fragment not in lus[cible].ids:
            erreur(page, f"ancre introuvable : {url}")

for titre, pages in titres.items():
    if len(pages) > 1:
        erreur(", ".join(pages), f"même titre « {titre} »")

# sitemap : chaque adresse doit correspondre à un fichier
sitemap = (RACINE / "sitemap.xml").read_text(encoding="utf-8")
for loc in re.findall(r"<loc>(.*?)</loc>", sitemap):
    chemin = urlparse(loc).path.lstrip("/") or "index.html"
    if not loc.startswith(DOMAINE) or not (RACINE / chemin).is_file():
        erreur("sitemap.xml", f"adresse sans fichier : {loc}")
if "Sitemap: https://wora-tech.com/sitemap.xml" not in (RACINE / "robots.txt").read_text(encoding="utf-8"):
    erreur("robots.txt", "lien vers le sitemap manquant")

# clés secrètes : rien de privé ne doit être publié
MOTIFS = [r"sb_secret_[A-Za-z0-9_-]{10,}", r"\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}",
          r"eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}", r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
          r"\bsk_(live|test)_[A-Za-z0-9]{10,}", r"AKIA[0-9A-Z]{16}"]
for f in RACINE.rglob("*"):
    if ".git" in f.parts or not f.is_file() or f.suffix.lower() in (".webp", ".png", ".jpg", ".ico", ".woff2", ".zip"):
        continue
    texte = f.read_text(encoding="utf-8", errors="ignore")
    for motif in MOTIFS:
        if re.search(motif, texte):
            erreur(str(f.relative_to(RACINE)), "ressemble à une clé secrète : à retirer du dépôt")
for interdit in (".env",):
    if (RACINE / interdit).exists():
        erreur(interdit, "fichier de secrets présent dans le dépôt")

if erreurs:
    print(f"{len(erreurs)} problème(s) trouvé(s) :")
    for e in erreurs:
        print(" -", e)
    sys.exit(1)
print(f"Site OK : {len(lus)} pages vérifiées, aucun problème.")
