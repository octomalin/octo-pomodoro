# octo-pomodoro

Minuteur Pomodoro en page web statique, avec la mascotte Octave (3 poses). Aucun serveur, aucune requête réseau, aucune dépendance à l'exécution.

## Commandes

- Lancer en local : `python -m http.server 8000` puis http://localhost:8000 (`?vitesse=60` pour la démo accélérée)
- Tests : serveur sur le port 8765, puis `node tests/test.mjs` (Playwright requis, non commité).
- Pas de build, pas de dépendance npm à l'exécution.

## Arborescence

- `js/minuteur.js` : logique pure sans DOM (réglages bornés, état, démarrer / suspendre / avancer, pose d'Octave, messages)
- `js/app.js` : interface, boucle d'affichage, son (Web Audio), localStorage, raccourci Espace
- `css/pomodoro.css` : charte Octomalin (corail = travail, lagune = pause)
- `img/octave-*.svg` : poses neutre, victoire, clin-oeil (copiées de `visuels/`)
- `tests/test.mjs` : tests unitaires + navigateur headless ; produit `docs/apercu.png`

## Règles

- Le temps restant se calcule depuis une heure de fin (`fin - maintenant`), jamais en décrémentant à chaque tic.
- La CSP de `index.html` interdit toute connexion (`connect-src 'none'`) et toute ressource externe : ne pas l'élargir.
- localStorage toujours dans un try/catch ; seule la clé `octo-pomodoro.reglages` est utilisée.
- Le mode `?vitesse=` doit toujours afficher son badge « Démo accélérée ».
- Interface en français, tutoiement, accessible au clavier, mobile d'abord. Pas d'analytics.
- Pas de promesse santé ou productivité chiffrée dans les textes.
