import type { LightPollutionSample } from "@/types";

/**
 * Rang de qualité du ciel (0 pire → 6 meilleur, -1 inconnu), à partir de la
 * luminosité au zénith (mpsas, mesure SQM). Seuils alignés sur les
 * correspondances usuelles SQM ↔ échelle de Bortle :
 * 6 ≥ 21.7 (Bortle 1–2) · 5 ≥ 21.3 (B3) · 4 ≥ 20.8 (B4) · 3 ≥ 20.0 (B4–5)
 * · 2 ≥ 19.0 (B5–6) · 1 ≥ 18.0 (B7) · 0 < 18.0 (B8–9).
 * Les libellés humains (FR/EN) vivent côté interface, dans lib/i18n.ts.
 */
export function skyRank(sample: LightPollutionSample | null): number {
  if (!sample || sample.mpsas <= 0) return -1;
  const m = sample.mpsas;
  if (m >= 21.7) return 6;
  if (m >= 21.3) return 5;
  if (m >= 20.8) return 4;
  if (m >= 20.0) return 3;
  if (m >= 19.0) return 2;
  if (m >= 18.0) return 1;
  return 0;
}
