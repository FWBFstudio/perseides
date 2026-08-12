import type { Coordinates } from "@/types";

/**
 * Temps de trajet routier : OSRM (serveur public de démonstration, gratuit).
 * Un seul appel « table » pour toutes les destinations. En cas d'échec ou de
 * lenteur, on retourne null : l'interface retombe sur la distance seule,
 * sans fabriquer de temps de trajet.
 */

const OSRM_URL = "https://router.project-osrm.org/table/v1/driving";

export async function getDrivingMinutes(
  origin: Coordinates,
  destinations: Coordinates[]
): Promise<(number | null)[]> {
  if (destinations.length === 0) return [];
  try {
    const coords = [origin, ...destinations]
      .map((c) => `${c.lon.toFixed(5)},${c.lat.toFixed(5)}`)
      .join(";");
    const res = await fetch(`${OSRM_URL}/${coords}?sources=0&annotations=duration`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = (await res.json()) as {
      code: string;
      durations?: (number | null)[][];
    };
    if (json.code !== "Ok" || !json.durations?.[0]) throw new Error("OSRM sans durées");
    // durations[0] = [origine→origine, origine→dest1, …]
    return destinations.map((_, i) => {
      const seconds = json.durations![0][i + 1];
      return typeof seconds === "number" ? Math.round(seconds / 60) : null;
    });
  } catch {
    return destinations.map(() => null);
  }
}
