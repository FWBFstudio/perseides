/**
 * Cycle de vie de l'événement : frontières de phase et cohérence entre fuseaux.
 *
 *   npm run check:event
 *
 * Aucun appel réseau. Les paramètres viennent de METEOR_SHOWERS, jamais de
 * dates recopiées ici : un test qui réécrit la source ne teste que lui-même.
 */

import assert from "node:assert/strict";
import { CURRENT_SHOWER } from "../lib/events/showers.ts";
import {
  formatDay,
  formatNight,
  localToUtc,
  showerStatus,
} from "../lib/events/phase.ts";

let passed = 0;

function check(label, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

/** Instant correspondant à une heure murale dans un fuseau. */
function a(timeZone, iso, heure) {
  const [an, mois, jour] = iso.split("-").map(Number);
  return localToUtc(timeZone, an, mois, jour, heure);
}

const PARIS = "Europe/Paris";
const phaseA = (tz, iso, heure) =>
  showerStatus(CURRENT_SHOWER, tz, a(tz, iso, heure)).phase;

console.log("\nFrontières de la période d'activité");

check("la veille du premier jour, la pluie n'a pas commencé", () => {
  // La nuit du 16 au 17 déborde sur le 17, mais elle reste la nuit du 16.
  assert.equal(phaseA(PARIS, "2026-07-16", 23), "upcoming");
  assert.equal(phaseA(PARIS, "2026-07-17", 3), "upcoming");
});

check("le premier soir de la période, la pluie est active", () => {
  assert.equal(phaseA(PARIS, "2026-07-17", 23), "rising");
});

check("le dernier soir de la période, la pluie est encore active", () => {
  assert.equal(phaseA(PARIS, "2026-08-24", 23), "fading");
  // Encore dehors au petit matin : toujours la nuit du 24.
  assert.equal(phaseA(PARIS, "2026-08-25", 3), "fading");
});

check("le lendemain du dernier soir, la période est terminée", () => {
  assert.equal(phaseA(PARIS, "2026-08-25", 23), "ended");
  assert.equal(phaseA(PARIS, "2026-09-10", 22), "ended");
});

console.log("\nAutour du maximum");

check("dix jours avant, l'activité monte", () => {
  assert.equal(phaseA(PARIS, "2026-08-10", 23), "rising");
});

check("le soir du maximum, c'est le pic", () => {
  assert.equal(phaseA(PARIS, "2026-08-12", 23), "peak");
});

check("au cœur de la nuit du maximum, c'est toujours le pic", () => {
  // Le point du Sprint 8.3 : à 3 h du matin on observe encore la même nuit.
  assert.equal(phaseA(PARIS, "2026-08-13", 3), "peak");
  assert.equal(phaseA(PARIS, "2026-08-13", 4), "peak");
});

check("le lendemain soir, le maximum est passé", () => {
  assert.equal(phaseA(PARIS, "2026-08-13", 23), "fading");
  assert.equal(phaseA(PARIS, "2026-08-14", 23), "fading");
});

check("la phase ne recule jamais au fil du temps", () => {
  // Une phase qui repasserait de fading à peak trahirait une frontière molle.
  const ordre = { upcoming: 0, rising: 1, peak: 2, fading: 3, ended: 4 };
  let precedent = 0;
  for (let j = 0; j < 75; j++) {
    // 3 h appartient à la nuit de la veille : dans une même journée civile,
    // le petit matin vient avant le soir.
    for (const heure of [3, 23]) {
      const t = new Date(Date.UTC(2026, 6, 1) + j * 24 * 3600 * 1000);
      const iso = t.toISOString().slice(0, 10);
      const rang = ordre[phaseA(PARIS, iso, heure)];
      assert.ok(rang >= precedent, `retour en arrière le ${iso} à ${heure} h`);
      precedent = rang;
    }
  }
  assert.equal(precedent, 4, "la séquence doit finir sur ended");
});

console.log("\nFuseaux");

check("chaque fuseau connaît une nuit du maximum, et une seule", () => {
  // Le maximum tombe en plein jour au Japon : sans repli sur la nuit la plus
  // proche, Tokyo n'aurait jamais de pic.
  for (const tz of [
    "Europe/Paris",
    "America/New_York",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Pacific/Honolulu",
    "Asia/Kolkata",
  ]) {
    const soirs = [];
    for (let j = 8; j <= 18; j++) {
      const iso = `2026-08-${String(j).padStart(2, "0")}`;
      if (showerStatus(CURRENT_SHOWER, tz, a(tz, iso, 23)).phase === "peak") {
        soirs.push(iso);
      }
    }
    assert.equal(soirs.length, 1, `${tz} : ${soirs.length} soirs de pic`);
  }
});

check("la nuit du maximum tombe le 12 ou le 13 août partout", () => {
  for (const tz of [
    "Europe/Paris",
    "America/New_York",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Pacific/Honolulu",
    "America/Los_Angeles",
  ]) {
    const { peakNight } = showerStatus(
      CURRENT_SHOWER,
      tz,
      new Date("2026-08-12T20:00:00Z")
    );
    assert.ok(
      peakNight === "2026-08-12" || peakNight === "2026-08-13",
      `${tz} annonce la nuit du ${peakNight}`
    );
  }
});

check("personne n'apprend que le pic est passé pendant sa nuit de pic", () => {
  // Au même instant absolu, chacun est chez soi à une heure différente.
  for (const tz of [
    "Europe/Paris",
    "America/New_York",
    "Asia/Tokyo",
    "Australia/Sydney",
    "America/Los_Angeles",
  ]) {
    const { peakNight } = showerStatus(
      CURRENT_SHOWER,
      tz,
      new Date("2026-08-12T20:00:00Z")
    );
    // À 23 h puis à 3 h de sa nuit de pic, l'état doit rester « peak ».
    const [an, mois, jour] = peakNight.split("-").map(Number);
    const lendemain = new Date(Date.UTC(an, mois - 1, jour) + 86400000)
      .toISOString()
      .slice(0, 10);
    assert.equal(phaseA(tz, peakNight, 23), "peak", `${tz} le soir`);
    assert.equal(phaseA(tz, lendemain, 3), "peak", `${tz} au petit matin`);
  }
});

check("un fuseau inconnu ne fait pas tomber le calcul", () => {
  assert.throws(() => showerStatus(CURRENT_SHOWER, "Mars/Olympus"));
});

console.log("\nCompte à rebours");

check("le nombre de nuits n'est donné qu'en phase de montée", () => {
  const montee = showerStatus(CURRENT_SHOWER, PARIS, a(PARIS, "2026-08-10", 23));
  assert.equal(montee.phase, "rising");
  assert.equal(montee.nightsToPeak, 2);

  for (const [iso, heure] of [
    ["2026-08-12", 23],
    ["2026-08-14", 23],
    ["2026-07-16", 23],
    ["2026-09-01", 23],
  ]) {
    const s = showerStatus(CURRENT_SHOWER, PARIS, a(PARIS, iso, heure));
    assert.equal(s.nightsToPeak, null, `${iso} ne doit pas compter`);
  }
});

check("la veille du maximum annonce bien une nuit", () => {
  const veille = showerStatus(CURRENT_SHOWER, PARIS, a(PARIS, "2026-08-11", 23));
  assert.equal(veille.nightsToPeak, 1);
});

console.log("\nÉcriture des dates");

check("les jours se lisent dans les deux langues", () => {
  assert.equal(formatDay(CURRENT_SHOWER.activeTo, "fr"), "24 août");
  assert.equal(formatDay(CURRENT_SHOWER.activeTo, "en"), "24 August");
  assert.equal(formatDay(CURRENT_SHOWER.activeFrom, "fr"), "17 juillet");
  assert.equal(formatDay(CURRENT_SHOWER.activeFrom, "en"), "17 July");
});

check("le premier du mois s'écrit « 1er » en français", () => {
  assert.equal(formatDay("2026-08-01T00:00:00Z", "fr"), "1er août");
  assert.equal(formatDay("2026-08-01T00:00:00Z", "en"), "1 August");
});

check("une nuit nomme ses deux dates", () => {
  assert.equal(formatNight("2026-08-12", "fr"), "dans la nuit du 12 au 13 août");
  assert.equal(formatNight("2026-08-12", "en"), "on the night of 12 to 13 August");
});

check("une nuit à cheval sur deux mois nomme les deux mois", () => {
  assert.equal(
    formatNight("2026-07-31", "fr"),
    "dans la nuit du 31 juillet au 1er août"
  );
  assert.equal(
    formatNight("2026-07-31", "en"),
    "on the night of 31 July to 1 August"
  );
});

check("aucune date affichée ne contient de tiret cadratin", () => {
  for (const lang of ["fr", "en"]) {
    for (const iso of [CURRENT_SHOWER.activeFrom, CURRENT_SHOWER.activeTo]) {
      assert.ok(!/[—–]/.test(formatDay(iso, lang)));
    }
    assert.ok(!/[—–]/.test(formatNight("2026-08-12", lang)));
  }
});

console.log(`\n${passed} vérifications passées.\n`);
