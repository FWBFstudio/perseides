import { NextResponse } from "next/server";
import { generateCandidates } from "@/lib/candidates";
import {
  getLightPollution,
  LIGHT_POLLUTION_SOURCE,
} from "@/lib/providers/light-pollution";
import {
  getNightWeather,
  tonightWindow,
  WEATHER_SOURCE,
} from "@/lib/providers/weather";
import { scoreSpot } from "@/lib/scoring";
import { skyRank } from "@/lib/sky-quality";
import { buildRecommendations, decide } from "@/lib/recommend";
import type { RecommendResponse, SpotResult } from "@/types";

export const runtime = "nodejs";

/**
 * Calcule la recommandation d'observation pour une position.
 * La position n'est ni stockée ni journalisée : elle ne sert qu'au calcul.
 */
export async function POST(request: Request) {
  let body: { lat?: number; lon?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { lat, lon } = body;
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    lat < -65 ||
    lat > 75 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json({ error: "Coordonnées invalides" }, { status: 400 });
  }

  const candidates = generateCandidates({ lat, lon });

  const [weathers, lights] = await Promise.all([
    getNightWeather(candidates),
    Promise.all(candidates.map((c) => getLightPollution(c))),
  ]);

  const results: SpotResult[] = candidates.map((candidate, i) => {
    const light = lights[i];
    const weather = weathers[i];
    return {
      ...candidate,
      lat: +candidate.lat.toFixed(4),
      lon: +candidate.lon.toFixed(4),
      light: light
        ? { ratio: +light.ratio.toFixed(2), mpsas: +light.mpsas.toFixed(2) }
        : { ratio: -1, mpsas: -1 },
      weather: {
        meanCloudCover: Math.round(weather.meanCloudCover),
        totalPrecipitation: +weather.totalPrecipitation.toFixed(1),
      },
      scoring: scoreSpot(light, weather),
    };
  });

  const current = results[0];
  const selection = decide(results.slice(1), current);
  const recommendations = await buildRecommendations(
    { lat, lon },
    selection,
    current
  );

  const response: RecommendResponse = {
    decision: selection.decision,
    current: {
      quality: current.scoring.quality,
      skyRank: skyRank(current.light.mpsas > 0 ? current.light : null),
      light: current.light,
      weather: current.weather,
    },
    recommendations,
    analyzedCount: results.length,
    nightWindow: tonightWindow(),
    sources: {
      weather: WEATHER_SOURCE,
      lightPollution: LIGHT_POLLUTION_SOURCE,
      places: "OpenStreetMap (Overpass, Nominatim)",
    },
  };

  return NextResponse.json(response);
}
