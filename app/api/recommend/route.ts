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
import { darknessFactor, moonForNight, parisDate } from "@/lib/providers/moon";
import { CURRENT_SHOWER } from "@/lib/events/showers";
import { radiantState, viewingDirection, RADIANT_MODEL } from "@/lib/astro/radiant";
import { lightScoreOf } from "@/lib/scoring";
import { bestObservingWindow } from "@/lib/observation";
import { skyRank } from "@/lib/sky-quality";
import { buildRecommendations, decide } from "@/lib/recommend";
import { getRouteAccess, isReachable } from "@/lib/providers/routing";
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

  const [weathers, lights, routeAccess] = await Promise.all([
    getNightWeather(candidates),
    Promise.all(candidates.map((c) => getLightPollution(c))),
    getRouteAccess({ lat, lon }, candidates),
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

  // Hauteur du radiant heure par heure : elle décide du meilleur moment,
  // jamais du meilleur endroit (elle est identique à l'échelle des candidats).
  const hourTimes = weathers[0]?.hours.map((h) => h.time) ?? [];
  const radiantByHour = hourTimes.map((t) =>
    radiantState(CURRENT_SHOWER, lat, lon, parisDate(t))
  );
  // Une heure ne vaut que si le ciel y est réellement noir : le crépuscule
  // astronomique borne la fin de nuit, quel que soit la hauteur du radiant.
  const radiantFactors = radiantByHour.map(
    (r, i) => r.factor * darknessFactor(lat, lon, parisDate(hourTimes[i]))
  );

  const results: SpotResult[] = candidates.map((candidate, i) => {
    const light = lights[i];
    const { summary, hours } = weathers[i];
    const lightScore = lightScoreOf(light);
    const window = bestObservingWindow(
      light?.mpsas ?? null,
      hours,
      moon.hourlyImpact,
      radiantFactors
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
        peak: window.peak,
      },
    };
  });

  const current = results[0];

  // GARDE-FOU TERRE / EAU. L'échantillonnage radial place des points sans
  // savoir ce qu'il y a dessous : autour d'une ville côtière, une partie tombe
  // en mer, où l'absence d'éclairage donne mécaniquement les meilleurs scores.
  // Un candidat qu'aucune route n'atteint ne peut pas être une destination,
  // quelle que soit la qualité de son ciel. Le filtre ne touche à aucun score :
  // il retire des candidats, et le moteur choisit parmi ce qui reste.
  const reachable = results
    .slice(1)
    .filter((_, i) => isReachable(routeAccess.access[i + 1]));
  const selection = decide(reachable, current);
  const recommendations = await buildRecommendations(
    { lat, lon },
    selection,
    current
  );

  // Guidage : orienté sur le pic du créneau retenu pour la position actuelle.
  const currentWindow = current.window;
  const peakIndex = Math.max(
    0,
    hourTimes.findIndex((t) => t.slice(11, 16) === currentWindow.peak)
  );
  const peakRadiant = radiantByHour[peakIndex] ?? radiantByHour[0];
  const viewing = viewingDirection(peakRadiant?.azimuth ?? 45);
  const nowLocal = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  const inWindow = (() => {
    const toMin = (v: string) => {
      const [h, m] = v.split(":").map(Number);
      // La nuit franchit minuit : on ramène les heures du matin après 24h.
      return (h < 12 ? h + 24 : h) * 60 + m;
    };
    const n = toMin(nowLocal);
    return n >= toMin(currentWindow.start) && n <= toMin(currentWindow.end);
  })();

  const response: RecommendResponse = {
    decision: selection.decision,
    shower: {
      window: {
        start: currentWindow.start,
        end: currentWindow.end,
        peak: currentWindow.peak,
      },
      radiantAltitude: Math.round(peakRadiant?.altitude ?? 0),
      radiantCardinal: peakRadiant?.cardinal ?? "NE",
      viewingCardinal: viewing.cardinal,
      viewingAltitude: RADIANT_MODEL.recommendedViewingAltitudeDeg,
      belowHorizon: radiantByHour.every((r) => r.belowHorizon),
      isNow: inWindow,
    },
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
