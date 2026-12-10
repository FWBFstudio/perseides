/**
 * Traduction des vœux : logique d'affichage et modes de défaillance.
 *
 *   npm run check:wishes
 *
 * Aucun appel réseau réel n'est fait : DeepL est simulé pour vérifier ce qui
 * compte, à savoir qu'un vœu part toujours, que la clé ne fuit jamais, et
 * qu'une traduction n'est proposée que lorsqu'elle apporte quelque chose.
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { translationFor } from "../lib/wishes/translate.ts";

let passed = 0;

async function check(label, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${label}`);
}

/** Vœu tel qu'il sort de la base. */
function wish(source_lang, translation_fr, translation_en) {
  return { source_lang, translation_fr, translation_en };
}

console.log("\nQuelle traduction montrer, et quand");

await check("un vœu français ne se traduit pas pour un lecteur français", () => {
  const w = wish("FR", null, "May these days last");
  assert.equal(translationFor("fr", w), null);
  assert.equal(translationFor("en", w), "May these days last");
});

await check("un vœu anglais ne se traduit pas pour un lecteur anglais", () => {
  const w = wish("EN", "Que ces jours durent", null);
  assert.equal(translationFor("en", w), null);
  assert.equal(translationFor("fr", w), "Que ces jours durent");
});

await check("une autre langue se traduit dans les deux sens", () => {
  for (const langue of ["JA", "AR", "DE", "ES", "RU", "HI"]) {
    const w = wish(langue, "traduction française", "english translation");
    assert.equal(translationFor("fr", w), "traduction française");
    assert.equal(translationFor("en", w), "english translation");
  }
});

await check("les variantes régionales d'anglais sont reconnues", () => {
  // DeepL détecte « EN » mais peut renvoyer « EN-GB » ou « EN-US » en cible.
  for (const variante of ["EN", "EN-GB", "EN-US"]) {
    assert.equal(translationFor("en", wish(variante, "x", "y")), null, variante);
  }
});

await check("sans traduction, rien n'est proposé", () => {
  // Langue non prise en charge, DeepL indisponible ou clé absente : le vœu
  // existe, la traduction non. Aucun texte de remplacement.
  const w = wish(null, null, null);
  assert.equal(translationFor("fr", w), null);
  assert.equal(translationFor("en", w), null);
});

await check("une traduction partielle ne bloque pas l'autre", () => {
  const w = wish("JA", null, "english only");
  assert.equal(translationFor("fr", w), null);
  assert.equal(translationFor("en", w), "english only");
});

console.log("\nModes de défaillance");

await check("sans clé, la traduction est absente et rien n'échoue", async () => {
  const { translateWish } = await import("../lib/wishes/translate.ts");
  const avant = process.env.DEEPL_API_KEY;
  delete process.env.DEEPL_API_KEY;
  try {
    const r = await translateWish("un vœu");
    assert.equal(r.status, "failed");
    assert.equal(r.translationFr, null);
    assert.equal(r.translationEn, null);
    assert.equal(r.sourceLang, null);
  } finally {
    if (avant !== undefined) process.env.DEEPL_API_KEY = avant;
  }
});

await check("un échec de DeepL laisse le vœu partir sans traduction", async () => {
  const { translateWish } = await import("../lib/wishes/translate.ts");
  const vraiFetch = globalThis.fetch;
  const avant = process.env.DEEPL_API_KEY;
  process.env.DEEPL_API_KEY = "clé-de-test:fx";
  try {
    for (const panne of [
      () => Promise.reject(new Error("timeout")),
      () => Promise.resolve(new Response("", { status: 456 })),
      () => Promise.resolve(new Response("{}", { status: 200 })),
    ]) {
      globalThis.fetch = panne;
      const r = await translateWish("un vœu");
      assert.equal(r.status, "failed", "l'échec doit rester silencieux");
      assert.equal(r.translationFr, null);
    }
  } finally {
    globalThis.fetch = vraiFetch;
    if (avant === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = avant;
  }
});

await check("un vœu français ne coûte qu'un seul appel", async () => {
  const { translateWish } = await import("../lib/wishes/translate.ts");
  const vraiFetch = globalThis.fetch;
  const avant = process.env.DEEPL_API_KEY;
  process.env.DEEPL_API_KEY = "clé-de-test:fx";
  let appels = 0;
  try {
    globalThis.fetch = () => {
      appels += 1;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            translations: [{ text: "May it last", detected_source_language: "FR" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      );
    };
    const r = await translateWish("Que ça dure");
    assert.equal(appels, 1, "un vœu déjà français n'a besoin que de l'anglais");
    assert.equal(r.sourceLang, "FR");
    assert.equal(r.translationEn, "May it last");
    assert.equal(r.translationFr, null);
    assert.equal(r.status, "done");
  } finally {
    globalThis.fetch = vraiFetch;
    if (avant === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = avant;
  }
});

await check("une autre langue coûte deux appels au maximum", async () => {
  const { translateWish } = await import("../lib/wishes/translate.ts");
  const vraiFetch = globalThis.fetch;
  const avant = process.env.DEEPL_API_KEY;
  process.env.DEEPL_API_KEY = "clé-de-test:fx";
  let appels = 0;
  try {
    globalThis.fetch = (_url, init) => {
      appels += 1;
      const cible = JSON.parse(init.body).target_lang;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            translations: [
              {
                text: cible === "FR" ? "Que ces beaux jours durent" : "May these days last",
                detected_source_language: "JA",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      );
    };
    const r = await translateWish("美しい日々が続きますように");
    assert.equal(appels, 2);
    assert.equal(r.sourceLang, "JA");
    assert.equal(r.translationFr, "Que ces beaux jours durent");
    assert.equal(r.translationEn, "May these days last");
  } finally {
    globalThis.fetch = vraiFetch;
    if (avant === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = avant;
  }
});

console.log("\nSécurité");

await check("la clé ne quitte jamais le serveur", async () => {
  // Elle ne doit apparaître ni dans un composant client, ni dans une réponse.
  for (const fichier of [
    "../components/wishes/WishingSky.tsx",
    "../components/wishes/WishComposer.tsx",
    "../app/api/wishes/route.ts",
  ]) {
    const source = await readFile(new URL(fichier, import.meta.url), "utf8");
    assert.ok(
      !source.includes("DEEPL_API_KEY"),
      `${fichier} ne doit pas lire la clé`
    );
  }
  const provider = await readFile(
    new URL("../lib/wishes/translate.ts", import.meta.url),
    "utf8"
  );
  assert.ok(
    !provider.includes('"use client"'),
    "le provider doit rester côté serveur"
  );
  // Aucune journalisation de la clé ni du texte traduit.
  assert.ok(!/console\.(log|warn|error)\([^)]*key/i.test(provider));
});

await check("le texte original n'est jamais remplacé", async () => {
  const route = await readFile(
    new URL("../app/api/wishes/route.ts", import.meta.url),
    "utf8"
  );
  // Le champ `text` inséré est le texte assaini, pas une traduction.
  assert.ok(/text,\n\s+source_lang:/.test(route), "text doit rester l'original");
});


console.log("\nCompatibilité de schéma");

await check("un schéma sans colonnes de traduction reste fonctionnel", async () => {
  // La migration ne peut pas être appliquée depuis le code : tant qu'elle ne
  // l'est pas, PostgREST répond 42703. Ni la lecture ni l'écriture ne doivent
  // en souffrir, sous peine de vider le ciel des vœux ou de bloquer les envois.
  process.env.SUPABASE_URL ??= "https://exemple.invalid";
  process.env.SUPABASE_ANON_KEY ??= "clé-de-test";
  const { insertWish, listApprovedWishes } = await import("../lib/wishes/store.ts");
  const vraiFetch = globalThis.fetch;
  const vues = [];
  try {
    globalThis.fetch = (url, init) => {
      const cible = String(url);
      const corps = init?.body ? String(init.body) : "";
      vues.push(cible + corps);
      const demandeTraduction =
        cible.includes("source_lang") || corps.includes("source_lang");
      if (demandeTraduction) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ code: "42703", message: "column wishes.source_lang does not exist" }),
            { status: 400 }
          )
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify([{ id: "abc", text: "un vœu" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );
    };

    const lus = await listApprovedWishes(5);
    assert.equal(lus.length, 1, "la lecture doit retomber sur les colonnes de base");

    const insere = await insertWish({
      text: "un vœu",
      first_name: "Test",
      city: null,
      country_code: null,
      geo_lat: null,
      geo_lon: null,
      status: "approved",
      source_lang: "JA",
      translation_fr: "traduction",
      translation_en: "translation",
      translation_status: "done",
    });
    assert.ok(insere, "l'envoi doit aboutir même sans les colonnes");
    // La seconde tentative ne doit plus porter les colonnes absentes.
    assert.ok(
      !vues[vues.length - 1].includes("source_lang"),
      "le repli doit retirer les colonnes de traduction"
    );
  } finally {
    globalThis.fetch = vraiFetch;
  }
});

await check("un schéma réparé est détecté sans redéploiement", async () => {
  // La migration s'applique à la main, donc pendant la vie d'un serveur déjà
  // démarré. Un constat d'absence qui ne s'oublie jamais fige la lecture sur
  // les colonnes de base et masque les traductions jusqu'au redéploiement.
  process.env.SUPABASE_URL ??= "https://exemple.invalid";
  process.env.SUPABASE_ANON_KEY ??= "clé-de-test";
  const { listApprovedWishes } = await import("../lib/wishes/store.ts");
  const vraiFetch = globalThis.fetch;
  const vraiNow = Date.now;
  const demandes = [];
  try {
    let migrationAppliquee = false;
    globalThis.fetch = (url) => {
      const cible = String(url);
      demandes.push(cible.includes("source_lang") ? "avec" : "sans");
      if (cible.includes("source_lang") && !migrationAppliquee) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ code: "42703", message: "column wishes.source_lang does not exist" }),
            { status: 400 }
          )
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify([{ id: "abc", text: "un vœu" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );
    };

    await listApprovedWishes(5);
    demandes.length = 0;

    // Juste après le constat, on ne retente pas : ce serait une requête perdue.
    await listApprovedWishes(5);
    assert.deepEqual(demandes, ["sans"], "le constat doit tenir à court terme");

    migrationAppliquee = true;
    demandes.length = 0;
    Date.now = () => vraiNow() + 120_000;

    const lus = await listApprovedWishes(5);
    assert.ok(
      demandes.includes("avec"),
      "passé le délai, les colonnes de traduction doivent être retentées"
    );
    assert.equal(lus.length, 1);
  } finally {
    globalThis.fetch = vraiFetch;
    Date.now = vraiNow;
  }
});

await check("la clé Supabase moderne est envoyée uniquement dans apikey", async () => {
  const priorUrl = process.env.SUPABASE_URL;
  const priorKey = process.env.SUPABASE_SECRET_KEY;
  const priorFetch = globalThis.fetch;
  try {
    process.env.SUPABASE_URL = "https://exemple.invalid";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_fixture";
    const { listApprovedWishes } = await import("../lib/wishes/store.ts?test=secret-key");
    let headers;
    globalThis.fetch = (_, init) => {
      headers = new Headers(init.headers);
      return Promise.resolve(new Response(JSON.stringify([{ id: "fixture" }])));
    };

    const wishes = await listApprovedWishes(1);
    assert.equal(wishes.length, 1);
    assert.equal(headers?.get("apikey"), "sb_secret_fixture");
    assert.equal(headers?.get("authorization"), null);
  } finally {
    if (priorUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = priorUrl;
    if (priorKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = priorKey;
    globalThis.fetch = priorFetch;
  }
});

console.log(`\n${passed} vérifications passées.\n`);
