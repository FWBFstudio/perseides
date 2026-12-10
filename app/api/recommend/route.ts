import { NextResponse } from "next/server";
import { generateCandidates } from "@/lib/candidates";
import {
  getLightPollution,
  LIGHT_POLLUTION_SOURCE,
} from "@/lib/providers/light-pollution";
import {
  getNightWeather,
  localHour,
  nightMinutes,
  tonightWindow,
  WEATHER_SOURCE,
} from "@/lib/providers/weather";
import { darknessFactor, localDate, moonForNight } from "@/lib/providers/moon";
import { CURRENT_SHOWER } from "@/lib/events/showers";
import { debugSurfacesEnabled } from "@/lib/debug";
import { radiantState } from "@/lib/astro/radiant";
import { lightScoreOf } from "@/lib/scoring";
import {
  auditHours,
  bestObservingWindow,
  type ObservationWindow,
} from "@/lib/observation";
import { skyRank } from "@/lib/sky-quality";
import { auditCandidates, buildRecommendations, decide } from "@/lib/recommend";
import { getRouteAccess, isReachable } from "@/lib/providers/routing";
import type {
  ShowerGuidance, RecommendResponse, SpotResult } from "@/types";

export const runtime = "nodejs";

/**
 * Calcule la recommandation d'observation pour une position.
 * La position n'est ni stockée ni journalisée : elle ne sert qu'au calcul.
 * `moonDate` (debug uniquement) : simule la Lune d'une autre nuit
 * ("YYYY-MM-DD") sans changer la météo, pour les tests de nuits lunaires.
 * `debug: true` : joint un bloc de diagnostic à la réponse, pour comparer
 * deux analyses censées être identiques. Jamais renvoyé sans cette demande.
 */
export async function POST(request: Request) {
  let body: { lat?: number; lon?: number; moonDate?: string; debug?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  if (body === null || typeof body !== "object") {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { lat, lon } = body;
  const diagnosticsEnabled = debugSurfacesEnabled();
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

  const [weather, lights, routeAccess] = await Promise.all([
    getNightWeather(candidates),
    Promise.all(candidates.map((c) => getLightPollution(c))),
    getRouteAccess({ lat, lon }, candidates),
  ]);
  // Toutes les heures manipulées ensuite sont celles du LIEU ANALYSÉ.
  const { locations: weathers, zone } = weather;

  // Lune : calculée une fois à la position utilisateur (variation négligeable
  // sur ≤ 50 km), sur les heures réelles de la fenêtre nocturne.
  let moonHourTimes = weathers[0]?.hours.map((h) => h.time) ?? [];
  if (
    diagnosticsEnabled &&
    typeof body.moonDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.moonDate) &&
    Number.isFinite(Date.parse(`${body.moonDate}T12:00:00Z`))
  ) {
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
  const moon = moonForNight(lat, lon, moonHourTimes, zone.utcOffsetSeconds, zone.timeZone);

  // Hauteur du radiant heure par heure : elle décide du meilleur moment,
  // jamais du meilleur endroit (elle est identique à l'échelle des candidats).
  const hourTimes = weathers[0]?.hours.map((h) => h.time) ?? [];
  const radiantByHour = hourTimes.map((t) =>
    radiantState(CURRENT_SHOWER, lat, lon, localDate(t, zone.utcOffsetSeconds))
  );
  // Une heure ne vaut que si le ciel y est réellement noir : le crépuscule
  // astronomique borne la fin de nuit, quel que soit la hauteur du radiant.
  const darknessFactors = hourTimes.map((t) =>
    darknessFactor(lat, lon, localDate(t, zone.utcOffsetSeconds))
  );
  const radiantFactors = radiantByHour.map((r, i) => r.factor * darknessFactors[i]);

  const fullWindows: ObservationWindow[] = [];
  const results: SpotResult[] = candidates.map((candidate, i) => {
    const light = lights[i];
    const { summary, hours } = weathers[i];
    const lightScore = lightScoreOf(light);
    const window = bestObservingWindow(
      light?.mpsas ?? null,
      hours,
      moon.hourlyImpact,
      radiantFactors,
      darknessFactors
    );
    fullWindows[i] = window;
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
  const currentWindow = fullWindows[0];
  const peakIndex = Math.max(
    0,
    hourTimes.findIndex((t) => t.slice(11, 16) === currentWindow.peak)
  );
  const peakRadiant = radiantByHour[peakIndex] ?? radiantByHour[0];
  const nowLocal = new Intl.DateTimeFormat("fr-FR", {
    timeZone: zone.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  // Position de l'utilisateur dans la nuit décrite. Les heures du matin sont
  // ramenées après 24 h pour rester comparables à celles du soir.
  const toMin = (v: string) => {
    const [h, m] = v.split(":").map(Number);
    return (h < 12 ? h + 24 : h) * 60 + m;
  };
  const nowMin = nightMinutes(
    localHour(zone.timeZone),
    Number(nowLocal.slice(3, 5))
  );
  const inWindow =
    nowMin !== null &&
    nowMin >= toMin(currentWindow.start) &&
    nowMin <= toMin(currentWindow.end);
  const nightPhase: ShowerGuidance["phase"] = !inWindow
    ? nowMin === null || nowMin < toMin(currentWindow.start)
      ? "before"
      : "after"
    : nowMin >= toMin(currentWindow.peak)
      ? "afterPeak"
      : "during";

  const response: RecommendResponse = {
    decision: selection.decision,
    shower: {
      window: {
        start: currentWindow.start,
        end: currentWindow.end,
        peak: currentWindow.peak,
      },
      peakEnd: currentWindow.peakEnd,
      improvement: currentWindow.improvement,
      noAstronomicalNight: currentWindow.noAstronomicalNight,
      timeZone: zone.timeZone,
      radiantAltitude: Math.round(peakRadiant?.altitude ?? 0),
      radiantCardinal: peakRadiant?.cardinal ?? "NE",
      belowHorizon: radiantByHour.every((r) => r.belowHorizon),
      isNow: inWindow,
      phase: nightPhase,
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
    nightWindow: tonightWindow(zone.timeZone),
    sources: {
      weather: WEATHER_SOURCE,
      lightPollution: LIGHT_POLLUTION_SOURCE,
      places: "OpenStreetMap (Overpass, Nominatim)",
    },
  };

  // MODE DIAGNOSTIC. Sur demande explicite seulement (`debug: true` dans le
  // corps), pour comparer deux analyses qui devraient être identiques. Rien
  // n'est ajouté à la réponse normale, et aucune clé ni secret n'y figure.
  if (diagnosticsEnabled && body.debug === true) {
    const accessible = routeAccess.access.filter((a, i) => i > 0 && isReachable(a));
    return NextResponse.json({
      ...response,
      debug: {
        build: {
          commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
          env: process.env.VERCEL_ENV ?? "development",
          region: process.env.VERCEL_REGION ?? "local",
        },
        input: { lat, lon, moonDate: body.moonDate ?? null },
        analyzedAt: new Date().toISOString(),
        timezone: "Europe/Paris",
        shower: CURRENT_SHOWER.id,
        candidates: {
          generated: candidates.length,
          evaluated: results.length,
          reachable: accessible.length + 1,
          filteredOut: candidates.length - 1 - accessible.length,
          routeAccessReliable: routeAccess.reliable,
        },
        current: {
          lat: current.lat,
          lon: current.lon,
          mpsas: current.light.mpsas,
          quality: current.scoring.quality,
          meanCloudCover: current.weather.meanCloudCover,
          window: current.window,
        },
        moon: { illumination: moon.illumination, level: moon.level },
        picks: selection.picks.map(({ role, assessed }) => ({
          role,
          zone: { lat: assessed.spot.lat, lon: assessed.spot.lon },
          zoneMpsas: assessed.spot.light.mpsas,
          quality: assessed.spot.scoring.quality,
          gain: +(assessed.spot.scoring.quality - current.scoring.quality).toFixed(1),
          estMinutes: assessed.estMinutes,
          justified: +assessed.justified.toFixed(1),
          margin: +assessed.margin.toFixed(1),
        })),
        // Courbe horaire de la position de l'utilisateur, telle que le moteur
        // la calcule : qualité brute, score de classement pondéré par le
        // radiant et l'obscurité, et les entrées de chacun.
        hourly: auditHours(
          current.light.mpsas > 0 ? current.light.mpsas : null,
          current.weatherHours,
          moon.hourlyImpact,
          radiantFactors
        ),
        window: current.window,
        // Tous les candidats accessibles, tels que le moteur les a évalués.
        // Identité par coordonnées : les noms de lieux dépendent d'Overpass et
        // ne sont pas stables d'une analyse à l'autre.
        candidatesDetail: auditCandidates(reachable, current),
        // Une destination absente d'ici alors que son rôle est dans `picks`
        // signale un repli : POI non résolu, ou lieu écarté après coup.
        resolved: recommendations.map((r) => ({
          role: r.role,
          lat: r.destination.lat,
          lon: r.destination.lon,
          name: r.destination.name,
          town: r.destination.town,
          confidence: r.destination.confidence,
          kind: r.destination.kind,
          quality: r.quality,
          mpsas: r.light.mpsas,
          distanceKm: r.distanceKm,
          drivingMinutes: r.drivingMinutes,
        })),
      },
    });
  }

  return NextResponse.json(response);
}
