/**
 * Métadonnées de partage et surfaces de développement.
 *
 *   npm run check:meta
 *
 * Deux garanties : une description de partage existe pour chaque état de
 * l'événement et ne se contredit jamais, et les paramètres d'URL qui forcent un
 * état restent hors de la production.
 */

import assert from "node:assert/strict";
import { STRINGS } from "../lib/i18n.ts";

let passed = 0;

async function check(label, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

const PHASES = ["upcoming", "rising", "peak", "fading", "ended"];
const LANGS = ["fr", "en"];

console.log("\nDescriptions de partage");

await check("chaque état a une description dans les deux langues", () => {
  for (const lang of LANGS) {
    for (const phase of PHASES) {
      const texte = STRINGS[lang].eventMeta[phase];
      assert.ok(texte, `${lang}/${phase} manquant`);
      assert.ok(texte.length > 30, `${lang}/${phase} trop court`);
    }
  }
});

await check("aucune description n'est tronquée par les moteurs", () => {
  // Au-delà d'environ 160 caractères, la fin n'est jamais lue.
  for (const lang of LANGS) {
    for (const phase of PHASES) {
      const n = STRINGS[lang].eventMeta[phase].length;
      assert.ok(n <= 160, `${lang}/${phase} fait ${n} caractères`);
    }
  }
});

await check("les cinq descriptions se distinguent", () => {
  for (const lang of LANGS) {
    const vues = new Set(PHASES.map((p) => STRINGS[lang].eventMeta[p]));
    assert.equal(vues.size, PHASES.length, `${lang} : doublon`);
  }
});

await check("aucun tiret cadratin dans les chaînes de l'événement", () => {
  for (const lang of LANGS) {
    const s = STRINGS[lang];
    for (const phase of PHASES) {
      assert.ok(!/[—–]/.test(s.eventMeta[phase]), `${lang}/${phase}`);
      assert.ok(!/[—–]/.test(s.eventTitle[phase]), `${lang}/${phase}`);
    }
    assert.ok(!/[—–]/.test(s.howItWorksShort));
    // La fermeture des vœux a remplacé l'ancienne ligne d'invitation.
    const c = s.wishesClosed;
    for (const texte of [
      c.title,
      c.notYet,
      c.body(2026),
      c.bodyNotYet(2026),
      c.archiveCta(2026),
      c.comeBack(2027),
    ]) {
      assert.ok(!/[—–]/.test(texte), `${lang} : ${texte}`);
    }
  }
});

await check("la description ne contredit pas le titre affiché", () => {
  // Une fois la période finie, rien ne doit encore parler de « ce soir ».
  for (const lang of LANGS) {
    const fin = STRINGS[lang].eventMeta.ended.toLowerCase();
    for (const mot of ["ce soir", "cette nuit", "tonight", "still visible"]) {
      assert.ok(!fin.includes(mot), `${lang} : « ${mot} » après la fin`);
    }
  }
});

await check("l'image de partage ne porte aucun mot daté", async () => {
  // L'image est unique et stable toute l'année : elle ne peut pas dire « ce
  // soir » sans devenir fausse hors saison.
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(
    new URL("../app/opengraph-image.tsx", import.meta.url),
    "utf8"
  );
  const rendu = source.slice(source.indexOf("export default function Image"));
  // Seuls les textes littéraux du JSX comptent : le reste du fichier contient
  // des nombres qui ne s'affichent pas, comme la graine du semis d'étoiles.
  const textes = [...rendu.matchAll(/>\s*([^<>{}\n]+?)\s*</g)].map((m) => m[1]);
  for (const texte of textes) {
    assert.ok(
      !/\b(tonight|ce soir|cette nuit|20\d\d)\b/i.test(texte),
      `l'image affiche un texte daté : « ${texte} »`
    );
  }
  assert.ok(textes.length >= 2, "les textes de l'image n'ont pas été trouvés");
});

await check("aucune page ne réécrit ses blocs de partage à la main", async () => {
  // Next.js REMPLACE openGraph et twitter quand une page les redéclare : une
  // page qui ne fournissait que sa description perdait og:type, og:locale et
  // twitter:card, qui retombait de la grande image à la vignette. Le défaut
  // est invisible sur la page elle-même, et ne se voit qu'au partage.
  const { readdir, readFile } = await import("node:fs/promises");
  const racine = new URL("../app/", import.meta.url);
  const fichiers = await readdir(racine, { recursive: true });
  for (const nom of fichiers) {
    if (!/\.tsx$/.test(String(nom))) continue;
    const source = await readFile(new URL(String(nom), racine), "utf8");
    if (!source.includes("openGraph") && !source.includes("twitter:")) continue;
    for (const [bloc, aide] of [
      ["openGraph:", "openGraphFor"],
      ["twitter:", "twitterFor"],
    ]) {
      if (!source.includes(bloc)) continue;
      assert.ok(
        source.includes(aide),
        `app/${nom} déclare ${bloc} sans passer par ${aide}()`
      );
    }
  }
});

await check("les blocs de partage restent complets", async () => {
  const { openGraphFor, twitterFor } = await import("../lib/site.ts");
  const og = openGraphFor({
    title: "T",
    description: "D",
    url: "/",
    lang: "fr",
  });
  for (const clef of ["type", "siteName", "title", "description", "url", "locale"]) {
    assert.ok(og[clef], `openGraph sans ${clef}`);
  }
  assert.equal(og.locale, "fr_FR");
  assert.equal(openGraphFor({ title: "T", description: "D", url: "/", lang: "en" }).locale, "en_US");
  // La grande image est ce qui distingue un partage soigné d'une vignette.
  assert.equal(twitterFor({ title: "T", description: "D" }).card, "summary_large_image");
});

console.log("\nSurfaces de développement");

await check("la production ignore les paramètres de forçage", async () => {
  const { debugSurfacesEnabled } = await import("../lib/debug.ts");
  const avantVercel = process.env.VERCEL_ENV;
  const avantNode = process.env.NODE_ENV;
  try {
    process.env.VERCEL_ENV = "production";
    assert.equal(debugSurfacesEnabled(), false, "production");

    process.env.VERCEL_ENV = "preview";
    assert.equal(debugSurfacesEnabled(), true, "déploiement de prévisualisation");

    process.env.VERCEL_ENV = "development";
    assert.equal(debugSurfacesEnabled(), true, "développement");
  } finally {
    if (avantVercel === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = avantVercel;
    if (avantNode !== undefined) process.env.NODE_ENV = avantNode;
  }
});

await check("hors Vercel, NODE_ENV décide", async () => {
  const { debugSurfacesEnabled } = await import("../lib/debug.ts");
  const avantVercel = process.env.VERCEL_ENV;
  const avantNode = process.env.NODE_ENV;
  try {
    delete process.env.VERCEL_ENV;
    process.env.NODE_ENV = "production";
    assert.equal(debugSurfacesEnabled(), false);
    process.env.NODE_ENV = "development";
    assert.equal(debugSurfacesEnabled(), true);
  } finally {
    if (avantVercel !== undefined) process.env.VERCEL_ENV = avantVercel;
    if (avantNode !== undefined) process.env.NODE_ENV = avantNode;
  }
});

await check("chaque surface de forçage passe par la politique commune", async () => {
  // Un futur paramètre de debug qui oublierait le garde-fou passerait ici.
  const { readFile } = await import("node:fs/promises");
  const attendus = [
    ["../app/page.tsx", "preview"],
    ["../components/wishes/WishingSky.tsx", "wishDebug"],
    ["../components/SpotFinder.tsx", "pos"],
  ];
  for (const [fichier, parametre] of attendus) {
    const source = await readFile(new URL(fichier, import.meta.url), "utf8");
    assert.ok(source.includes(parametre), `${fichier} : ${parametre} introuvable`);
    assert.ok(
      source.includes("debugSurfaces"),
      `${fichier} lit ${parametre} sans passer par la politique`
    );
  }
});

await check("le calcul de phase ne dépend d'aucun paramètre d'URL", async () => {
  // Les tests du cycle de vie doivent tenir sans le mode de prévisualisation.
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(
    new URL("../lib/events/phase.ts", import.meta.url),
    "utf8"
  );
  for (const interdit of ["searchParams", "window.location", "URLSearchParams"]) {
    assert.ok(!source.includes(interdit), `phase.ts lit ${interdit}`);
  }
});

console.log(`\n${passed} vérifications passées.\n`);
