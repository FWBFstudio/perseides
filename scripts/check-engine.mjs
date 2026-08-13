/**
 * Non-régression du moteur de recommandation.
 *
 *   npm run check:engine
 *
 * Deux familles de contrôles. D'abord les propriétés que la fonction de valeur
 * doit tenir par construction : continuité, monotonicité, décroissance de
 * l'utilité marginale. Ensuite les décisions attendues sur sept lieux réels,
 * figés dans engine-fixtures.json à partir du dataset d'audit du Sprint 7.8.
 *
 * Ces contrôles existent parce que le moteur a longtemps contenu des
 * discontinuités invisibles à l'écran : une frontière à 22 minutes qui
 * concentrait les recommandations, et des paliers qui faisaient varier de 60 %
 * la valeur d'un point de qualité entre 64 et 65 sur 100.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { skyUtility, travelCost, decide } from "../lib/recommend.ts";

let passed = 0;

async function check(label, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

console.log("\nPropriétés de la fonction de valeur");

await check("le coût du trajet est continu, sans marche", () => {
  // Le défaut historique : le coût doublait entre 22 et 23 minutes.
  let precedent = travelCost(1);
  for (let t = 2; t <= 90; t += 1) {
    const c = travelCost(t);
    const saut = c - precedent;
    assert.ok(saut > 0, `le coût doit croître (${t} min)`);
    assert.ok(saut < 3, `saut de ${saut.toFixed(2)} à ${t} min : trop brutal`);
    precedent = c;
  }
});

await check("le coût du trajet a un effort marginal croissant", () => {
  const d = (t) => travelCost(t + 1) - travelCost(t);
  assert.ok(d(10) < d(30), "une minute doit coûter plus cher à 30 min qu'à 10");
  assert.ok(d(30) < d(60), "une minute doit coûter plus cher à 60 min qu'à 30");
});

await check("l'utilité du ciel croît, à rendement décroissant", () => {
  let precedent = skyUtility(0);
  let gainPrecedent = Infinity;
  for (let q = 1; q <= 100; q += 1) {
    const u = skyUtility(q);
    const gain = u - precedent;
    assert.ok(gain > 0, `l'utilité doit croître (q=${q})`);
    assert.ok(gain <= gainPrecedent + 1e-9, `rendement non décroissant à q=${q}`);
    precedent = u;
    gainPrecedent = gain;
  }
  // Un même gain vaut plus quand on part de bas que quand on part déjà haut.
  const basGain = skyUtility(40) - skyUtility(20);
  const hautGain = skyUtility(90) - skyUtility(70);
  assert.ok(basGain > hautGain, `${basGain.toFixed(1)} devrait dépasser ${hautGain.toFixed(1)}`);
});

console.log("\nDécisions sur les lieux de référence");

const fixtures = JSON.parse(
  await readFile(new URL("./engine-fixtures.json", import.meta.url), "utf8")
);

/** Reconstruit les entrées attendues par `decide()` depuis un cas figé. */
function spot(quality, mpsas, distanceKm) {
  return {
    lat: 0,
    lon: 0,
    distanceKm,
    bearing: 0,
    light: { ratio: 0, mpsas },
    weather: { meanCloudCover: 0, totalPrecipitation: 0 },
    weatherHours: [],
    scoring: { quality, lightScore: 0, skyScore: 1 },
    window: { start: "00:00", end: "05:00", wholeNight: false, peak: "03:00" },
  };
}

for (const cas of fixtures) {
  await check(`${cas.lieu} : décision « ${cas.attendu.decision} »`, () => {
    const current = spot(cas.current.quality, cas.current.mpsas, 0);
    const candidats = cas.candidates.map((c) => spot(c.q, c.mpsas, c.km));
    const { decision, picks } = decide(candidats, current);
    assert.equal(decision, cas.attendu.decision, `décision inattendue pour ${cas.lieu}`);
    const balanced = picks.find((p) => p.role === "balanced");
    if (decision === "move") {
      assert.ok(balanced, "un compromis doit être retenu en mode déplacement");
      // Aucune destination dominée : invariant tenu sur l'ensemble du dataset.
      const dominee = candidats.some(
        (c) =>
          c.distanceKm <= balanced.assessed.spot.distanceKm &&
          c.scoring.quality >= balanced.assessed.spot.scoring.quality &&
          (c.distanceKm < balanced.assessed.spot.distanceKm ||
            c.scoring.quality > balanced.assessed.spot.scoring.quality)
      );
      assert.ok(!dominee, `${cas.lieu} : destination dominée retenue`);
      console.log(
        `      ${balanced.assessed.estMinutes} min -> ${balanced.assessed.spot.scoring.quality}/100`
      );
    } else {
      assert.equal(balanced, undefined, "aucun compromis ne doit être retenu");
    }
  });
}

console.log("\nGarde-fous de non-régression");

await check("aucun seuil de distance ne subsiste dans la valeur du déplacement", async () => {
  // La double frontière à 22 minutes a été retirée au Sprint 7.8 : le seuil
  // ne survit que pour le rôle « meilleur cadre local », qui est une autre
  // question que la valeur d'un déplacement.
  const source = await readFile(new URL("../lib/recommend.ts", import.meta.url), "utf8");
  for (const interdit of ["localTripMinutes", "localCostDiscount", "minGainFar", "minGainLocal"]) {
    assert.ok(!source.includes(interdit), `${interdit} ne doit pas réapparaître`);
  }
});

console.log(`\n${passed} vérifications passées.\n`);
