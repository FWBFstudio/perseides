import type { Coordinates, Destination } from "@/types";
import { getLightPollution } from "@/lib/providers/light-pollution";

/**
 * Transformation des zones astronomiques en destinations humaines.
 *
 * 1. Overpass (OpenStreetMap) : UNE requête groupée pour toutes les zones
 *    (le serveur public limite les requêtes concurrentes par IP) — lieux
 *    publics accessibles dans un rayon de 3,5 km : points de vue, aires de
 *    pique-nique, aires de repos, parkings non privés.
 * 2. Garde-fou ciel : le lieu retenu est ré-échantillonné dans l'atlas de
 *    pollution lumineuse ; il est rejeté si son ciel est nettement plus
 *    lumineux que celui de la zone (perte > 0.3 mag/arcsec²).
 * 3. Nominatim (reverse, niveau commune) nomme la zone. Sans POI fiable, la
 *    destination reste honnête : « Zone favorable près de [commune] ».
 */

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse";
const USER_AGENT = "Perseides/0.1 (https://perseides-snowy.vercel.app)";
const SEARCH_RADIUS_M = 3500;
/** Perte de ciel maximale tolérée entre la zone et le POI (mag/arcsec²). */
const MAX_SKY_LOSS = 0.3;

interface OverpassElement {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface RankedPoi extends Coordinates {
  kind: string;
  name: string | null;
  rank: number;
}

/**
 * Types de lieux, avec leur valeur de « cadre d'observation » :
 * openSetting = espace ouvert au ciel (viewpoint, prairie, aire) — les
 * signaux qu'on utilise pour proposer un « meilleur cadre local ». Les
 * parkings restent utiles (accès) mais avec une confiance moindre.
 * Volontairement absents : forêts denses (mauvaise vue du ciel) et tags
 * peu fiables comme street_lamp (couverture trop inégale).
 */
const POI_KINDS: {
  match: (tags: Record<string, string>) => boolean;
  kind: string;
  preference: number;
  openSetting: boolean;
}[] = [
  { match: (t) => t.tourism === "viewpoint", kind: "viewpoint", preference: 3, openSetting: true },
  { match: (t) => t.tourism === "picnic_site", kind: "picnic_site", preference: 2.5, openSetting: true },
  { match: (t) => t.landuse === "meadow" || t.natural === "grassland", kind: "meadow", preference: 2.2, openSetting: true },
  { match: (t) => t.tourism === "camp_site", kind: "camp_site", preference: 2, openSetting: true },
  { match: (t) => t.landuse === "recreation_ground", kind: "open_area", preference: 1.8, openSetting: true },
  { match: (t) => t.amenity === "parking", kind: "parking", preference: 1.5, openSetting: false },
];

/** Types considérés comme « cadre ouvert » pour un meilleur setting local. */
export const OPEN_SETTING_KINDS = new Set(
  POI_KINDS.filter((k) => k.openSetting).map((k) => k.kind)
);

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

/** Rayon réduit pour les surfaces ouvertes (coût Overpass ∝ aire). */
const OPEN_AREA_RADIUS_M = 2000;

/**
 * Une seule requête Overpass pour toutes les zones (limite d'IP du serveur
 * public). Les clauses « surfaces » (prairies, terrains ouverts) sont chères :
 * elles ne sont demandées que pour les zones `wantOpen` (candidates au
 * meilleur cadre local), en `way` uniquement et sur un rayon réduit.
 */
async function overpassPoisAllZones(
  zones: { point: Coordinates; wantOpen: boolean }[]
): Promise<OverpassElement[]> {
  const clauses = zones
    .flatMap(({ point, wantOpen }) => {
      const around = `around:${SEARCH_RADIUS_M},${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
      const aroundOpen = `around:${OPEN_AREA_RADIUS_M},${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
      const base = [
        `nwr(${around})["tourism"="viewpoint"];`,
        `nwr(${around})["tourism"="picnic_site"];`,
        `nwr(${around})["tourism"="camp_site"]["access"!="private"];`,
        `nwr(${around})["amenity"="parking"]["access"!="private"]["access"!="no"];`,
      ];
      if (wantOpen) {
        base.push(
          `way(${aroundOpen})["landuse"="meadow"]["access"!="private"];`,
          `way(${aroundOpen})["natural"="grassland"]["access"!="private"];`,
          `way(${aroundOpen})["landuse"="recreation_ground"]["access"!="private"];`
        );
      }
      return base;
    })
    .join("\n");
  const query = `[out:json][timeout:10];(${clauses});out center 200;`;

  try {
    const res = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(11000),
    });
    if (!res.ok) {
      console.warn(`[places] Overpass HTTP ${res.status}`);
      return [];
    }
    const json = (await res.json()) as { elements?: OverpassElement[] };
    return json.elements ?? [];
  } catch (error) {
    console.warn(`[places] Overpass indisponible: ${(error as Error).message}`);
    return [];
  }
}

/** Nom de la commune la plus proche (Nominatim, niveau commune). */
async function nearestTown(point: Coordinates): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      lat: point.lat.toFixed(5),
      lon: point.lon.toFixed(5),
      format: "jsonv2",
      zoom: "10",
      "accept-language": "fr",
    });
    const res = await fetch(`${NOMINATIM_URL}?${params}`, {
      headers: { "User-Agent": USER_AGENT },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { name?: string };
    return json.name || null;
  } catch {
    return null;
  }
}

function rankPoisNear(zone: Coordinates, elements: OverpassElement[]): RankedPoi[] {
  return elements
    .flatMap((el) => {
      const tags = el.tags ?? {};
      const kind = POI_KINDS.find((k) => k.match(tags));
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      if (!kind || lat === undefined || lon === undefined) return [];
      const distKm = haversineKm(zone, { lat, lon });
      if (distKm > SEARCH_RADIUS_M / 1000) return [];
      return [
        {
          lat,
          lon,
          kind: kind.kind,
          name: tags.name || null,
          // Préférence de type, bonus si nommé, malus distance à la zone.
          rank: kind.preference + (tags.name ? 0.75 : 0) - distKm * 0.4,
        },
      ];
    })
    .sort((a, b) => b.rank - a.rank);
}

async function resolveZone(
  zone: Coordinates,
  zoneMpsas: number | null,
  elements: OverpassElement[]
): Promise<Destination> {
  const town = await nearestTown(zone);

  // Garde-fou ciel : premier POI dont le ciel reste comparable à la zone.
  for (const poi of rankPoisNear(zone, elements).slice(0, 6)) {
    const light = await getLightPollution(poi);
    if (
      zoneMpsas === null ||
      (light !== null && light.mpsas >= zoneMpsas - MAX_SKY_LOSS)
    ) {
      return {
        lat: +poi.lat.toFixed(5),
        lon: +poi.lon.toFixed(5),
        name: poi.name,
        kind: poi.kind,
        town,
        confidence: "poi",
        mpsas: light ? +light.mpsas.toFixed(2) : null,
      };
    }
  }

  // Aucun lieu fiable : on reste honnête, la destination est la zone elle-même.
  return {
    lat: +zone.lat.toFixed(4),
    lon: +zone.lon.toFixed(4),
    name: null,
    kind: "area",
    town,
    confidence: "area",
    mpsas: zoneMpsas,
  };
}

/**
 * Résout toutes les zones en destinations : un appel Overpass groupé, puis
 * résolution par zone (Nominatim + garde-fou ciel). `wantOpen` active la
 * recherche de surfaces ouvertes (prairies…) pour cette zone.
 */
export async function findDestinations(
  zones: { zone: Coordinates; zoneMpsas: number | null; wantOpen?: boolean }[]
): Promise<Destination[]> {
  if (zones.length === 0) return [];
  const elements = await overpassPoisAllZones(
    zones.map((z) => ({ point: z.zone, wantOpen: z.wantOpen === true }))
  );
  return Promise.all(
    zones.map(({ zone, zoneMpsas }) => resolveZone(zone, zoneMpsas, elements))
  );
}
