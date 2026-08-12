import type { LightPollutionSample, NightWeather, SpotScore } from "@/types";

/**
 * Qualité d'observation intrinsèque d'un lieu (0–100) — sans la distance.
 *
 * Depuis le Sprint 3.1, la distance n'entre plus dans le score : la valeur du
 * déplacement est une décision séparée (lib/recommend.ts). Le score affiché
 * mesure uniquement « à quel point ce ciel est bon cette nuit ».
 *
 * Normalisations :
 * - lightScore : luminosité du ciel (mpsas) projetée linéairement entre
 *   17.5 (centre-ville très pollué) et 22.0 (ciel pur). L'échelle mpsas étant
 *   déjà logarithmique, une projection linéaire y est perceptuellement juste.
 * - skyScore : 1 − nuages moyens/100, moins une pénalité de précipitations
 *   (0.25 par mm cumulé sur la nuit, plafonnée à 0.5).
 */

export const QUALITY_WEIGHTS = {
  lightPollution: 0.6,
  cloudCover: 0.4,
} as const;

const MPSAS_WORST = 17.5;
const MPSAS_BEST = 22.0;

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

export function scoreSpot(
  light: LightPollutionSample | null,
  weather: NightWeather
): SpotScore {
  // Sans donnée de pollution lumineuse, on suppose un ciel médiocre plutôt
  // que d'avantager artificiellement le point.
  const mpsas = light?.mpsas ?? 19.0;

  const lightScore = clamp01((mpsas - MPSAS_WORST) / (MPSAS_BEST - MPSAS_WORST));
  const precipPenalty = Math.min(0.5, weather.totalPrecipitation * 0.25);
  const skyScore = clamp01(1 - weather.meanCloudCover / 100 - precipPenalty);

  const quality = Math.round(
    100 *
      (QUALITY_WEIGHTS.lightPollution * lightScore +
        QUALITY_WEIGHTS.cloudCover * skyScore)
  );

  return { quality, lightScore, skyScore };
}
