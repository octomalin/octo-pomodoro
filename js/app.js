import {
  normaliserReglages, etatInitial, restant, demarrer, mettreEnPause, reinitialiser,
  phaseSuivante, avancer, formaterTemps, tempsEnMots, dureePhase, pose, message,
  cleJour, normaliserBilan, ajouterSession, resumeBilan, texteBilan,
} from "./minuteur.js";

const CLE = "octo-pomodoro.reglages";
const CLE_BILAN = "octo-pomodoro.bilan";
const $ = (s) => document.querySelector(s);
const el = {
  temps: $("#temps"), anneau: $("#anneau"), message: $("#message"), annonce: $("#annonce"),
  octave: $("#octave"), demarrer: $("#demarrer"), reinitialiser: $("#reinitialiser"), passer: $("#passer"),
  form: $("#form-reglages"), badge: $("#badge-accelere"),
  bilanResume: $("#bilan-resume"), bilanActions: $("#bilan-actions"), copier: $("#copier-bilan"),
  partager: $("#partager-bilan"), bilanTexte: $("#bilan-texte"), effacer: $("#effacer-bilan"),
  onglets: document.querySelectorAll(".onglet"),
};

// Démo accélérée pour filmer : ?vitesse=60 (1 minute passe en 1 seconde). Toujours signalée à l'écran.
const vitesse = (() => {
  const v = Number(new URLSearchParams(location.search).get("vitesse"));
  return Number.isFinite(v) && v > 1 ? Math.min(600, v) : 1;
})();
el.badge.hidden = vitesse === 1;
if (vitesse > 1) el.badge.textContent = `Démo accélérée ×${vitesse}`;

// Réglages : localStorage peut être absent ou bloqué (navigation privée) → on continue sans.
function chargerReglages() {
  try { return normaliserReglages(JSON.parse(localStorage.getItem(CLE) || "{}")); }
  catch { return normaliserReglages({}); }
}
function enregistrerReglages(r) {
  try { localStorage.setItem(CLE, JSON.stringify(r)); } catch { /* rien : réglages valables pour cette visite */ }
}

// Bilan du jour : en démo accélérée, il reste en mémoire (jamais enregistré) pour ne pas fausser le vrai bilan.
function chargerBilan() {
  if (vitesse > 1) return normaliserBilan({}, cleJour());
  try { return normaliserBilan(JSON.parse(localStorage.getItem(CLE_BILAN) || "{}"), cleJour()); }
  catch { return normaliserBilan({}, cleJour()); }
}
function enregistrerBilan(b) {
  if (vitesse > 1) return;
  try { localStorage.setItem(CLE_BILAN, JSON.stringify(b)); } catch { /* bilan valable pour cette visite */ }
}

let reglages = chargerReglages();
let bilan = chargerBilan();
let etat = etatInitial(reglages);
let minuterie = null;

const ALT = { neutre: "Octave, concentré", victoire: "Octave lève les tentacules : victoire !", "clin-oeil": "Octave fait un clin d'œil : c'est la pause" };

function remplirFormulaire() {
  el.form.travail.value = reglages.travail;
  el.form.pause.value = reglages.pause;
  el.form.son.checked = reglages.son;
  el.form.enchainer.checked = reglages.enchainer;
}

// Son discret, généré à la volée (pas de fichier, pas de réseau). Le contexte audio est créé au premier clic.
let audio = null;
function preparerSon() {
  if (audio) return;
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
}
function jouerSon() {
  if (!reglages.son || !audio) return;
  try {
    if (audio.state === "suspended") audio.resume();
    [0, 0.22].forEach((decalage, i) => {
      const t = audio.currentTime + decalage;
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = i ? 880 : 660;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(audio.destination);
      osc.start(t); osc.stop(t + 0.4);
    });
  } catch { /* son facultatif */ }
}

function afficher() {
  const ms = restant(etat, Date.now(), vitesse);
  const total = dureePhase(etat.phase, reglages);
  const txt = formaterTemps(ms);
  el.temps.textContent = txt;
  el.temps.setAttribute("aria-label", "Temps restant : " + tempsEnMots(ms));
  el.anneau.style.strokeDashoffset = String(100 - Math.max(0, Math.min(100, (ms / total) * 100)));
  const libelle = etat.phase === "pause" ? "Pause" : "Travail";
  document.title = etat.enCours ? `${txt} · ${libelle} — octo-pomodoro` : "octo-pomodoro · minuteur Pomodoro gratuit, sans compte";
}

function afficherTout() {
  document.body.dataset.phase = etat.phase;
  document.body.dataset.enCours = String(etat.enCours);
  el.onglets.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.phase === etat.phase)));
  const p = pose(etat);
  const src = `img/octave-${p}.svg`;
  if (!el.octave.getAttribute("src").endsWith(src)) el.octave.setAttribute("src", src);
  el.octave.alt = ALT[p];
  el.octave.dataset.pose = p;
  el.message.textContent = message(etat, reglages);
  el.demarrer.textContent = etat.enCours ? "Suspendre" : (etat.restant < dureePhase(etat.phase, reglages) ? "Reprendre" : (etat.phase === "pause" ? "Démarrer la pause" : "Démarrer"));
  afficherBilan();
  afficher();
}

function afficherBilan() {
  bilan = normaliserBilan(bilan, cleJour()); // passage à minuit : nouveau jour, nouveau bilan
  el.bilanResume.textContent = resumeBilan(bilan);
  el.bilanActions.hidden = bilan.sessions === 0;
  if (bilan.sessions === 0) el.bilanTexte.hidden = true;
}

function annoncer(texte) { el.annonce.textContent = ""; setTimeout(() => { el.annonce.textContent = texte; }, 50); }

function boucle() {
  const avant = etat;
  const { etat: suivant, evenement } = avancer(etat, reglages, Date.now(), vitesse);
  etat = suivant;
  if (evenement === "fin-travail") {
    bilan = ajouterSession(bilan, avant.dureeTravail ?? reglages.travail, cleJour());
    enregistrerBilan(bilan);
  }
  if (evenement) {
    jouerSon();
    annoncer(message(etat, reglages));
    if (reglages.enchainer) etat = demarrer(etat, Date.now(), vitesse);
    afficherTout();
  } else {
    afficher();
  }
  synchroniserMinuterie();
}

function synchroniserMinuterie() {
  if (etat.enCours && !minuterie) minuterie = setInterval(boucle, vitesse > 1 ? 50 : 250);
  if (!etat.enCours && minuterie) { clearInterval(minuterie); minuterie = null; }
}

el.demarrer.addEventListener("click", () => {
  preparerSon();
  etat = etat.enCours ? mettreEnPause(etat, Date.now(), vitesse) : demarrer(etat, Date.now(), vitesse);
  annoncer(etat.enCours ? (etat.phase === "pause" ? "Pause lancée." : "C'est parti.") : "Minuteur en pause.");
  afficherTout(); synchroniserMinuterie();
});
el.reinitialiser.addEventListener("click", () => {
  etat = reinitialiser(etat, reglages);
  annoncer("Minuteur remis à " + tempsEnMots(etat.restant) + ".");
  afficherTout(); synchroniserMinuterie();
});
el.passer.addEventListener("click", () => {
  etat = phaseSuivante(etat, reglages);
  annoncer(etat.phase === "pause" ? "Passage à la pause." : "Passage au travail.");
  afficherTout(); synchroniserMinuterie();
});
el.onglets.forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.phase === etat.phase) return;
  etat = phaseSuivante(etat, reglages);
  afficherTout(); synchroniserMinuterie();
}));

// Partage du bilan : copier (partout) ou feuille de partage du téléphone (si le navigateur la propose).
const texteAPartager = () => texteBilan(bilan, { demo: vitesse > 1 });
function montrerTexte() { el.bilanTexte.textContent = texteAPartager(); el.bilanTexte.hidden = false; }
el.copier.addEventListener("click", async () => {
  montrerTexte();
  try {
    await navigator.clipboard.writeText(texteAPartager());
    annoncer("Bilan copié. Colle-le où tu veux.");
    el.copier.textContent = "Copié ✓";
    setTimeout(() => { el.copier.textContent = "Copier mon bilan"; }, 2000);
  } catch {
    annoncer("Copie impossible ici : sélectionne le texte du bilan pour le copier.");
  }
});
el.partager.hidden = typeof navigator.share !== "function";
el.partager.addEventListener("click", async () => {
  try { await navigator.share({ title: "Mon bilan octo-pomodoro", text: texteAPartager() }); }
  catch { /* partage annulé : rien à faire */ }
});
el.effacer.addEventListener("click", () => {
  bilan = normaliserBilan({}, cleJour());
  enregistrerBilan(bilan);
  etat = { ...etat, termines: 0 };
  annoncer("Bilan du jour remis à zéro.");
  afficherTout();
});

el.form.addEventListener("submit", (e) => e.preventDefault());
el.form.addEventListener("change", () => {
  reglages = normaliserReglages({
    travail: el.form.travail.value, pause: el.form.pause.value,
    son: el.form.son.checked, enchainer: el.form.enchainer.checked,
  });
  remplirFormulaire();
  enregistrerReglages(reglages);
  // Nouvelle durée appliquée tout de suite si le minuteur n'a pas commencé ; sinon au prochain tour.
  if (!etat.enCours) etat = reinitialiser(etat, reglages);
  afficherTout();
});

document.addEventListener("keydown", (e) => {
  // Espace = démarrer / pause, sauf si on est dans un champ ou sur un bouton (comportement natif).
  if (e.code !== "Space" || e.target.closest("input, button, summary, a, textarea, select")) return;
  e.preventDefault(); el.demarrer.click();
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) boucle(); });

remplirFormulaire();
afficherTout();
