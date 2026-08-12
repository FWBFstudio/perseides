import type {
  Candidate,
  Coordinates,
  Recommendation,
  RecommendationRole,
  SpotResult,
} from "@/types";
import { findDestinations } from "@/lib/providers/places";
import { getDrivingMinutes } from "@/lib/providers/routing";
import { classifySky, conditionsLabel } from "@/lib/sky-quality";

/**
 * Sélection des recommandations : plutôt que trois cartes presque identiques,
 * chaque proposition a un rôle distinct et une raison d'exister :
 * - best   : meilleur équilibre ciel / météo / trajet (score global max) ;
 * - darkest: ciel nettement plus sombre que le meilleur équilibre (≥ +0.25 mag),
 *            pour qui accepte de rouler davantage ;
 * - closest: amélioration réelle (≥ +8 points vs position actuelle) à moins de
 *            15 km, pour un trajet minimal.
 * Un rôle est omis s'il n'apporte rien de distinct : mieux vaut 1 ou 2
 * recommandations claires que 3 clones.
 */

const ROLE_REASONS: Record<RecommendationRole, string> = {
  best: "Le meilleur équilibre entre ciel, météo et trajet autour de toi.",
  darkest: "Le ciel le plus sombre à ta portée, si tu acceptes de rouler un peu plus.",
  closest: "Une vraie amélioration à quelques minutes de route.",
};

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

function samePlace(a: Candidate, b: Candidate): boolean {
  return haversineKm(a, b) < 3;
}

export function selectSpots(
  ranked: SpotResult[],
  current: SpotResult
): { role: RecommendationRole; spot: SpotResult }[] {
  const best = ranked[0];
  if (!best) return [];
  const picks: { role: RecommendationRole; spot: SpotResult }[] = [
    { role: "best", spot: best },
  ];

  const darkest = [...ranked]
    .filter((s) => s.light.mpsas > 0 && !samePlace(s, best))
    .sort((a, b) => b.light.mpsas - a.light.mpsas || a.distanceKm - b.distanceKm)[0];
  if (darkest && darkest.light.mpsas >= best.light.mpsas + 0.25) {
    picks.push({ role: "darkest", spot: darkest });
  }

  const closest = ranked.find(
    (s) =>
      s.distanceKm <= 15 &&
      s.scoring.score >= current.scoring.score + 8 &&
      picks.every((p) => !samePlace(p.spot, s))
  );
  if (closest) picks.push({ role: "closest", spot: closest });

  return picks;
}

/**
 * Comparaison honnête avec la position actuelle : l'écart de mpsas est
 * logarithmique, 10^(0.4·Δ) donne le vrai rapport de luminance du fond de
 * ciel. On ne l'affiche qu'à partir de ×1.5.
 */
export function improvementPhrase(
  destMpsas: number | null,
  currentMpsas: number
): string | null {
  if (destMpsas === null || destMpsas <= 0 || currentMpsas <= 0) return null;
  const ratio = Math.pow(10, 0.4 * (destMpsas - currentMpsas));
  if (ratio >= 1.5) {
    const rounded = ratio >= 3 ? Math.round(ratio) : Math.round(ratio * 10) / 10;
    return `Fond de ciel environ ${String(rounded).replace(".", ",")}× plus sombre qu'à ta position.`;
  }
  return null;
}

/** Construit les recommandations finales : destinations réelles + trajets. */
export async function buildRecommendations(
  user: Coordinates,
  picks: { role: RecommendationRole; spot: SpotResult }[],
  current: SpotResult
): Promise<Recommendation[]> {
  const destinations = await findDestinations(
    picks.map(({ spot }) => ({
      zone: { lat: spot.lat, lon: spot.lon },
      zoneMpsas: spot.light.mpsas > 0 ? spot.light.mpsas : null,
    }))
  );

  const drivingMinutes = await getDrivingMinutes(user, destinations);

  return picks.map(({ role, spot }, i) => {
    const destination = destinations[i];
    // Le ciel affiché est celui du lieu exact quand on le connaît.
    const light =
      destination.mpsas !== null
        ? { ...spot.light, mpsas: destination.mpsas }
        : spot.light;
    return {
      role,
      reason: ROLE_REASONS[role],
      destination,
      distanceKm: Math.round(haversineKm(user, destination)),
      drivingMinutes: drivingMinutes[i],
      weather: spot.weather,
      light,
      sky: classifySky(light.mpsas > 0 ? light : null),
      score: spot.scoring.score,
      conditions: conditionsLabel(spot.scoring.score),
      improvement: improvementPhrase(
        light.mpsas > 0 ? light.mpsas : null,
        current.light.mpsas
      ),
    };
  });
}
