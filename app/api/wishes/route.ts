import { NextResponse } from "next/server";
import { pickLang } from "@/lib/i18n";
import { moderateWish, sanitizeWish } from "@/lib/wishes/moderation";
import {
  insertWish,
  listApprovedWishes,
  translationColumnsAvailable,
} from "@/lib/wishes/store";
import { translateWish, translationFor } from "@/lib/wishes/translate";
import { wishSubmissionOpen } from "@/lib/events/season";

export const runtime = "nodejs";

export const WISH_MAX_LENGTH = 120;
const NAME_MAX_LENGTH = 30;
const CITY_MAX_LENGTH = 60;

/**
 * Géocode la ville publique volontaire — côté serveur uniquement — puis
 * QUANTIFIE la position à 0.5° (~50 km) : assez pour poser un point sur le
 * globe, inutilisable pour localiser quelqu'un. Échec silencieux (le pays
 * suffit alors). Aucune coordonnée GPS de l'appareil n'entre jamais ici.
 */
async function cityToVisualPosition(
  city: string,
  countryCode: string | null
): Promise<{ lat: number; lon: number } | null> {
  try {
    const params = new URLSearchParams({ name: city, count: "3" });
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${params}`,
      { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: { latitude: number; longitude: number; country_code?: string }[];
    };
    const hit =
      (countryCode &&
        json.results?.find((r) => r.country_code === countryCode)) ||
      json.results?.[0];
    if (!hit) return null;
    return {
      lat: Math.round(hit.latitude * 2) / 2,
      lon: Math.round(hit.longitude * 2) / 2,
    };
  } catch {
    return null;
  }
}

/** Ville approximative depuis une position déjà quantifiée (reverse Nominatim, niveau commune). */
async function positionToCity(qlat: number, qlon: number): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      lat: qlat.toFixed(2),
      lon: qlon.toFixed(2),
      format: "jsonv2",
      zoom: "10",
      "accept-language": "fr",
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
      headers: { "User-Agent": "Perseides/0.1 (https://perseides-snowy.vercel.app)" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { name?: string };
    return json.name || null;
  } catch {
    return null;
  }
}

/**
 * POST : confier un vœu au ciel.
 * Prénom (requis) et vœu sont publics. La ville n'est plus saisie : elle est
 * DÉRIVÉE du contexte d'observation — ville tapée en fallback, ou position
 * déjà quantifiée à 0.5° (jamais le GPS brut, jamais exposée). À défaut :
 * pays seul (en-tête CDN). L'absence de lieu ne bloque jamais l'envoi.
 */
export async function POST(request: Request) {
  /**
   * ⚠️ LA SAISON FERME LE DÉPÔT, ET C'EST LE SERVEUR QUI LE DIT.
   *
   * Le vœu appartient aux Perséides, pas au produit : hors de la période
   * d'activité, plus aucun vœu n'entre. Voir PRODUCT_DOCTRINE.md.
   *
   * Cette règle ne peut pas vivre dans l'interface seule. L'interface cache le
   * formulaire, ce qui suffit à l'usage normal et ne suffit à rien d'autre :
   * un appel direct à cette route la contournerait entièrement. La décision est
   * prise ici, à partir des dates de l'événement, et jamais d'une valeur
   * envoyée par le client.
   *
   * Placé avant la lecture du corps : une requête refusée ne doit déclencher ni
   * géocodage, ni modération, ni appel à DeepL.
   */
  if (!wishSubmissionOpen()) {
    return NextResponse.json({ error: "season_closed" }, { status: 403 });
  }

  let body: {
    text?: string;
    firstName?: string;
    city?: string;
    qlat?: number;
    qlon?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const text = sanitizeWish(String(body.text ?? ""), WISH_MAX_LENGTH);
  const firstName = sanitizeWish(String(body.firstName ?? ""), NAME_MAX_LENGTH);
  if (text.length < 2 || firstName.length < 1) {
    return NextResponse.json({ error: "empty" }, { status: 400 });
  }

  const header = request.headers.get("x-vercel-ip-country");
  const country = header && /^[A-Z]{2}$/.test(header) ? header : null;

  // Lieu dérivé : ville saisie > position quantifiée > pays seul.
  let city = sanitizeWish(String(body.city ?? ""), CITY_MAX_LENGTH) || null;
  let position: { lat: number; lon: number } | null = null;
  if (city) {
    position = await cityToVisualPosition(city, country);
  } else if (
    typeof body.qlat === "number" &&
    typeof body.qlon === "number" &&
    Math.abs(body.qlat) <= 90 &&
    Math.abs(body.qlon) <= 180
  ) {
    // Re-quantification côté serveur : même si un client envoyait une
    // position précise, seule la version 0.5° existe ensuite.
    position = {
      lat: Math.round(body.qlat * 2) / 2,
      lon: Math.round(body.qlon * 2) / 2,
    };
    city = await positionToCity(position.lat, position.lon);
  }

  // La modération couvre tout ce qui sera public.
  const status = moderateWish([text, firstName, city ?? ""].join(" "));
  if (status === "rejected") {
    // On ne révèle pas la raison — le geste reste le même côté utilisateur.
    return NextResponse.json({ id: null });
  }

  // Traduction avant insertion, et non après. Le rôle anonyme n'a pas de droit
  // d'écriture en mise à jour, et lui en accorder un pour ce seul besoin
  // ouvrirait la modification de n'importe quel vœu. Un vœu n'est donc jamais
  // visible sans ses traductions. En cas d'échec de DeepL, l'insertion se fait
  // sans elles : le vœu part toujours.
  // Inutile de traduire si la base ne sait pas encore stocker le résultat :
  // le quota DeepL serait dépensé pour rien.
  const translation = translationColumnsAvailable()
    ? await translateWish(text)
    : { sourceLang: null, translationFr: null, translationEn: null, status: "failed" as const };

  const stored = await insertWish({
    text,
    source_lang: translation.sourceLang,
    translation_fr: translation.translationFr,
    translation_en: translation.translationEn,
    translation_status: translation.status,
    first_name: firstName,
    city,
    country_code: country,
    geo_lat: position?.lat ?? null,
    geo_lon: position?.lon ?? null,
    status,
  });

  return NextResponse.json({ id: stored?.id ?? null });
}

/**
 * GET : vœux approuvés pour le ciel, mélangés côté serveur.
 * `exclude` (ids séparés par des virgules) permet à une session d'écarter ses
 * propres vœux : on confie, on ne se regarde pas.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const exclude = new Set(
    (url.searchParams.get("exclude") ?? "").split(",").filter(Boolean)
  );
  // La langue d'interface décide de la seule traduction envoyée : inutile de
  // faire voyager celle que le client n'affichera pas.
  const lang = pickLang(request.headers.get("accept-language"));

  const wishes = (await listApprovedWishes(80)).filter((w) => !exclude.has(w.id));

  // Mélange de Fisher-Yates : l'ordre d'apparition n'est pas chronologique.
  for (let i = wishes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [wishes[i], wishes[j]] = [wishes[j], wishes[i]];
  }

  return NextResponse.json({
    wishes: wishes.slice(0, 40).map((w) => ({
      id: w.id,
      text: w.text,
      firstName: w.first_name,
      city: w.city,
      countryCode: w.country_code,
      lat: w.geo_lat !== null ? Number(w.geo_lat) : null,
      lon: w.geo_lon !== null ? Number(w.geo_lon) : null,
      translation: translationFor(lang, w),
    })),
  });
}
