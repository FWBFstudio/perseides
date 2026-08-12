import type { LightPollutionSample } from "@/types";

/**
 * Classification humaine de la luminosité du ciel (mpsas, mesure SQM au zénith).
 * Seuils alignés sur les correspondances usuelles SQM ↔ échelle de Bortle
 * (Bortle 1–2 ≈ ≥21.7, Bortle 3 ≈ 21.3–21.7, Bortle 4 ≈ 20.8–21.3,
 * Bortle 4.5–5 ≈ 20.0–20.8, Bortle 5–6 ≈ 19.0–20.0, Bortle 7 ≈ 18.0–19.0,
 * Bortle 8–9 < 18.0). La valeur scientifique reste affichée à côté.
 */

export interface SkyQuality {
  label: string;
  description: string;
  /** Rang 0 (pire) → 6 (meilleur), utile pour la hiérarchie visuelle. */
  rank: number;
}

export function classifySky(sample: LightPollutionSample | null): SkyQuality {
  if (!sample || sample.mpsas <= 0) {
    return { label: "Qualité inconnue", description: "Donnée indisponible ici", rank: 0 };
  }
  const m = sample.mpsas;
  if (m >= 21.7)
    return { label: "Ciel exceptionnel", description: "Voie lactée éclatante", rank: 6 };
  if (m >= 21.3)
    return { label: "Ciel très sombre", description: "Très faible pollution lumineuse", rank: 5 };
  if (m >= 20.8)
    return { label: "Ciel sombre", description: "Faible pollution lumineuse", rank: 4 };
  if (m >= 20.0)
    return { label: "Ciel de campagne", description: "Pollution lumineuse modérée", rank: 3 };
  if (m >= 19.0)
    return { label: "Ciel périurbain", description: "Pollution lumineuse sensible", rank: 2 };
  if (m >= 18.0)
    return { label: "Ciel urbain", description: "Forte pollution lumineuse", rank: 1 };
  return { label: "Ciel très pollué", description: "Très forte pollution lumineuse", rank: 0 };
}

/** Libellé global des conditions à partir du score 0–100. */
export function conditionsLabel(score: number): string {
  if (score >= 80) return "Excellentes conditions";
  if (score >= 65) return "Très bonnes conditions";
  if (score >= 50) return "Bonnes conditions";
  if (score >= 35) return "Conditions moyennes";
  return "Conditions difficiles";
}
