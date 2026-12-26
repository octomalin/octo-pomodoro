// Tests : serveur local sur le port 8765 (python -m http.server 8765), puis node tests/test.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import {
  normaliserReglages, formaterTemps, tempsEnMots, etatInitial, demarrer, mettreEnPause,
  restant, avancer, pose, message, cleJour, normaliserBilan, ajouterSession, formaterDuree,
  resumeBilan, texteBilan, reinitialiser,
} from "../js/minuteur.js";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// axe-core est facultatif (npm install axe-core) : sans lui, le test d'accessibilité est sauté.
let axeSource = null;
try { axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"); } catch { /* sauté */ }

const URL = process.env.URL || "http://localhost:8765/";
let n = 0;
const ok = (m) => console.log(`✔ ${++n}. ${m}`);

// 1. Logique pure
assert.deepEqual(normaliserReglages({ travail: "0", pause: 99, son: "oui" }), { travail: 1, pause: 30, son: true, enchainer: false });
assert.deepEqual(normaliserReglages(null), { travail: 25, pause: 5, son: true, enchainer: false });
ok("réglages bornés (1-90 / 1-30) et valeurs par défaut");
assert.equal(formaterTemps(25 * 60_000), "25:00");
assert.equal(formaterTemps(59_001), "01:00");
assert.equal(formaterTemps(0), "00:00");
assert.equal(tempsEnMots(90_000), "1 minute 30 secondes");
ok("formatage du temps (chiffres et mots)");
{
  const r = normaliserReglages({});
  let e = demarrer(etatInitial(r), 0);
  e = mettreEnPause(e, 60_000);
  assert.equal(restant(e, 999_999), 24 * 60_000);
  e = demarrer(e, 100_000);
  assert.equal(avancer(e, r, 100_000 + 24 * 60_000 - 1).evenement, null);
  const fin = avancer(e, r, 100_000 + 24 * 60_000);
  assert.equal(fin.evenement, "fin-travail");
  assert.equal(fin.etat.phase, "pause");
  assert.equal(fin.etat.termines, 1);
  assert.equal(pose(fin.etat), "victoire");
  assert.equal(pose(demarrer(fin.etat, 0)), "clin-oeil");
  const finPause = avancer(demarrer(fin.etat, 0), r, 5 * 60_000);
  assert.equal(finPause.evenement, "fin-pause");
  assert.equal(finPause.etat.termines, 1);
  assert.equal(pose(finPause.etat), "neutre");
  assert.match(message(finPause.etat), /nouveau tour/);
}
ok("cycle travail → victoire → pause (clin d'œil) → travail, pause/reprise exacte");

// Bilan du jour (logique pure)
assert.equal(cleJour(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
assert.deepEqual(normaliserBilan({ jour: "2026-01-04", sessions: 7, minutes: 175 }, "2026-01-05"), { jour: "2026-01-05", sessions: 0, minutes: 0 });
assert.deepEqual(normaliserBilan({ jour: "2026-01-05", sessions: "3", minutes: -4 }, "2026-01-05"), { jour: "2026-01-05", sessions: 3, minutes: 0 });
assert.deepEqual(normaliserBilan("n'importe quoi", "2026-01-05"), { jour: "2026-01-05", sessions: 0, minutes: 0 });
{
  let b = normaliserBilan(null, "2026-01-05");
  for (let i = 0; i < 4; i++) b = ajouterSession(b, 25, "2026-01-05");
  assert.deepEqual(b, { jour: "2026-01-05", sessions: 4, minutes: 100 });
  assert.equal(resumeBilan(b), "Aujourd'hui : 4 sessions · 1 h 40 de concentration");
  assert.match(texteBilan(b), /^🐙 Mon bilan octo-pomodoro du jour : 4 sessions de concentration, 1 h 40 au total\. .*https:\/\/octomalin\.github\.io\/octo-pomodoro\/$/);
  assert.match(texteBilan(b, { demo: true }), /Démo accélérée/);
  assert.deepEqual(ajouterSession(b, 25, "2026-01-06"), { jour: "2026-01-06", sessions: 1, minutes: 25 });
}
assert.equal(message(etatInitial(normaliserReglages({ travail: 1 })), normaliserReglages({ travail: 1 })), "Prêt ? Lance 1 minute de concentration.");
assert.equal(formaterDuree(25), "25 min");
assert.equal(formaterDuree(60), "1 h");
assert.equal(formaterDuree(125), "2 h 05");
assert.equal(resumeBilan({ sessions: 0, minutes: 0 }), "Aujourd'hui : aucune session terminée pour l'instant.");
{
  const r = normaliserReglages({ travail: 40 });
  assert.equal(etatInitial(r).dureeTravail, 40);
  assert.equal(reinitialiser(etatInitial(r), normaliserReglages({ travail: 15 })).dureeTravail, 15);
}
ok("bilan du jour : remise à zéro au changement de jour, cumul, durées « 1 h 40 », texte à partager (mention démo)");

// 2. Navigateur
const browser = await chromium.launch();
const erreurs = [];
const requetesExternes = [];
async function nouvellePage(opts = {}, chemin = "") {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  page.on("request", (r) => { if (!r.url().startsWith(URL)) requetesExternes.push(r.url()); });
  await page.goto(URL + chemin);
  return { ctx, page };
}

{
  const { ctx, page } = await nouvellePage({ viewport: { width: 1280, height: 900 } });
  assert.equal(await page.textContent("#temps"), "25:00");
  assert.equal(await page.getAttribute("#octave", "data-pose"), "neutre");
  assert.equal(await page.isVisible("#badge-accelere"), false);
  ok("état initial : 25:00, Octave neutre, pas de badge accéléré");

  await page.click("#demarrer");
  await page.waitForTimeout(1300);
  const t = await page.textContent("#temps");
  assert.ok(t === "24:59" || t === "24:58", "décompte réel : " + t);
  assert.equal(await page.textContent("#demarrer"), "Suspendre");
  assert.match(await page.title(), /^24:5\d · Travail/);
  await page.click("#demarrer");
  const fige = await page.textContent("#temps");
  await page.waitForTimeout(1200);
  assert.equal(await page.textContent("#temps"), fige);
  assert.equal(await page.textContent("#demarrer"), "Reprendre");
  ok("démarrer / pause / reprendre en temps réel, titre de l'onglet");

  await page.click("#reinitialiser");
  assert.equal(await page.textContent("#temps"), "25:00");
  await page.click("summary");
  await page.fill("input[name=travail]", "40");
  await page.fill("input[name=pause]", "10");
  await page.uncheck("input[name=son]");
  assert.equal(await page.textContent("#temps"), "40:00");
  await page.reload();
  assert.equal(await page.textContent("#temps"), "40:00");
  assert.equal(await page.inputValue("input[name=pause]"), "10");
  assert.equal(await page.isChecked("input[name=son]"), false);
  await page.click(".onglet[data-phase=pause]");
  assert.equal(await page.textContent("#temps"), "10:00");
  assert.equal(await page.getAttribute("#octave", "data-pose"), "clin-oeil");
  ok("réglages appliqués, gardés dans localStorage après rechargement, onglet Pause");

  await page.click("summary");
  await page.fill("input[name=travail]", "500");
  await page.press("input[name=travail]", "Tab");
  assert.equal(await page.inputValue("input[name=travail]"), "90");
  ok("valeur hors bornes corrigée (500 → 90)");
  await ctx.close();
}

{
  // localStorage bloqué : la page doit fonctionner quand même
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("bloqué"); } });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto(URL);
  await page.click("summary");
  await page.fill("input[name=travail]", "15");
  await page.press("input[name=travail]", "Tab");
  assert.equal(await page.textContent("#temps"), "15:00");
  ok("localStorage indisponible : aucun plantage, réglages valables pour la visite");
  await ctx.close();
}

{
  // Démo accélérée : ×600 → 25 min en 2,5 s
  const { ctx, page } = await nouvellePage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, "?vitesse=600");
  assert.equal(await page.isVisible("#badge-accelere"), true);
  assert.match(await page.textContent("#badge-accelere"), /×600/);
  {
    const { ctx: c2, page: p2 } = await nouvellePage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await p2.screenshot({ path: "docs/apercu.png" });
    await c2.close();
  }
  await page.click("#demarrer");
  await page.waitForFunction(() => document.querySelector("#octave").dataset.pose === "victoire", null, { timeout: 8000 });
  assert.match(await page.textContent("#message"), /Bravo/);
  assert.equal(await page.textContent("#bilan-resume"), "Aujourd'hui : 1 session · 25 min de concentration");
  assert.equal(await page.isVisible("#copier-bilan"), true);
  assert.equal(await page.textContent("#temps"), "05:00");
  await page.waitForFunction(() => /Bravo/.test(document.querySelector("#annonce").textContent));
  await page.screenshot({ path: "tests/capture-victoire.png" });
  await page.click("#demarrer");
  assert.equal(await page.getAttribute("#octave", "data-pose"), "clin-oeil");
  await page.screenshot({ path: "tests/capture-pause.png" });
  await page.waitForFunction(() => document.querySelector("#octave").dataset.pose === "neutre", null, { timeout: 8000 });
  assert.match(await page.textContent("#message"), /nouveau tour/);
  ok("démo accélérée : fin de travail → victoire + annonce, pause → clin d'œil, fin de pause → neutre");

  // clavier : Espace démarre quand le focus n'est pas sur un champ
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("Space");
  assert.equal(await page.textContent("#demarrer"), "Suspendre");
  ok("raccourci Espace = démarrer / suspendre");

  const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(largeur <= 390, "défilement horizontal : " + largeur);
  ok("mobile 390 px : pas de défilement horizontal");
  await ctx.close();
}

{
  // Enchaînement automatique
  const { ctx, page } = await nouvellePage({}, "?vitesse=600");
  await page.click("summary");
  await page.check("input[name=enchainer]");
  await page.click("#demarrer");
  await page.waitForFunction(() => document.querySelector("#demarrer").textContent === "Suspendre" && document.body.dataset.phase === "pause", null, { timeout: 8000 });
  ok("option « enchaîner » : la pause démarre toute seule");
  await ctx.close();
}

{
  // Bilan du jour en temps réel simulé : la fin de session est enregistrée, survit au rechargement, se copie
  const { ctx, page } = await nouvellePage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  assert.equal(await page.isVisible("#bilan-actions"), false);
  await page.click("summary");
  await page.fill("input[name=travail]", "1");
  await page.press("input[name=travail]", "Tab");
  await page.click("summary");
  // On avance l'horloge : Date.now décalé de 61 s (le minuteur se cale sur l'heure de fin).
  await page.click("#demarrer");
  await page.evaluate(() => { const vrai = Date.now; Date.now = () => vrai() + 61_000; });
  await page.waitForFunction(() => document.querySelector("#octave").dataset.pose === "victoire", null, { timeout: 5000 });
  assert.equal(await page.textContent("#bilan-resume"), "Aujourd'hui : 1 session · 1 min de concentration");
  const stocke = await page.evaluate(() => JSON.parse(localStorage.getItem("octo-pomodoro.bilan")));
  assert.equal(stocke.sessions, 1);
  assert.equal(stocke.minutes, 1);
  await page.reload();
  assert.equal(await page.textContent("#bilan-resume"), "Aujourd'hui : 1 session · 1 min de concentration");
  ok("bilan enregistré à la fin d'une vraie session et gardé après rechargement");

  await page.click("#copier-bilan");
  await page.waitForFunction(() => /copié/i.test(document.querySelector("#annonce").textContent));
  const presse = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(presse, /^🐙 Mon bilan octo-pomodoro du jour : 1 session de concentration, 1 min au total\./);
  assert.doesNotMatch(presse, /Démo/);
  assert.equal(await page.isVisible("#bilan-texte"), true);
  await page.screenshot({ path: "tests/capture-bilan.png" });
  ok("« Copier mon bilan » : texte dans le presse-papiers, affiché aussi à l'écran");

  // Un bilan d'hier est ignoré
  await page.evaluate(() => localStorage.setItem("octo-pomodoro.bilan", JSON.stringify({ jour: "2020-01-01", sessions: 9, minutes: 225 })));
  await page.reload();
  assert.equal(await page.textContent("#bilan-resume"), "Aujourd'hui : aucune session terminée pour l'instant.");
  ok("bilan d'un autre jour : repart de zéro");

  // Remise à zéro manuelle
  await page.evaluate((j) => localStorage.setItem("octo-pomodoro.bilan", JSON.stringify({ jour: j, sessions: 2, minutes: 50 })),
    await page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }));
  await page.reload();
  assert.equal(await page.textContent("#bilan-resume"), "Aujourd'hui : 2 sessions · 50 min de concentration");
  await page.click("summary");
  await page.click("#effacer-bilan");
  assert.equal(await page.textContent("#bilan-resume"), "Aujourd'hui : aucune session terminée pour l'instant.");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("octo-pomodoro.bilan")).sessions), 0);
  ok("« Remettre le bilan du jour à zéro »");
  await ctx.close();
}

{
  // La démo accélérée n'écrit jamais le bilan
  const { ctx, page } = await nouvellePage({}, "?vitesse=600");
  await page.click("#demarrer");
  await page.waitForFunction(() => document.querySelector("#octave").dataset.pose === "victoire", null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("octo-pomodoro.bilan")), null);
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.click("#copier-bilan");
  await page.waitForFunction(() => /copié/i.test(document.querySelector("#annonce").textContent));
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Démo accélérée/);
  ok("démo accélérée : bilan jamais enregistré, texte copié marqué « Démo accélérée »");
  await ctx.close();
}

if (axeSource) {
  // Accessibilité (axe-core) avec le bilan visible
  const { ctx, page } = await nouvellePage({ bypassCSP: true }, "?vitesse=600");
  await page.click("#demarrer");
  await page.waitForFunction(() => document.querySelector("#octave").dataset.pose === "victoire", null, { timeout: 8000 });
  await page.click("summary");
  await page.addScriptTag({ content: axeSource });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
  assert.deepEqual(r.violations.map((v) => v.id + " : " + v.nodes.length), [], "violations axe");
  ok("axe-core : 0 violation (bilan et réglages ouverts)");
  await ctx.close();
} else {
  console.log("– test axe-core sauté (npm install axe-core pour le lancer)");
}

await browser.close();
assert.deepEqual(requetesExternes, [], "requêtes externes : " + requetesExternes.join(", "));
ok("aucune requête vers un autre site (ni police, ni traceur)");
assert.deepEqual(erreurs, [], "erreurs JS : " + erreurs.join(" | "));
ok("aucune erreur JavaScript");
console.log(`\n${n}/${n} tests OK`);
