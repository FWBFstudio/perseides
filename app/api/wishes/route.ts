import { NextResponse } from "next/server";
import { moderateWish, sanitizeWish } from "@/lib/wishes/moderation";
import { insertWish, listApprovedWishes } from "@/lib/wishes/store";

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

/**
 * POST : confier un vœu au ciel.
 * Le vœu est public ; prénom et ville sont facultatifs et publics si fournis.
 * Le pays vient de l'en-tête géographique du CDN — jamais du GPS.
 */
export async function POST(request: Request) {
  let body: { text?: string; firstName?: string; city?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const text = sanitizeWish(String(body.text ?? ""), WISH_MAX_LENGTH);
  if (text.length < 2) {
    return NextResponse.json({ error: "empty" }, { status: 400 });
  }
  const firstName = sanitizeWish(String(body.firstName ?? ""), NAME_MAX_LENGTH);
  const city = sanitizeWish(String(body.city ?? ""), CITY_MAX_LENGTH);

  // La modération couvre tout ce qui sera public.
  const status = moderateWish([text, firstName, city].join(" "));
  if (status === "rejected") {
    // On ne révèle pas la raison — le geste reste le même côté utilisateur.
    return NextResponse.json({ id: null });
  }

  const header = request.headers.get("x-vercel-ip-country");
  const country = header && /^[A-Z]{2}$/.test(header) ? header : null;
  const position = city ? await cityToVisualPosition(city, country) : null;

  const stored = await insertWish({
    text,
    first_name: firstName || null,
    city: city || null,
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
    })),
  });
}
