import type { Candidate, Coordinates } from "@/types";

const EARTH_RADIUS_KM = 6371;

const BEARINGS: { label: string; degrees: number }[] = [
  { label: "N", degrees: 0 },
  { label: "NE", degrees: 45 },
  { label: "E", degrees: 90 },
  { label: "SE", degrees: 135 },
  { label: "S", degrees: 180 },
  { label: "SO", degrees: 225 },
  { label: "O", degrees: 270 },
  { label: "NO", degrees: 315 },
];

/**
 * Anneaux resserrés en local (4/8/15 km) pour détecter une « sortie de ville »
 * à quelques minutes, puis élargis (25/50 km) pour les vrais ciels sombres.
 * 5 anneaux × 8 directions + position = 41 points, toujours 1 seul appel météo.
 */
const RADII_KM = [4, 8, 15, 25, 50];

/** Point d'arrivée depuis un point, un cap et une distance (formule orthodromique directe). */
function destination(from: Coordinates, bearingDeg: number, distanceKm: number): Coordinates {
  const δ = distanceKm / EARTH_RADIUS_KM;
  const θ = (bearingDeg * Math.PI) / 180;
  const φ1 = (from.lat * Math.PI) / 180;
  const λ1 = (from.lon * Math.PI) / 180;

  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ)
  );
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2)
    );

  return {
    lat: (φ2 * 180) / Math.PI,
    lon: ((((λ2 * 180) / Math.PI + 540) % 360) - 180),
  };
}

/**
 * Génère les points candidats autour de l'utilisateur : 8 directions × 3 distances,
 * plus la position actuelle en tête. Méthode déterministe, volontairement simple.
 */
export function generateCandidates(origin: Coordinates): Candidate[] {
  const candidates: Candidate[] = [
    { ...origin, distanceKm: 0, bearing: null },
  ];
  for (const radius of RADII_KM) {
    for (const bearing of BEARINGS) {
      const point = destination(origin, bearing.degrees, radius);
      candidates.push({ ...point, distanceKm: radius, bearing: bearing.label });
    }
  }
  return candidates;
}
