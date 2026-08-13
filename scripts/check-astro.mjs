/**
 * Vérifications astronomiques, sans dépendance ni runner de test.
 *
 *   npm run check:astro
 *
 * Ces contrôles existent parce qu'une erreur de convention d'azimut ou de
 * signe ne se voit pas à l'écran : elle produit une direction plausible mais
 * fausse. Le globe du ciel des vœux avait déjà connu une inversion est-ouest
 * qu'aucun test « le point le plus proche » n'aurait détectée. D'où le
 * contrôle explicite ci-dessous sur des directions connues.
 *
 * Exécuté avec le type-stripping de Node, sur des modules sans alias.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  equatorialToHorizontal,
  azimuthToCardinal,
  greenwichSiderealTime,
} from "../lib/astro/horizontal.ts";
import { CURRENT_SHOWER, radiantAt } from "../lib/events/showers.ts";

const DEG = Math.PI / 180;
let passed = 0;

async function check(label, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

function radiantFor(lat, lon, iso) {
  const date = new Date(iso);
  const { ra, dec } = radiantAt(CURRENT_SHOWER, date);
  const p = equatorialToHorizontal(ra, dec, lat, lon, date);
  return { ...p, cardinal: azimuthToCardinal(p.azimuth) };
}

console.log("\nConvention d'azimut (0 = nord, 90 = est)");

await check("un astre à l'est se lit E, un astre à l'ouest se lit W", () => {
  // Sur l'équateur céleste, un angle horaire de -90° place l'astre plein est
  // (il se lève), +90° plein ouest (il se couche). Ce test échoue bruyamment
  // si les deux sont inversés, ce qui est exactement le défaut recherché.
  const lat = 50.4;
  const lon = 3.35;
  const date = new Date("2026-08-12T22:00:00Z");
  const lst = greenwichSiderealTime(date) + lon;
  const at = (hourAngle) => {
    const ra = (((lst - hourAngle) % 360) + 360) % 360;
    return equatorialToHorizontal(ra, 0, lat, lon, date);
  };
  assert.equal(azimuthToCardinal(at(-90).azimuth), "E", "est attendu");
  assert.equal(azimuthToCardinal(at(90).azimuth), "W", "ouest attendu");
  assert.equal(azimuthToCardinal(at(0).azimuth), "S", "sud au méridien");
  assert.ok(Math.abs(at(-90).azimuth - 90) < 0.5);
  assert.ok(Math.abs(at(90).azimuth - 270) < 0.5);
});

await check("Polaris culmine à la hauteur de la latitude, plein nord", () => {
  // Repère indépendant : la hauteur de l'étoile polaire vaut la latitude à
  // moins d'un degré près, et son azimut est proche de zéro.
  for (const lat of [43.3, 48.86, 50.4]) {
    const p = equatorialToHorizontal(37.95, 89.264, lat, 3.0, new Date("2026-08-12T22:00:00Z"));
    assert.ok(
      Math.abs(p.altitude - lat) < 1,
      `hauteur ${p.altitude.toFixed(2)} attendue proche de ${lat}`
    );
    const ecartAuNord = Math.min(p.azimuth, 360 - p.azimuth);
    assert.ok(ecartAuNord < 2, `azimut ${p.azimuth.toFixed(1)} attendu proche du nord`);
  }
});

await check("les huit points cardinaux se répartissent correctement", () => {
  const attendus = [
    [0, "N"], [45, "NE"], [90, "E"], [135, "SE"],
    [180, "S"], [225, "SW"], [270, "W"], [315, "NW"],
    [359, "N"], [-45, "NW"],
  ];
  for (const [deg, attendu] of attendus) {
    assert.equal(azimuthToCardinal(deg), attendu, `${deg}° attendu ${attendu}`);
  }
});

console.log("\nRadiant des Perséides, nuit du 12 au 13 août 2026");

await check("Nord de la France : radiant au nord puis au nord-est, en montant", () => {
  const lat = 50.4;
  const lon = 3.35;
  const heures = [
    ["22:00", "2026-08-12T20:00:00Z"],
    ["00:00", "2026-08-12T22:00:00Z"],
    ["02:00", "2026-08-13T00:00:00Z"],
    ["04:00", "2026-08-13T02:00:00Z"],
  ];
  let precedente = -Infinity;
  for (const [label, iso] of heures) {
    const r = radiantFor(lat, lon, iso);
    console.log(
      `      ${label}  az ${r.azimuth.toFixed(1).padStart(5)}°  alt ${r.altitude.toFixed(1).padStart(5)}°  ${r.cardinal}`
    );
    // Le radiant des Perséides est circumpolaire à cette latitude : il reste
    // dans le quadrant nord-est et s'élève au fil de la nuit.
    assert.ok(["N", "NE"].includes(r.cardinal), `${label} : ${r.cardinal} inattendu`);
    assert.ok(r.altitude > 15, `${label} : hauteur ${r.altitude.toFixed(1)} trop basse`);
    assert.ok(r.altitude > precedente, `${label} : la hauteur devrait croître`);
    precedente = r.altitude;
  }
  // Vers 4 h, le radiant approche les deux tiers du ciel, comme l'annonce
  // l'IMO pour 2026.
  const fin = radiantFor(lat, lon, "2026-08-13T02:00:00Z");
  assert.ok(fin.altitude > 50 && fin.altitude < 70, `4 h : ${fin.altitude.toFixed(1)}°`);
});

await check("Paris : même cohérence", () => {
  const r = radiantFor(48.8566, 2.3522, "2026-08-13T00:00:00Z");
  assert.ok(["N", "NE"].includes(r.cardinal), `cardinal ${r.cardinal}`);
  assert.ok(r.altitude > 30 && r.altitude < 60, `hauteur ${r.altitude.toFixed(1)}`);
});

await check("Sydney : radiant sous l'horizon toute la nuit", () => {
  for (const iso of [
    "2026-08-12T10:00:00Z",
    "2026-08-12T14:00:00Z",
    "2026-08-12T18:00:00Z",
  ]) {
    const r = radiantFor(-33.8688, 151.2093, iso);
    assert.ok(r.altitude < 0, `${iso} : hauteur ${r.altitude.toFixed(1)} attendue négative`);
  }
});

console.log("\nGuidage : aucune direction de visée n'est calculée");

await check("le module radiant n'expose plus de direction de regard", async () => {
  // Garde-fou de non-régression : la règle « azimut du radiant + 40° »
  // produisait un point cardinal impératif qu'aucune source ne justifie.
  // Lecture de la source plutôt qu'import : ce module utilise l'alias « @/ »
  // que Node ne résout pas hors du bundler.
  const source = await readFile(
    new URL("../lib/astro/radiant.ts", import.meta.url),
    "utf8"
  );
  for (const interdit of ["viewingDirection", "offRadiantDeg"]) {
    assert.ok(
      !source.includes(`export function ${interdit}`) &&
        !source.includes(`${interdit}:`),
      `${interdit} ne doit pas réapparaître dans radiant.ts`
    );
  }
  const guidance = await readFile(
    new URL("../components/ShowerGuidance.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(
    !guidance.includes("viewingCardinal"),
    "l'interface ne doit plus consommer de direction de visée"
  );
});

await check("un décalage d'azimut n'est pas un écart angulaire", () => {
  // Démonstration chiffrée de l'erreur corrigée : 40° d'azimut donnent un
  // écart réel qui s'effondre quand le radiant monte.
  const separation = (az1, alt1, az2, alt2) =>
    Math.acos(
      Math.sin(alt1 * DEG) * Math.sin(alt2 * DEG) +
        Math.cos(alt1 * DEG) * Math.cos(alt2 * DEG) * Math.cos((az1 - az2) * DEG)
    ) / DEG;
  const bas = separation(20, 22.5, 60, 45);
  const haut = separation(55, 58.9, 95, 45);
  assert.ok(bas > 35, `radiant bas : ${bas.toFixed(1)}°`);
  assert.ok(haut < 30, `radiant haut : ${haut.toFixed(1)}°`);
  console.log(
    `      40° d'azimut valent ${bas.toFixed(1)}° d'écart réel à 22 h, ${haut.toFixed(1)}° à 4 h`
  );
});

console.log("\nGrammaire des directions");

await check("aucune forme fautive du type « vers le est »", async () => {
  const { STRINGS } = await import("../lib/i18n.ts");
  for (const [lang, t] of Object.entries(STRINGS)) {
    for (const [key, forme] of Object.entries(t.cardinalsFrom)) {
      assert.ok(forme.length > 0, `${lang}.${key} vide`);
      const phrase = t.radiantOrigin(forme, 45).toLowerCase();
      for (const faute of ["le est", "le ouest", "de le ", "du est", "du ouest"]) {
        assert.ok(!phrase.includes(faute), `${lang}.${key} : « ${faute} » dans « ${phrase} »`);
      }
    }
    assert.equal(typeof t.lookAdvice, "string", `${lang}: lookAdvice doit être une chaîne fixe`);
  }
});


console.log("\nRecoupement indépendant (suncalc)");

await check("la conversion maison retrouve le Soleil calculé par suncalc", async () => {
  // Validation croisée : la position du Soleil est calculée ici par notre
  // chaîne (temps sidéral + trigonométrie sphérique) à partir de son ascension
  // droite et de sa déclinaison, puis comparée à suncalc, bibliothèque tierce
  // qui suit un chemin de calcul entièrement différent.
  //
  // suncalc compte l'azimut depuis le SUD : la comparaison n'a de sens qu'après
  // conversion, et un écart de 180° signalerait précisément ce piège.
  const { default: SunCalc } = await import("suncalc");

  const sunEquatorial = (date) => {
    const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
    const L = 280.46 + 0.9856474 * n;
    const g = (357.528 + 0.9856003 * n) * DEG;
    const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
    const eps = (23.439 - 0.0000004 * n) * DEG;
    const ra =
      (Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / DEG + 360) % 360;
    const dec = Math.asin(Math.sin(eps) * Math.sin(lambda)) / DEG;
    return { ra, dec };
  };

  let ecartMax = 0;
  for (const [lat, lon] of [[50.4, 3.35], [48.86, 2.35], [43.3, 5.37], [-33.87, 151.21]]) {
    for (const iso of [
      "2026-08-12T06:00:00Z",
      "2026-08-12T12:00:00Z",
      "2026-08-12T16:00:00Z",
    ]) {
      const date = new Date(iso);
      const { ra, dec } = sunEquatorial(date);
      const nous = equatorialToHorizontal(ra, dec, lat, lon, date);
      const ref = SunCalc.getPosition(date, lat, lon);
      const refAlt = (ref.altitude * 180) / Math.PI;
      const refAz = ((ref.azimuth * 180) / Math.PI + 180 + 360) % 360;
      const dAlt = Math.abs(nous.altitude - refAlt);
      const dAz = Math.min(
        Math.abs(nous.azimuth - refAz),
        360 - Math.abs(nous.azimuth - refAz)
      );
      ecartMax = Math.max(ecartMax, dAlt, dAz);
      assert.ok(dAlt < 0.5, `hauteur : écart ${dAlt.toFixed(2)}° à ${lat}/${lon} ${iso}`);
      assert.ok(dAz < 0.5, `azimut : écart ${dAz.toFixed(2)}° à ${lat}/${lon} ${iso}`);
    }
  }
  console.log(`      écart maximal sur 12 points : ${ecartMax.toFixed(2)}°`);
});


console.log("\nHeures locales du lieu analysé");

await check("une heure locale se convertit selon le décalage du lieu", async () => {
  // Le moteur a longtemps interprété toutes les heures en Europe/Paris, ce qui
  // décalait les créneaux annoncés partout ailleurs.
  const { localDate } = await import("../lib/providers/moon.ts");
  const cas = [
    ["Europe/Paris en août", 7200, "2026-08-13T02:00", "2026-08-13T00:00:00.000Z"],
    ["America/New_York en août", -14400, "2026-08-13T02:00", "2026-08-13T06:00:00.000Z"],
    ["Asia/Tokyo", 32400, "2026-08-13T02:00", "2026-08-12T17:00:00.000Z"],
    ["Atlantic/Reykjavik", 0, "2026-08-13T02:00", "2026-08-13T02:00:00.000Z"],
    ["Australia/Sydney", 36000, "2026-08-13T02:00", "2026-08-12T16:00:00.000Z"],
  ];
  for (const [nom, offset, local, attendu] of cas) {
    assert.equal(localDate(local, offset).toISOString(), attendu, nom);
  }
});

await check("une fenêtre nocturne est calculée dans le fuseau demandé", async () => {
  const { tonightWindow } = await import("../lib/providers/weather.ts");
  // Un même instant donne des heures locales très différentes selon le fuseau,
  // et donc des nuits d'observation différentes.
  const instant = new Date("2026-08-13T23:30:00Z");
  // Paris : 1 h 30 du matin le 14, donc encore la nuit du 13 au 14.
  const paris = tonightWindow("Europe/Paris", instant);
  assert.equal(paris.start, "2026-08-13T22:00");
  // Tokyo : 8 h 30 du matin le 14, la nuit d'observation visée est la suivante.
  const tokyo = tonightWindow("Asia/Tokyo", instant);
  assert.equal(tokyo.start, "2026-08-14T22:00");
  // New York : 19 h 30 le 13, la soirée commence.
  const newYork = tonightWindow("America/New_York", instant);
  assert.equal(newYork.start, "2026-08-13T22:00");
  for (const w of [paris, tokyo, newYork]) {
    assert.ok(w.end.endsWith("T05:00"), "la nuit se termine à 5 h locales");
  }
});


console.log("\nContinuité de la nuit d'observation");

await check("une nuit reste la même de part et d'autre de minuit", async () => {
  // Régression corrigée au Sprint 8.3 : consulté à 3 h du matin, le moteur
  // décrivait la nuit SUIVANTE alors que l'utilisateur était en train
  // d'observer. Ce test échoue si ce comportement revient.
  const { tonightWindow } = await import("../lib/providers/weather.ts");
  const memeNuit = [
    ["12 août 21:00", "2026-08-12T19:00:00Z"],
    ["12 août 23:30", "2026-08-12T21:30:00Z"],
    ["13 août 00:30", "2026-08-12T22:30:00Z"],
    ["13 août 03:00", "2026-08-13T01:00:00Z"],
    ["13 août 05:00", "2026-08-13T03:00:00Z"],
  ];
  for (const [nom, iso] of memeNuit) {
    const w = tonightWindow("Europe/Paris", new Date(iso));
    assert.equal(w.start, "2026-08-12T22:00", `${nom} doit rester sur la nuit du 12`);
    assert.equal(w.end, "2026-08-13T05:00", `${nom} doit finir le 13 au matin`);
  }
});

await check("la nuit bascule une fois le matin venu", async () => {
  const { tonightWindow } = await import("../lib/providers/weather.ts");
  for (const [nom, iso] of [
    ["13 août 06:00", "2026-08-13T04:00:00Z"],
    ["13 août 08:00", "2026-08-13T06:00:00Z"],
    ["13 août 14:00", "2026-08-13T12:00:00Z"],
  ]) {
    const w = tonightWindow("Europe/Paris", new Date(iso));
    assert.equal(w.start, "2026-08-13T22:00", `${nom} doit viser la nuit suivante`);
  }
});

await check("la bascule suit le fuseau du lieu, pas celui du serveur", async () => {
  const { tonightWindow, localHour } = await import("../lib/providers/weather.ts");
  // Un même instant : 3 h du matin à Paris, mais 21 h la veille à New York.
  const instant = new Date("2026-08-13T01:00:00Z");
  assert.equal(localHour("Europe/Paris", instant), 3);
  assert.equal(localHour("America/New_York", instant), 21);
  assert.equal(tonightWindow("Europe/Paris", instant).start, "2026-08-12T22:00");
  assert.equal(tonightWindow("America/New_York", instant).start, "2026-08-12T22:00");
  // À Tokyo il est déjà 10 h du matin : la nuit visée est celle qui vient.
  assert.equal(localHour("Asia/Tokyo", instant), 10);
  assert.equal(tonightWindow("Asia/Tokyo", instant).start, "2026-08-13T22:00");
});


await check("la position dans la nuit place correctement soir, matin et journée", async () => {
  const { nightMinutes } = await import("../lib/providers/weather.ts");
  // Le soir précède le matin, qui suit minuit sans discontinuité.
  assert.equal(nightMinutes(22, 0), 22 * 60);
  assert.equal(nightMinutes(23, 30), 23 * 60 + 30);
  assert.ok(nightMinutes(0, 30) > nightMinutes(23, 30), "minuit suit 23 h 30");
  assert.ok(nightMinutes(3, 0) > nightMinutes(0, 30), "3 h suit minuit");
  assert.equal(nightMinutes(5, 0), 29 * 60);
  // En journée, la nuit décrite est celle qui vient : aucune position.
  for (const h of [6, 9, 14, 18, 21]) {
    assert.equal(nightMinutes(h, 0), null, `${h} h est en journée`);
  }
});

console.log(`\n${passed} vérifications passées.\n`);
