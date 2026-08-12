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
import { moonForNight } from "@/lib/providers/moon";
import { lightScoreOf } from "@/lib/scoring";
import { bestObservingWindow } from "@/lib/observation";
import { skyRank } from "@/lib/sky-quality";
import { buildRecommendations, decide } from "@/lib/recommend";
import type { RecommendResponse, SpotResult } from "@/types";

export const runtime = "nodejs";

/**
 * Calcule la recommandation d'observation pour une position.
 * La position n'est ni stockée ni journalisée : elle ne sert qu'au calcul.
 * `moonDate` (debug uniquement) : simule la Lune d'une autre nuit
 * ("YYYY-MM-DD") sans changer la météo — sert aux tests de nuits lunaires.
 */
export async function POST(request: Request) {
  let body: { lat?: number; lon?: number; moonDate?: string };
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

  // Lune : calculée une fois à la position utilisateur (variation négligeable
  // sur ≤ 50 km), sur les heures réelles de la fenêtre nocturne.
  let moonHourTimes = weathers[0]?.hours.map((h) => h.time) ?? [];
  if (body.moonDate && /^\d{4}-\d{2}-\d{2}$/.test(body.moonDate)) {
    const base = new Date(`${body.moonDate}T12:00:00Z`);
    const next = new Date(base.getTime() + 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);
    moonHourTimes = moonHourTimes.map((t) => {
      const hour = t.slice(11, 13);
      const day = hour >= "12" ? body.moonDate! : next;
      return `${day}T${t.slice(11)}`;
    });
  }
  const moon = moonForNight(lat, lon, moonHourTimes);

  const results: SpotResult[] = candidates.map((candidate, i) => {
    const light = lights[i];
    const { summary, hours } = weathers[i];
    const lightScore = lightScoreOf(light);
    const window = bestObservingWindow(
      light?.mpsas ?? null,
      hours,
      moon.hourlyImpact
    );
    return {
      ...candidate,
      lat: +candidate.lat.toFixed(4),
      lon: +candidate.lon.toFixed(4),
      light: light
        ? { ratio: +light.ratio.toFixed(2), mpsas: +light.mpsas.toFixed(2) }
        : { ratio: -1, mpsas: -1 },
      weather: {
        meanCloudCover: Math.round(summary.meanCloudCover),
        totalPrecipitation: +summary.totalPrecipitation.toFixed(1),
      },
      weatherHours: hours,
      scoring: {
        quality: window.quality,
        lightScore,
        skyScore: 1 - window.meanCloudCover / 100,
      },
      window: {
        start: window.start,
        end: window.end,
        wholeNight: window.wholeNight,
      },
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
    moon: {
      illumination: moon.illumination,
      riseLocal: moon.riseLocal,
      setLocal: moon.setLocal,
      level: moon.level,
      optimal: moon.optimal,
    },
    current: {
      quality: current.scoring.quality,
      skyRank: skyRank(current.light.mpsas > 0 ? current.light : null),
      light: current.light,
      weather: current.weather,
      window: current.window,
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
