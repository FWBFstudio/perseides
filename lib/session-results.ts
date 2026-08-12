import type { RecommendResponse } from "@/types";

/**
 * Continuité de session : le dernier résultat d'observation survit à une
 * visite du ciel des vœux, à un retour arrière ou à un rafraîchissement.
 *
 * sessionStorage plutôt qu'un store en mémoire ou un cookie : la donnée meurt
 * avec l'onglet, n'est jamais transmise au serveur, et survit à un rechargement
 * complet de la page (ce qu'un contexte React ne fait pas). La position n'est
 * conservée que localement, le temps de la session, uniquement pour permettre
 * d'actualiser les conditions sans nouvelle friction.
 */

export const ANALYSIS_KEY = "perseides-last-analysis";

/** Au-delà, on propose d'actualiser plutôt que de relancer une analyse coûteuse. */
export const STALE_AFTER_MS = 90 * 60 * 1000;
/** Au-delà, on ne restaure plus : ce n'est plus le même moment de la nuit. */
export const EXPIRES_AFTER_MS = 12 * 60 * 60 * 1000;

export interface StoredAnalysis {
  data: RecommendResponse;
  position: { lat: number; lon: number };
  /** Horodatage de l'analyse (ms). */
  at: number;
  /** Libellé du lieu analysé, pour le rappeler au retour (jamais transmis). */
  label?: string;
}

export function saveAnalysis(
  data: RecommendResponse,
  position: { lat: number; lon: number },
  label?: string
): void {
  try {
    const payload: StoredAnalysis = { data, position, at: Date.now(), label };
    sessionStorage.setItem(ANALYSIS_KEY, JSON.stringify(payload));
  } catch {
    // stockage indisponible : la continuité est un confort, jamais un prérequis
  }
}

/** Retourne le dernier résultat s'il est encore restaurable, sinon null. */
export function loadAnalysis(): (StoredAnalysis & { stale: boolean }) | null {
  try {
    const raw = sessionStorage.getItem(ANALYSIS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAnalysis;
    if (
      !parsed?.data?.recommendations ||
      typeof parsed.at !== "number" ||
      !parsed.position
    ) {
      return null;
    }
    const age = Date.now() - parsed.at;
    if (age > EXPIRES_AFTER_MS) {
      clearAnalysis();
      return null;
    }
    return { ...parsed, stale: age > STALE_AFTER_MS };
  } catch {
    return null;
  }
}

export function clearAnalysis(): void {
  try {
    sessionStorage.removeItem(ANALYSIS_KEY);
  } catch {
    // idem
  }
}
