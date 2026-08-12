import type {
  Coordinates,
  Decision,
  Recommendation,
  RecommendationRole,
  SpotResult,
} from "@/types";
import { findDestinations } from "@/lib/providers/places";
import { getDrivingMinutes } from "@/lib/providers/routing";
import { skyRank } from "@/lib/sky-quality";

/**
 * Sprint 3.1 — la question n'est plus « quel est le meilleur ciel ? » mais
 * « est-ce que ça vaut le déplacement ? ».
 *
 * Deux notions séparées :
 * - qualité d'observation (scoring.ts) : pollution lumineuse + météo, 0–100 ;
 * - valeur du déplacement : le gain de qualité justifie-t-il les minutes de
 *   route ?
 *
 * Heuristique des minutes justifiées (non linéaire) :
 *   justified = gain × k(qualité actuelle) [+ bonus palier]
 * où k décroît quand la position actuelle est déjà bonne — rendements
 * décroissants : passer d'un ciel urbain à un ciel sombre justifie une vraie
 * route, gratter quelques points depuis un excellent ciel n'en justifie pas.
 *   k = 2.2 (qualité < 40) · 1.6 (< 65) · 1.0 (< 80) · 0.6 (≥ 80)
 * Bonus palier : +15 min si le candidat fait sauter ≥ 2 rangs de ciel pour
 * atteindre au moins « ciel sombre » (rang 4) — voir la Voie lactée pour la
 * première fois vaut plus que la même différence en points.
 *
 * Un candidat vaut le déplacement si justified ≥ minutes estimées ET gain ≥ 8.
 * Si aucun candidat ne vaut le déplacement → décision STAY : la position
 * actuelle EST la recommandation (avec, à titre d'information, le meilleur
 * ciel atteignable si son fond de ciel est ≥ 2× plus sombre).
 */

/** Minutes de route estimées avant l'appel OSRM (~55 km/h + départ). */
function estimateMinutes(km: number): number {
  return Math.round(5 + km * 1.1);
}

function coefficient(currentQuality: number): number {
  if (currentQuality >= 80) return 0.6;
  if (currentQuality >= 65) return 1.0;
  if (currentQuality >= 40) return 1.6;
  return 2.2;
}

interface Assessed {
  spot: SpotResult;
  gain: number;
  estMinutes: number;
  justified: number;
  /** Marge de justification : justified − estMinutes (> 0 = ça vaut le coup). */
  margin: number;
}

function assess(spot: SpotResult, current: SpotResult): Assessed {
  const gain = spot.scoring.quality - current.scoring.quality;
  const estMinutes = estimateMinutes(spot.distanceKm);
  const currentRank = skyRank(current.light.mpsas > 0 ? current.light : null);
  const candidateRank = skyRank(spot.light.mpsas > 0 ? spot.light : null);
  let justified = Math.max(0, gain) * coefficient(current.scoring.quality);
  if (candidateRank >= 4 && candidateRank - currentRank >= 2) justified += 15;
  return { spot, gain, estMinutes, justified, margin: justified - estMinutes };
}

function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function samePlace(a: SpotResult, b: SpotResult): boolean {
  return haversineKm(a, b) < 3;
}

/** Élimination des dominés : un spot aussi loin ou plus mais pas meilleur. */
function paretoFront(assessed: Assessed[]): Assessed[] {
  return assessed.filter(
    (a) =>
      !assessed.some(
        (b) =>
          b !== a &&
          b.estMinutes <= a.estMinutes &&
          b.spot.scoring.quality >= a.spot.scoring.quality &&
          (b.estMinutes < a.estMinutes ||
            b.spot.scoring.quality > a.spot.scoring.quality)
      )
  );
}

export interface Selection {
  decision: Decision;
  picks: { role: RecommendationRole; assessed: Assessed }[];
}

export function decide(candidates: SpotResult[], current: SpotResult): Selection {
  const front = paretoFront(candidates.map((spot) => assess(spot, current)));
  const worth = front
    .filter((a) => a.gain >= 8 && a.margin >= 0)
    .sort((a, b) => b.margin - a.margin);

  if (worth.length === 0) {
    // STAY. À titre d'information seulement : le meilleur ciel atteignable,
    // si son fond de ciel est nettement plus sombre (≥ 2×, soit +0.75 mpsas).
    const darkest = [...front]
      .filter((a) => a.spot.light.mpsas >= current.light.mpsas + 0.75)
      .sort((a, b) => b.spot.light.mpsas - a.spot.light.mpsas)[0];
    return {
      decision: "stay",
      picks: darkest ? [{ role: "best_sky", assessed: darkest }] : [],
    };
  }

  const picks: { role: RecommendationRole; assessed: Assessed }[] = [];
  const balanced = worth[0];
  picks.push({ role: "balanced", assessed: balanced });

  // Option proche : nettement moins de route (≥ 15 min) pour un gain réel.
  const nearby = worth
    .filter(
      (a) =>
        !samePlace(a.spot, balanced.spot) &&
        a.estMinutes <= balanced.estMinutes - 15
    )
    .sort((a, b) => a.estMinutes - b.estMinutes)[0];
  if (nearby) picks.push({ role: "nearby", assessed: nearby });

  // Meilleur ciel : nettement plus sombre que le compromis (≥ +0.25 mpsas),
  // avec une tolérance de justification (on l'assume plus exigeant).
  const bestSky = front
    .filter(
      (a) =>
        a.spot.light.mpsas >= balanced.spot.light.mpsas + 0.25 &&
        a.gain >= 8 &&
        a.justified >= 0.6 * a.estMinutes &&
        picks.every((p) => !samePlace(p.assessed.spot, a.spot))
    )
    .sort((a, b) => b.spot.light.mpsas - a.spot.light.mpsas)[0];
  if (bestSky) picks.push({ role: "best_sky", assessed: bestSky });

  return { decision: "move", picks };
}

/**
 * Rapport de luminance du fond de ciel vs position actuelle : l'écart de
 * mpsas est logarithmique, 10^(0.4·Δ) donne le vrai rapport. Retourné
 * uniquement à partir de ×1.5 (en dessous, pas parlant).
 */
export function improvementRatio(
  destMpsas: number | null,
  currentMpsas: number
): number | null {
  if (destMpsas === null || destMpsas <= 0 || currentMpsas <= 0) return null;
  const ratio = Math.pow(10, 0.4 * (destMpsas - currentMpsas));
  if (ratio < 1.5) return null;
  return ratio >= 3 ? Math.round(ratio) : Math.round(ratio * 10) / 10;
}

/** Construit les recommandations finales : destinations réelles + trajets. */
export async function buildRecommendations(
  user: Coordinates,
  selection: Selection,
  current: SpotResult
): Promise<Recommendation[]> {
  const { picks } = selection;
  if (picks.length === 0) return [];

  const destinations = await findDestinations(
    picks.map(({ assessed }) => ({
      zone: { lat: assessed.spot.lat, lon: assessed.spot.lon },
      zoneMpsas: assessed.spot.light.mpsas > 0 ? assessed.spot.light.mpsas : null,
    }))
  );

  const drivingMinutes = await getDrivingMinutes(user, destinations);

  return picks.map(({ role, assessed }, i) => {
    const destination = destinations[i];
    const { spot } = assessed;
    // Le ciel affiché est celui du lieu exact quand on le connaît.
    const light =
      destination.mpsas !== null
        ? { ...spot.light, mpsas: destination.mpsas }
        : spot.light;
    return {
      role,
      destination,
      distanceKm: Math.round(haversineKm(user, destination)),
      drivingMinutes: drivingMinutes[i],
      weather: spot.weather,
      light,
      skyRank: skyRank(light.mpsas > 0 ? light : null),
      quality: spot.scoring.quality,
      // Badge honnête : marge large = « ça vaut le trajet », sinon « gain net ».
      worthiness: assessed.justified >= 1.4 * assessed.estMinutes ? "strong" : "fair",
      improvementRatio: improvementRatio(
        light.mpsas > 0 ? light.mpsas : null,
        current.light.mpsas
      ),
    };
  });
}
