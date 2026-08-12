import { gunzipSync } from "node:zlib";
import type { Coordinates, LightPollutionSample } from "@/types";

/**
 * Pollution lumineuse : Light Pollution Atlas 2025 de David Lorenz
 * (https://djlorenz.github.io/astronomy/lp/), recalcul de l'atlas de Cinzano
 * à partir des données satellite VIIRS (EOG, Colorado School of Mines).
 *
 * Format : tuiles binaires de 5°×5° (600×600 points, résolution 1/120°).
 * Le premier point (coin sud-ouest) est encodé sur 2 octets, chaque valeur
 * suivante est un delta signé sur 1 octet. La valeur décompressée x donne le
 * ratio de luminosité artificielle : ratio = (5/195)·(e^(0.0195·x) − 1),
 * puis la luminosité du ciel : mpsas = 22 − 5·log(1 + ratio)/log(100).
 *
 * Attribution demandée par l'auteur ; données librement accessibles.
 */

export const LIGHT_POLLUTION_SOURCE =
  "Light Pollution Atlas 2025 (David Lorenz, base VIIRS/EOG)";

const TILE_BASE = "https://djlorenz.github.io/astronomy/binary_tiles/2025";

/** Cache mémoire des tuiles décompressées (~350 Ko par tuile, quelques tuiles par région). */
const tileCache = new Map<string, Promise<Int8Array | null>>();

function fetchTile(tilex: number, tiley: number): Promise<Int8Array | null> {
  const key = `${tilex}_${tiley}`;
  const cached = tileCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const res = await fetch(`${TILE_BASE}/binary_tile_${tilex}_${tiley}.dat.gz`, {
      // Les tuiles sont statiques : on laisse Next mettre la réponse en cache.
      cache: "force-cache",
    });
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    return new Int8Array(gunzipSync(Buffer.from(buffer)).buffer);
  })().catch(() => {
    tileCache.delete(key);
    return null;
  });

  tileCache.set(key, promise);
  return promise;
}

/**
 * Échantillonne l'atlas au point donné.
 * Retourne null si la tuile est indisponible (hors couverture ou réseau).
 */
export async function getLightPollution(
  point: Coordinates
): Promise<LightPollutionSample | null> {
  const lonFromDateLine = (((point.lon + 180) % 360) + 360) % 360;
  const latFromStart = point.lat + 65;
  const tilex = Math.floor(lonFromDateLine / 5) + 1;
  const tiley = Math.floor(latFromStart / 5) + 1;
  if (tiley < 1 || tiley > 28) return null;

  const data = await fetchTile(tilex, tiley);
  if (!data) return null;

  const ix = Math.round(120 * (lonFromDateLine - 5 * (tilex - 1) + 1 / 240));
  const iy = Math.round(120 * (latFromStart - 5 * (tiley - 1) + 1 / 240));

  let compressed = 128 * data[0] + data[1];
  for (let i = 1; i < iy; i++) compressed += data[600 * i + 1];
  for (let i = 1; i < ix; i++) compressed += data[600 * (iy - 1) + 1 + i];

  const ratio = (5 / 195) * (Math.exp(0.0195 * compressed) - 1);
  const mpsas = 22 - (5 * Math.log(1 + ratio)) / Math.log(100);

  return { ratio, mpsas };
}

/** Catégorie lisible pour l'utilisateur, dérivée de la luminosité du ciel. */
export function lightPollutionCategory(sample: LightPollutionSample): string {
  const { mpsas } = sample;
  if (mpsas >= 21.6) return "Ciel excellent";
  if (mpsas >= 21.0) return "Très bon ciel";
  if (mpsas >= 20.3) return "Bon ciel";
  if (mpsas >= 19.5) return "Ciel périurbain";
  if (mpsas >= 18.5) return "Ciel pollué";
  return "Ciel très pollué";
}
