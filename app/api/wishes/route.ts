import { NextResponse } from "next/server";
import { moderateWish, sanitizeWish } from "@/lib/wishes/moderation";
import { insertWish, listApprovedWishes } from "@/lib/wishes/store";

export const runtime = "nodejs";

export const WISH_MAX_LENGTH = 120;

/**
 * POST : confier un vœu au ciel.
 * Anonyme : aucun identifiant, aucune position précise. Le pays (approximatif)
 * vient de l'en-tête géographique du CDN (x-vercel-ip-country) — jamais du GPS.
 */
export async function POST(request: Request) {
  let body: { text?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const text = sanitizeWish(String(body.text ?? ""), WISH_MAX_LENGTH);
  if (text.length < 2) {
    return NextResponse.json({ error: "empty" }, { status: 400 });
  }

  const status = moderateWish(text);
  if (status === "rejected") {
    // On ne révèle pas la raison — le geste reste le même côté utilisateur.
    return NextResponse.json({ id: null });
  }

  const country = request.headers.get("x-vercel-ip-country");
  const stored = await insertWish({
    text,
    country_code: country && /^[A-Z]{2}$/.test(country) ? country : null,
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
      countryCode: w.country_code,
    })),
  });
}
