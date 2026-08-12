import type { Coordinates } from "@/types";

/**
 * Temps de trajet routier : OSRM (serveur public de démonstration, gratuit).
 * Un seul appel « table » pour toutes les destinations. En cas d'échec ou de
 * lenteur, on retourne null : l'interface retombe sur la distance seule,
 * sans fabriquer de temps de trajet.
 *
 * La même réponse porte un second signal, gratuit : la distance entre le point
 * demandé et le point routier sur lequel OSRM l'a rattaché. Un lieu terrestre
 * se rattache à quelques dizaines ou centaines de mètres ; un point en pleine
 * eau se rattache à plusieurs kilomètres. C'est ce qui permet d'écarter une
 * destination inaccessible sans ajouter le moindre appel réseau.
 */

const OSRM_URL = "https://router.project-osrm.org/table/v1/driving";

/** Au-delà, le point demandé n'est pas sur le réseau routier : pleine eau. */
export const MAX_SNAP_METERS = 1500;
/**
 * Si la position de l'utilisateur elle-même se rattache aussi loin, c'est le
 * graphe qui manque, pas la terre : l'utilisateur est forcément quelque part.
 * Le serveur public répartit les requêtes sur des instances régionales, et une
 * région non couverte renvoie des rattachements de plusieurs centaines de km.
 * Dans ce cas on ne filtre rien plutôt que de tout rejeter à tort.
 */
const ORIGIN_SANITY_METERS = 2500;

export interface RouteAccess {
  /** Minutes de route depuis l'origine, null si OSRM n'a pas répondu. */
  minutes: number | null;
  /** Distance au réseau routier, null si inconnue. */
  snapMeters: number | null;
}

export async function getRouteAccess(
  origin: Coordinates,
  destinations: Coordinates[]
): Promise<{ access: RouteAccess[]; reliable: boolean }> {
  const empty = destinations.map(() => ({ minutes: null, snapMeters: null }));
  if (destinations.length === 0) return { access: [], reliable: false };
  try {
    const coords = [origin, ...destinations]
      .map((c) => `${c.lon.toFixed(5)},${c.lat.toFixed(5)}`)
      .join(";");
    const res = await fetch(`${OSRM_URL}/${coords}?sources=0&annotations=duration`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = (await res.json()) as {
      code: string;
      durations?: (number | null)[][];
      destinations?: { distance?: number }[];
    };
    if (json.code !== "Ok" || !json.durations?.[0]) throw new Error("OSRM sans durées");

    const snapOf = (i: number): number | null => {
      const d = json.destinations?.[i]?.distance;
      return typeof d === "number" ? d : null;
    };
    // destinations[0] = l'origine, qui sert de témoin de couverture.
    const originSnap = snapOf(0);
    const reliable = originSnap !== null && originSnap <= ORIGIN_SANITY_METERS;

    const access = destinations.map((_, i) => {
      const seconds = json.durations![0][i + 1];
      return {
        minutes: typeof seconds === "number" ? Math.round(seconds / 60) : null,
        snapMeters: reliable ? snapOf(i + 1) : null,
      };
    });
    return { access, reliable };
  } catch {
    return { access: empty, reliable: false };
  }
}

/** Vrai si le point est atteignable par la route, ou si rien ne permet d'en douter. */
export function isReachable(access: RouteAccess | undefined): boolean {
  if (!access || access.snapMeters === null) return true;
  return access.snapMeters <= MAX_SNAP_METERS;
}

export async function getDrivingMinutes(
  origin: Coordinates,
  destinations: Coordinates[]
): Promise<(number | null)[]> {
  const { access } = await getRouteAccess(origin, destinations);
  return access.map((a) => a.minutes);
}
