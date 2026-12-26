// Logique pure du minuteur (sans DOM) : testable avec node.
// Le temps restant est calculé à partir d'une heure de fin, pas en décomptant des tics :
// le minuteur reste juste même si l'onglet est en arrière-plan.

export const REGLAGES_DEFAUT = Object.freeze({ travail: 25, pause: 5, son: true, enchainer: false });

const borne = (v, min, max, defaut) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut;
};

/** Nettoie des réglages venus du formulaire ou du localStorage. */
export function normaliserReglages(brut = {}) {
  const r = brut && typeof brut === "object" ? brut : {};
  return {
    travail: borne(r.travail, 1, 90, REGLAGES_DEFAUT.travail),
    pause: borne(r.pause, 1, 30, REGLAGES_DEFAUT.pause),
    son: typeof r.son === "boolean" ? r.son : REGLAGES_DEFAUT.son,
    enchainer: typeof r.enchainer === "boolean" ? r.enchainer : REGLAGES_DEFAUT.enchainer,
  };
}

/** 1 500 000 ms → "25:00" ; arrondi à la seconde supérieure (on n'affiche 00:00 qu'à la fin). */
export function formaterTemps(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

/** Texte lisible par un lecteur d'écran : "24 minutes 30 secondes". */
export function tempsEnMots(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60), r = s % 60;
  const parts = [];
  if (m) parts.push(m + (m > 1 ? " minutes" : " minute"));
  if (r || !m) parts.push(r + (r > 1 ? " secondes" : " seconde"));
  return parts.join(" ");
}

export const dureePhase = (phase, reglages) => (phase === "pause" ? reglages.pause : reglages.travail) * 60_000;

/**
 * État : { phase: "travail" | "pause", enCours, fin (horodatage, si enCours), restant (ms, si à l'arrêt),
 *          termines (nombre de sessions de travail finies), fini (la phase vient de se terminer),
 *          dureeTravail (minutes de la session de travail en cours, pour le bilan du jour) }
 */
export function etatInitial(reglages) {
  return { phase: "travail", enCours: false, fin: null, restant: dureePhase("travail", reglages), termines: 0, fini: false, dureeTravail: reglages.travail };
}

/** vitesse : 1 en temps réel ; > 1 pour la démo accélérée (le temps « file » plus vite). */
export function restant(etat, maintenant, vitesse = 1) {
  return etat.enCours ? Math.max(0, (etat.fin - maintenant) * vitesse) : etat.restant;
}

export function demarrer(etat, maintenant, vitesse = 1) {
  if (etat.enCours) return etat;
  return { ...etat, enCours: true, fini: false, fin: maintenant + etat.restant / vitesse, restant: null };
}

export function mettreEnPause(etat, maintenant, vitesse = 1) {
  if (!etat.enCours) return etat;
  return { ...etat, enCours: false, fin: null, restant: restant(etat, maintenant, vitesse) };
}

/** Repart de zéro dans la phase en cours. */
export function reinitialiser(etat, reglages) {
  return { ...etat, enCours: false, fin: null, fini: false, restant: dureePhase(etat.phase, reglages), dureeTravail: reglages.travail };
}

/** Passe à la phase suivante (travail → pause → travail). Une session de travail finie est comptée. */
export function phaseSuivante(etat, reglages, { compter = false } = {}) {
  const phase = etat.phase === "travail" ? "pause" : "travail";
  const termines = etat.termines + (compter && etat.phase === "travail" ? 1 : 0);
  return { phase, enCours: false, fin: null, restant: dureePhase(phase, reglages), termines, fini: false, dureeTravail: reglages.travail };
}

/**
 * À appeler régulièrement. Renvoie { etat, evenement } ; evenement vaut "fin-travail" ou "fin-pause"
 * une seule fois, quand le temps arrive à zéro. Après "fin-travail", la phase passe à "pause" (à l'arrêt,
 * avec fini = true pour afficher Octave en victoire) ; idem après "fin-pause".
 */
export function avancer(etat, reglages, maintenant, vitesse = 1) {
  if (!etat.enCours || restant(etat, maintenant, vitesse) > 0) return { etat, evenement: null };
  const evenement = etat.phase === "travail" ? "fin-travail" : "fin-pause";
  const suivant = phaseSuivante(etat, reglages, { compter: true });
  return { etat: { ...suivant, fini: true }, evenement };
}

// ---------- Bilan du jour (gardé dans le navigateur, remis à zéro chaque jour) ----------

/** Date locale "AAAA-MM-JJ" (pas toISOString, qui donne la date UTC). */
export function cleJour(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/** Nettoie un bilan venu du localStorage ; un bilan d'un autre jour repart de zéro. */
export function normaliserBilan(brut, jour) {
  const b = brut && typeof brut === "object" ? brut : {};
  if (b.jour !== jour) return { jour, sessions: 0, minutes: 0 };
  const entier = (v, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };
  return { jour, sessions: entier(b.sessions, 999), minutes: entier(b.minutes, 24 * 60) };
}

/** Ajoute une session de travail terminée (durée en minutes). */
export function ajouterSession(bilan, minutes, jour) {
  const b = normaliserBilan(bilan, jour);
  return { ...b, sessions: Math.min(999, b.sessions + 1), minutes: Math.min(24 * 60, b.minutes + Math.max(0, Math.round(Number(minutes) || 0))) };
}

/** 100 → "1 h 40", 60 → "1 h", 25 → "25 min". */
export function formaterDuree(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60), r = m % 60;
  return h + " h" + (r ? " " + String(r).padStart(2, "0") : "");
}

export const ADRESSE = "https://octomalin.github.io/octo-pomodoro/";

/** Phrase affichée sous le minuteur. */
export function resumeBilan(bilan) {
  if (!bilan.sessions) return "Aujourd'hui : aucune session terminée pour l'instant.";
  const s = bilan.sessions > 1 ? "sessions" : "session";
  return `Aujourd'hui : ${bilan.sessions} ${s} · ${formaterDuree(bilan.minutes)} de concentration`;
}

/** Texte à partager. En démo accélérée, on le dit (pas de faux bilan). */
export function texteBilan(bilan, { demo = false } = {}) {
  const s = bilan.sessions > 1 ? "sessions" : "session";
  const debut = demo ? "🐙 (Démo accélérée) " : "🐙 ";
  return `${debut}Mon bilan octo-pomodoro du jour : ${bilan.sessions} ${s} de concentration, ${formaterDuree(bilan.minutes)} au total. ` +
    `Minuteur gratuit, sans compte : ${ADRESSE}`;
}

/** Pose d'Octave et message selon l'état. */
export function pose(etat) {
  if (etat.fini && etat.phase === "pause") return "victoire"; // le travail vient de se terminer
  if (etat.phase === "pause") return "clin-oeil";
  return "neutre";
}

export function message(etat, reglages = REGLAGES_DEFAUT) {
  if (etat.fini && etat.phase === "pause") return "Bravo ! Session terminée. Une petite pause ?";
  if (etat.fini && etat.phase === "travail") return "Pause finie. Prêt pour un nouveau tour ?";
  if (etat.phase === "pause") return etat.enCours ? "Pause. Lève-toi, étire tes tentacules." : `Pause de ${reglages.pause} min prête.`;
  return etat.enCours ? "Au travail. Octave veille." : `Prêt ? Lance ${reglages.travail} minute${reglages.travail > 1 ? "s" : ""} de concentration.`;
}
