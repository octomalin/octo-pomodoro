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
 *          termines (nombre de sessions de travail finies), fini (la phase vient de se terminer) }
 */
export function etatInitial(reglages) {
  return { phase: "travail", enCours: false, fin: null, restant: dureePhase("travail", reglages), termines: 0, fini: false };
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
  return { ...etat, enCours: false, fin: null, fini: false, restant: dureePhase(etat.phase, reglages) };
}

/** Passe à la phase suivante (travail → pause → travail). Une session de travail finie est comptée. */
export function phaseSuivante(etat, reglages, { compter = false } = {}) {
  const phase = etat.phase === "travail" ? "pause" : "travail";
  const termines = etat.termines + (compter && etat.phase === "travail" ? 1 : 0);
  return { phase, enCours: false, fin: null, restant: dureePhase(phase, reglages), termines, fini: false };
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
  return etat.enCours ? "Au travail. Octave veille." : `Prêt ? Lance ${reglages.travail} minutes de concentration.`;
}
