# 🐙 octo-pomodoro

**Un minuteur Pomodoro tout simple, avec Octave la pieuvre.** Tu lances 25 minutes de concentration, Octave veille. C'est fini ? Victoire, puis 5 minutes de pause.

👉 **Utiliser l'outil : [octomalin.github.io/octo-pomodoro](https://octomalin.github.io/octo-pomodoro/)**

![Aperçu d'octo-pomodoro sur mobile](docs/apercu.png)

## Ce que ça fait

- Un minuteur **25 min de travail / 5 min de pause**, avec un grand cadran lisible de loin.
- **Octave change de pose** : concentré pendant le travail, bras levés à la fin de la session, clin d'œil pendant la pause.
- **Durées réglables** (1 à 90 min de travail, 1 à 30 min de pause), **petit son de fin désactivable**, option pour **enchaîner** automatiquement travail et pause.
- **Ton bilan du jour** : nombre de sessions terminées et temps de concentration (« Aujourd'hui : 4 sessions · 1 h 40 »). Il est gardé dans ton navigateur et repart de zéro chaque jour. Un bouton **Copier mon bilan** (ou **Partager…** sur téléphone) te donne une phrase prête à envoyer à un ami ou à coller dans ta story.
- Le temps restant s'affiche aussi dans le titre de l'onglet, et le minuteur reste juste même si l'onglet est en arrière-plan.
- Utilisable au clavier (Espace = démarrer / suspendre) et avec un lecteur d'écran (fin de session annoncée).

## Gratuit, sans compte, sans pistage

Il n'y a **ni compte, ni serveur, ni traceur, ni IA**. La page ne contacte aucun autre site (pas même pour les polices). Tes réglages et ton bilan du jour restent dans ton navigateur (`localStorage`) et ne partent nulle part tant que tu ne copies pas toi-même le bilan ; si ton navigateur le bloque, l'outil marche quand même, les réglages valent juste pour la visite.

## Utiliser en local

```bash
git clone https://github.com/octomalin/octo-pomodoro.git
cd octo-pomodoro
python -m http.server 8000
```

Puis ouvre http://localhost:8000. Un petit serveur local est nécessaire, car les navigateurs bloquent les modules JavaScript ouverts en double-cliquant sur le fichier.

### Mode démo accéléré

Ajoute `?vitesse=60` à l'adresse (ex. http://localhost:8000/?vitesse=60) : une minute passe en une seconde. Pratique pour tester ou filmer. Un badge « Démo accélérée » reste affiché tant que ce mode est actif. Dans ce mode, le bilan du jour n'est pas enregistré et le texte copié commence par « (Démo accélérée) ».

## L'héberger toi-même

C'est un site 100 % statique : GitHub Pages, Cloudflare Pages ou n'importe quel hébergeur fait l'affaire.

## Comment Octave l'a construit

Prompt de départ donné à Claude :

> Crée une page web statique, sans serveur ni build, mobile d'abord et accessible : un minuteur Pomodoro 25/5 réglable avec ma mascotte Octave la pieuvre, qui est concentrée pendant le travail, fait un clin d'œil pendant la pause et lève les bras à la fin. Son discret désactivable, réglages gardés dans le navigateur, aucun compte, aucun pistage, aucune requête réseau. Interface en français.

Ensuite : un calcul du temps basé sur l'heure de fin (et pas sur un décompte, qui dérive quand l'onglet est en arrière-plan), un mode démo accéléré pour filmer, 14 tests automatiques dans un navigateur headless, et réglages à la main. Plus tard, le bilan du jour à partager (21 tests, accessibilité vérifiée avec axe-core). 🐙

## Tests

```bash
python -m http.server 8765 &
npm install playwright axe-core   # une seule fois (axe-core facultatif)
node tests/test.mjs
```

---

Licence [MIT](LICENSE) · Fait par [Octomalin](https://github.com/octomalin) · Suivre Octave sur [Instagram](https://www.instagram.com/octomalin) et [TikTok](https://www.tiktok.com/@octomalin)
