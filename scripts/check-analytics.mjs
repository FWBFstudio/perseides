/**
 * Mesure : ce qui part, et surtout ce qui ne part jamais.
 *
 *   npm run check:analytics
 *
 * Ces vérifications sont structurelles. Elles ne comptent pas les événements,
 * elles empêchent les fautes qui ne se voient pas : une coordonnée qui se
 * glisse dans un payload, un vœu compté avant la réponse du serveur, un
 * résultat émis deux fois, un nom d'événement inventé sur place.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EVENTS, trackEvent } from "../lib/analytics.ts";

let passed = 0;

async function check(label, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

const source = (f) => readFile(new URL(f, import.meta.url), "utf8");

/** Capture ce qui serait réellement transmis à Umami. */
function espion() {
  const envoyes = [];
  globalThis.window = {
    umami: { track: (name, data) => envoyes.push({ name, data }) },
  };
  return {
    envoyes,
    fin: () => {
      delete globalThis.window;
    },
  };
}

console.log("\nCe qui ne part jamais");

await check("aucun appel ne transporte de position ni de contenu", async () => {
  // On lit les appels réels dans le code plutôt que de faire confiance à
  // l'intention : un payload interdit se verrait ici avant la production.
  const INTERDITS = [
    "lat", "lon", "latitude", "longitude", "coord", "position",
    "city", "ville", "place", "destination", "name",
    "text", "wish", "translation", "firstName", "id",
  ];
  for (const fichier of [
    "../components/SpotFinder.tsx",
    "../components/wishes/WishActions.tsx",
    "../components/wishes/WishComposer.tsx",
  ]) {
    const code = await source(fichier);
    for (const appel of code.matchAll(/trackEvent\(([^;]*?)\)\s*[;,)}]/gs)) {
      const args = appel[1];
      const accolade = args.indexOf("{");
      if (accolade === -1) continue;
      const payload = args.slice(accolade);
      for (const mot of INTERDITS) {
        assert.ok(
          !new RegExp(`\\b${mot}\\b\\s*:`, "i").test(payload),
          `${fichier} : « ${mot} » dans un payload analytics → ${payload.trim()}`
        );
      }
    }
  }
});

await check("les propriétés admises sont des catégories fermées", async () => {
  const code = await source("../lib/analytics.ts");
  // Le type du payload n'autorise que deux formes, toutes deux énumérées.
  assert.ok(code.includes("AlternativeRole"), "rôles non typés");
  assert.ok(code.includes("TripBucket"), "effort de trajet non typé");
  assert.ok(!/string\s*\|\s*number/.test(code), "propriété libre autorisée");
});

await check("aucune durée exacte n'est envoyée", async () => {
  const code = await source("../components/SpotFinder.tsx");
  const bloc = code.slice(code.indexOf("function trackResult"));
  const fin = bloc.indexOf("\n}");
  assert.ok(
    !/drivingMinutes|distanceKm|quality|mpsas/.test(bloc.slice(0, fin)),
    "une mesure chiffrée fuit dans le résultat"
  );
});

console.log("\nCe qui part, et une seule fois");

await check("un résultat produit un seul événement, stay OU move", async () => {
  const code = await source("../components/SpotFinder.tsx");
  const bloc = code.slice(
    code.indexOf("function trackResult"),
    code.indexOf("function trackResult") + 700
  );
  // Le premier cas rend la main : les deux branches ne peuvent pas coexister.
  assert.ok(/spotResultStay[\s\S]*?return;/.test(bloc), "pas de sortie après stay");
  assert.equal(
    (bloc.match(/trackEvent\(/g) ?? []).length,
    2,
    "trackResult doit contenir exactement deux appels, mutuellement exclusifs"
  );
});

await check("le résultat est émis par l'analyse, jamais par un rendu", async () => {
  const code = await source("../components/SpotFinder.tsx");
  // Un appel depuis useEffect se rejouerait à chaque changement de dépendance,
  // par exemple un changement de langue.
  for (const effet of code.matchAll(/use(Effect|LayoutEffect)\(([\s\S]*?)\n  \}/g)) {
    assert.ok(
      !effet[2].includes("trackEvent"),
      "un événement est émis depuis un effet de rendu"
    );
  }
  const analyse = code.slice(code.indexOf("async function analyze"));
  assert.ok(analyse.includes("spotSearchStarted"), "début d'analyse non mesuré");
  assert.ok(analyse.includes("trackResult(data)"), "résultat non mesuré");
});

await check("une restauration de session n'est pas une analyse", async () => {
  const code = await source("../components/SpotFinder.tsx");
  // La restauration pose la phase « done » sans passer par analyze().
  const debut = code.indexOf("const restored = loadAnalysis()");
  const bloc = code.slice(debut, debut + 400);
  assert.ok(bloc.includes('setPhase({ name: "done"'), "restauration introuvable");
  assert.ok(!bloc.includes("trackEvent"), "la restauration émet un événement");
  assert.ok(!bloc.includes("trackResult"), "la restauration émet un résultat");
});

await check("un échec d'analyse ne produit aucun résultat", async () => {
  const code = await source("../components/SpotFinder.tsx");
  const analyse = code.slice(code.indexOf("async function analyze"));
  const bloc = analyse.slice(0, analyse.indexOf("\n  }"));
  const attrape = bloc.slice(bloc.indexOf("} catch"));
  assert.ok(!attrape.includes("trackEvent"), "un échec est compté comme résultat");
  assert.ok(!attrape.includes("trackResult"), "un échec produit un résultat");
});

await check("le vœu compte après la réponse du serveur, pas au clic", async () => {
  const code = await source("../components/wishes/WishComposer.tsx");
  const envoi = code.slice(code.indexOf("async function send()"));
  const avantFetch = envoi.slice(0, envoi.indexOf("fetch("));
  assert.ok(!avantFetch.includes("trackEvent"), "le vœu est compté avant l'envoi");
  // L'événement vit dans la continuation, derrière la garde sur l'identifiant.
  const suite = envoi.slice(envoi.indexOf(".then("));
  assert.ok(/if \(!d\.id\) return;[\s\S]*?wishSubmitted/.test(suite),
    "le vœu est compté sans confirmation d'enregistrement");
});

console.log("\nRobustesse");

await check("les noms d'événements viennent tous du catalogue", async () => {
  for (const fichier of [
    "../components/SpotFinder.tsx",
    "../components/wishes/WishActions.tsx",
    "../components/wishes/WishComposer.tsx",
  ]) {
    const code = await source(fichier);
    for (const appel of code.matchAll(/trackEvent\(\s*([^,)]+)/g)) {
      assert.ok(
        appel[1].trim().startsWith("EVENTS."),
        `${fichier} : nom écrit à la main → ${appel[1].trim()}`
      );
    }
  }
  // Et le catalogue lui-même ne contient que du snake_case stable.
  for (const nom of Object.values(EVENTS)) {
    assert.match(nom, /^[a-z]+(_[a-z]+)*$/, `nom d'événement douteux : ${nom}`);
  }
});

await check("sans Umami, rien ne se passe et rien ne casse", () => {
  delete globalThis.window;
  assert.doesNotThrow(() => trackEvent(EVENTS.spotResultStay));

  globalThis.window = {};
  assert.doesNotThrow(() => trackEvent(EVENTS.directionsClicked));

  globalThis.window = {
    umami: {
      track: () => {
        throw new Error("bloqueur de publicité");
      },
    },
  };
  assert.doesNotThrow(() => trackEvent(EVENTS.wishSubmitted));
  delete globalThis.window;
});

await check("ce qui est transmis est exactement ce qui est déclaré", () => {
  const { envoyes, fin } = espion();
  try {
    trackEvent(EVENTS.spotResultStay);
    trackEvent(EVENTS.spotResultMove, { trip: "far" });
    trackEvent(EVENTS.alternativeClicked, { role: "best_sky" });
  } finally {
    fin();
  }
  assert.deepEqual(envoyes, [
    { name: "spot_result_stay", data: undefined },
    { name: "spot_result_move", data: { trip: "far" } },
    { name: "alternative_clicked", data: { role: "best_sky" } },
  ]);
});

console.log("\nEnvironnements");

await check("la mesure ne vit qu'en production", async () => {
  const { analyticsEnabled } = await import("../lib/debug.ts");
  const avant = process.env.VERCEL_ENV;
  try {
    for (const [env, attendu] of [
      ["production", true],
      ["preview", false],
      ["development", false],
    ]) {
      process.env.VERCEL_ENV = env;
      assert.equal(analyticsEnabled(), attendu, env);
    }
    delete process.env.VERCEL_ENV;
    assert.equal(analyticsEnabled(), false, "hors Vercel");
  } finally {
    if (avant === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = avant;
  }
});

await check("les deux scripts ne sont montés qu'une fois", async () => {
  const layout = await source("../app/layout.tsx");
  assert.equal((layout.match(/<Analytics\s*\/>/g) ?? []).length, 1);
  assert.equal((layout.match(/cloud\.umami\.is/g) ?? []).length, 1);
  assert.ok(layout.includes("analyticsEnabled()"), "montage inconditionnel");
  assert.ok(layout.includes("data-domains"), "second garde-fou absent");
  // Nulle part ailleurs, sous peine de doubler chaque page vue.
  for (const f of ["../app/page.tsx", "../app/sky/page.tsx"]) {
    const code = await source(f);
    assert.ok(!code.includes("@vercel/analytics"), `${f} monte Analytics`);
    assert.ok(!code.includes("umami.is"), `${f} charge Umami`);
  }
});

console.log(`\n${passed} vérifications passées.\n`);
