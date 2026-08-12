import type { LightPollutionSample, NightWeather, SpotScore } from "@/types";

/**
 * Score d'observation V0 — déterministe et lisible.
 *
 * Normalisations :
 * - lightScore : luminosité du ciel (mpsas) projetée linéairement entre
 *   17.5 (centre-ville très pollué) et 22.0 (ciel pur). L'échelle mpsas étant
 *   déjà logarithmique, une projection linéaire y est perceptuellement juste.
 * - skyScore : 1 − nuages moyens/100, moins une pénalité de précipitations
 *   (0.25 par mm cumulé sur la nuit, plafonnée à 0.5).
 * - distanceScore : 1 − distance/60 km (plus proche = mieux).
 */

export const OBSERVATION_SCORE_WEIGHTS = {
  lightPollution: 0.5,
  cloudCover: 0.35,
  distance: 0.15,
} as const;

const MPSAS_WORST = 17.5;
const MPSAS_BEST = 22.0;
const MAX_DISTANCE_KM = 60;

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

export function scoreSpot(
  light: LightPollutionSample | null,
  weather: NightWeather,
  distanceKm: number
): SpotScore {
  // Sans donnée de pollution lumineuse, on suppose un ciel médiocre plutôt
  // que d'avantager artificiellement le point.
  const mpsas = light?.mpsas ?? 19.0;

  const lightScore = clamp01((mpsas - MPSAS_WORST) / (MPSAS_BEST - MPSAS_WORST));
  const precipPenalty = Math.min(0.5, weather.totalPrecipitation * 0.25);
  const skyScore = clamp01(1 - weather.meanCloudCover / 100 - precipPenalty);
  const distanceScore = clamp01(1 - distanceKm / MAX_DISTANCE_KM);

  const score = Math.round(
    100 *
      (OBSERVATION_SCORE_WEIGHTS.lightPollution * lightScore +
        OBSERVATION_SCORE_WEIGHTS.cloudCover * skyScore +
        OBSERVATION_SCORE_WEIGHTS.distance * distanceScore)
  );

  return { score, lightScore, skyScore, distanceScore };
}
