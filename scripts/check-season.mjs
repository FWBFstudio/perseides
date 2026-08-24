/**
 * SAISON DES PERSÉIDES : ce que le serveur autorise.
 *
 *   npm run check:season
 *
 * Aucun appel réseau. Les bornes viennent de METEOR_SHOWERS, jamais de dates
 * recopiées ici : un test qui réécrit la source ne teste que lui-même.
 *
 * La question posée ici n'est pas « que raconte-t-on », qui relève de
 * check:event, mais « qu'a-t-on le droit de faire ».
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { CURRENT_SHOWER } from "../lib/events/showers.ts";
import { showerStatus } from "../lib/events/phase.ts";
import {
  nextSeasonYear,
  seasonState,
  seasonYear,
  wishSubmissionOpen,
} from "../lib/events/season.ts";

let passed = 0;

async function check(label, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

const JOUR = 24 * 3600 * 1000;
const debut = CURRENT_SHOWER.activeFrom.slice(0, 10);
const fin = CURRENT_SHOWER.activeTo.slice(0, 10);
const midi = (jour, decalageJours = 0) =>
  new Date(Date.parse(`${jour}T12:00:00Z`) + decalageJours * JOUR);

/* ------------------------------------------------------------------ états */

await check("avant la période : upcoming", () => {
  assert.equal(seasonState(midi(debut, -30)), "upcoming");
  assert.equal(seasonState(midi(debut, -2)), "upcoming");
});

await check("pendant la période : active", () => {
  assert.equal(seasonState(midi(debut, 1)), "active");
  assert.equal(seasonState(new Date(CURRENT_SHOWER.peak)), "active");
  assert.equal(seasonState(midi(fin, -1)), "active");
});

await check("après la période : ended", () => {
  assert.equal(seasonState(midi(fin, 2)), "ended");
  assert.equal(seasonState(midi(fin, 300)), "ended");
});

/* -------------------------------------------------------------- frontières */

await check("le premier jour de la période est actif partout", () => {
  // Midi UTC le jour d'ouverture : la soirée est atteinte dans tous les fuseaux.
  assert.equal(seasonState(midi(debut)), "active");
});

await check("le dernier jour de la période est encore actif", () => {
  assert.equal(seasonState(midi(fin)), "active");
});

await check("la saison ouvre quand le fuseau le plus en avance y entre", () => {
  /**
   * La bascule n'est pas à minuit local mais à 5 h du matin : une nuit
   * traverse minuit, donc à 2 h du matin la soirée de référence est encore
   * celle de la veille. En UTC+14, la soirée d'ouverture devient courante à
   * 6 h locales le jour J, soit J-1 à 16 h UTC.
   */
  const bascule = Date.parse(`${debut}T00:00:00Z`) - 8 * 3600 * 1000;
  assert.equal(seasonState(new Date(bascule - 3600 * 1000)), "upcoming");
  assert.equal(seasonState(new Date(bascule + 3600 * 1000)), "active");
});

await check("la saison ferme quand le fuseau le plus en retard en sort", () => {
  /**
   * Symétrique : en UTC-12, la dernière soirée cesse d'être courante à 6 h
   * locales le lendemain, soit J+1 à 18 h UTC.
   */
  const bascule = Date.parse(`${fin}T00:00:00Z`) + JOUR + 18 * 3600 * 1000;
  assert.equal(seasonState(new Date(bascule - 3600 * 1000)), "active");
  assert.equal(seasonState(new Date(bascule + 3600 * 1000)), "ended");
});

/* ------------------------------------------------------------- l'invariant */

await check("aucun fuseau ne voit une saison que le serveur refuserait", () => {
  /**
   * L'INVARIANT DU SPRINT. Une interface qui propose un geste que l'API refuse
   * est le seul vrai défaut possible ici. Le sens de l'inégalité compte : le
   * serveur peut être plus permissif que l'affichage, jamais l'inverse.
   */
  const fuseaux = [
    "Etc/GMT-14", "Pacific/Auckland", "Asia/Tokyo", "Asia/Kolkata",
    "Europe/Paris", "UTC", "America/New_York", "America/Los_Angeles",
    "Pacific/Honolulu", "Etc/GMT+12",
  ];
  // Toutes les six heures sur la période élargie, bornes comprises.
  const depart = Date.parse(`${debut}T00:00:00Z`) - 3 * JOUR;
  const arrivee = Date.parse(`${fin}T00:00:00Z`) + 3 * JOUR;
  let vus = 0;
  for (let t = depart; t <= arrivee; t += 6 * 3600 * 1000) {
    const now = new Date(t);
    const serveur = seasonState(now);
    for (const tz of fuseaux) {
      const phase = showerStatus(CURRENT_SHOWER, tz, now).phase;
      const affichageActif = phase !== "upcoming" && phase !== "ended";
      if (affichageActif) {
        assert.equal(
          serveur,
          "active",
          `${tz} affiche « ${phase} » le ${now.toISOString()} alors que le serveur dit « ${serveur} »`
        );
        vus += 1;
      }
    }
  }
  assert.ok(vus > 1000, `échantillon trop maigre : ${vus}`);
});

/* ------------------------------------------------------------------- vœux */

await check("le dépôt d'un vœu suit exactement l'état actif", () => {
  assert.equal(wishSubmissionOpen(midi(debut, -1)), false);
  assert.equal(wishSubmissionOpen(midi(debut, 1)), true);
  assert.equal(wishSubmissionOpen(new Date(CURRENT_SHOWER.peak)), true);
  assert.equal(wishSubmissionOpen(midi(fin, 2)), false);
  assert.equal(wishSubmissionOpen(midi(fin, 365)), false);
});

await check("la route de dépôt refuse hors saison, avant toute autre analyse", () => {
  const source = fs.readFileSync("app/api/wishes/route.ts", "utf8");
  const post = source.slice(source.indexOf("export async function POST"));
  const garde = post.indexOf("wishSubmissionOpen");
  assert.ok(garde !== -1, "aucun garde de saison dans le POST");
  assert.ok(
    post.includes('status: 403'),
    "le refus doit être un 403, pas un succès silencieux"
  );
  // Le garde doit précéder la lecture du corps : une requête refusée ne doit
  // déclencher ni géocodage, ni modération, ni appel à DeepL.
  for (const apres of ["request.json()", "moderateWish", "translateWish", "insertWish"]) {
    assert.ok(
      garde < post.indexOf(apres),
      `le garde de saison doit précéder ${apres}`
    );
  }
});

await await check("le handler POST répond 403 hors saison, horloge simulée", async () => {
  /**
   * LE TEST DE BOUT EN BOUT, sans attendre la fin de la saison.
   *
   * Le handler est appelé pour de vrai, avec une horloge avancée après la
   * dernière soirée. Aucun risque pour la base : le garde retourne avant la
   * lecture du corps, donc avant toute modération, traduction ou insertion,
   * ce qu'un test voisin vérifie séparément.
   *
   * ⚠️ Ce test existe parce qu'un essai manuel a été mal conduit : lancé le
   * dernier jour d'activité, il a vu la route accepter un vœu et cela a été
   * pris pour un défaut du garde. La saison n'était simplement pas terminée.
   * On ne juge pas une règle de date en se fiant à la date du jour.
   */
  const VraieDate = globalThis.Date;
  const apres = Date.parse(`${fin}T00:00:00Z`) + 5 * JOUR;
  class DateFigee extends VraieDate {
    constructor(...args) {
      if (args.length === 0) super(apres);
      else super(...args);
    }
    static now() {
      return apres;
    }
  }
  globalThis.Date = DateFigee;
  try {
    const { POST } = await import("../app/api/wishes/route.ts");
    const res = await POST(
      new Request("http://localhost/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "ceci ne doit jamais entrer", firstName: "Test" }),
      })
    );
    assert.equal(res.status, 403, "un dépôt hors saison doit être refusé");
    assert.deepEqual(await res.json(), { error: "season_closed" });
  } finally {
    globalThis.Date = VraieDate;
  }
});

check("la lecture des vœux ne dépend d'aucune saison", () => {
  const source = fs.readFileSync("app/api/wishes/route.ts", "utf8");
  const get = source.slice(source.indexOf("export async function GET"));
  assert.ok(
    !get.includes("wishSubmissionOpen") && !get.includes("seasonState"),
    "l'archive doit rester lisible en toute saison"
  );
});

/* --------------------------------------------------------------- millésime */

await check("le millésime vient des dates, jamais d'un littéral", () => {
  assert.equal(seasonYear(), Number(fin.slice(0, 4)));
  assert.equal(nextSeasonYear(), seasonYear() + 1);
  const faux = { ...CURRENT_SHOWER, activeTo: "2031-08-24T23:59:00Z" };
  assert.equal(seasonYear(faux), 2031);
});

await check("aucune date de saison n'est recopiée hors de showers.ts", () => {
  const annee = fin.slice(0, 4);
  const suspects = [];
  const parcourir = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const chemin = `${dir}/${e.name}`;
      if (e.isDirectory()) parcourir(chemin);
      else if (/\.(ts|tsx)$/.test(e.name) && chemin !== "lib/events/showers.ts") {
        const texte = fs.readFileSync(chemin, "utf8");
        // Une date complète de la période, écrite ailleurs qu'à la source.
        if (new RegExp(`["'\`][^"'\`]*${annee}-0[78]-\\d\\d`).test(texte)) {
          suspects.push(chemin);
        }
      }
    }
  };
  for (const racine of ["app", "lib", "components"]) parcourir(racine);
  assert.deepEqual(suspects, [], `dates dupliquées : ${suspects.join(", ")}`);
});

console.log(`\n${passed} vérifications passées.`);
