import type { LightPollutionSample } from "@/types";

/**
 * Composante « skyglow » de la qualité d'observation.
 *
 * lightScore : luminosité du ciel (mpsas) projetée linéairement entre
 * 17.5 (centre-ville très pollué) et 22.0 (ciel pur). L'échelle mpsas étant
 * déjà logarithmique, une projection linéaire y est perceptuellement juste.
 *
 * Depuis le Sprint 3.2, la qualité globale d'un lieu est horaire et vit dans
 * lib/observation.ts (skyglow + météo horaire + lune horaire). La valeur
 * mpsas affichée reste la donnée brute de l'atlas, jamais modifiée par la
 * Lune ni par la météo.
 */

const MPSAS_WORST = 17.5;
const MPSAS_BEST = 22.0;

export function lightScoreOf(light: LightPollutionSample | null): number {
  // Sans donnée de pollution lumineuse, on suppose un ciel médiocre plutôt
  // que d'avantager artificiellement le point.
  const mpsas = light && light.mpsas > 0 ? light.mpsas : 19.0;
  return Math.min(1, Math.max(0, (mpsas - MPSAS_WORST) / (MPSAS_BEST - MPSAS_WORST)));
}
