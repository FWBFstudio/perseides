/**
 * Analyse d'une saisie de lieu : un seul champ pour une ville, une adresse
 * ou des coordonnées GPS.
 *
 * Des coordonnées explicites ne doivent jamais partir vers un service de
 * géocodage : c'est le chemin le plus court entre la saisie et l'analyse.
 * Le risque inverse est de prendre une adresse pour des coordonnées
 * (« 10 avenue du 8 mai » contient deux nombres). Le critère retenu est donc
 * strict : la saisie n'est lue comme des coordonnées que s'il ne reste rien
 * d'autre que deux nombres, des séparateurs et d'éventuels repères
 * cardinaux.
 */

export type LocationInput =
  | { kind: "coordinates"; lat: number; lon: number }
  | { kind: "place"; query: string }
  | { kind: "invalid"; reason: "coordinates" | "empty" };

const NUMBER = /-?\d+(?:[.,]\d+)?/g;
/** Ce qui est toléré autour des nombres dans une saisie de coordonnées. */
const COORDINATE_NOISE = /[\s,;:°'"NSEWnsewOo]/g;

export function parseLocationInput(raw: string): LocationInput {
  const input = raw.trim();
  if (input.length === 0) return { kind: "invalid", reason: "empty" };

  const numbers = input.match(NUMBER) ?? [];
  const rest = input.replace(NUMBER, "").replace(COORDINATE_NOISE, "");

  // Deux nombres et rien d'autre : c'est une paire de coordonnées.
  if (numbers.length === 2 && rest.length === 0) {
    const values = numbers.map((n) => parseFloat(n.replace(",", ".")));
    let [lat, lon] = values;

    // Repères cardinaux éventuels : « 48.85 N, 2.35 E » ou « 33.87 S ».
    const upper = input.toUpperCase();
    if (/\bS\b|\d\s*°?\s*S/.test(upper)) lat = -Math.abs(lat);
    if (/\bW\b|\d\s*°?\s*W/.test(upper)) lon = -Math.abs(lon);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    ) {
      return { kind: "invalid", reason: "coordinates" };
    }
    return { kind: "coordinates", lat, lon };
  }

  return { kind: "place", query: input };
}

/** Libellé court d'une position, pour indiquer le lieu analysé. */
export function formatCoordinates(lat: number, lon: number): string {
  return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}
