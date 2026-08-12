/**
 * Conversion équatorial (RA/Dec) vers horizontal (altitude/azimut).
 *
 * Calcul local, sans dépendance : temps sidéral de Greenwich (Meeus,
 * Astronomical Algorithms, formule du GMST à partir du jour julien), puis
 * trigonométrie sphérique standard. Précision très largement suffisante ici :
 * un radiant est une zone du ciel, pas une cible d'astrométrie.
 *
 * suncalc reste utilisé pour le Soleil et la Lune ; il n'expose pas de
 * conversion RA/Dec arbitraire, d'où cette fonction. Elle est validée par
 * recoupement avec suncalc sur la position du Soleil (voir les tests).
 */

const DEG = Math.PI / 180;

/** Jour julien à partir d'une date. */
export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/** Temps sidéral moyen de Greenwich, en degrés. */
export function greenwichSiderealTime(date: Date): number {
  const d = julianDay(date) - 2451545.0;
  const gmst = 280.46061837 + 360.98564736629 * d + 0.000387933 * ((d / 36525) ** 2);
  return ((gmst % 360) + 360) % 360;
}

export interface HorizontalPosition {
  /** Hauteur au-dessus de l'horizon, en degrés (négatif = sous l'horizon). */
  altitude: number;
  /** Azimut en degrés, 0 = nord, 90 = est. */
  azimuth: number;
}

/**
 * RA/Dec (degrés, J2000) vers alt/az pour une position et une date.
 * L'azimut est compté depuis le nord vers l'est, convention usuelle.
 */
export function equatorialToHorizontal(
  ra: number,
  dec: number,
  lat: number,
  lon: number,
  date: Date
): HorizontalPosition {
  const lst = greenwichSiderealTime(date) + lon; // temps sidéral local, degrés
  const hourAngle = (((lst - ra) % 360) + 360) % 360;

  const ha = hourAngle * DEG;
  const d = dec * DEG;
  const phi = lat * DEG;

  const sinAlt =
    Math.sin(d) * Math.sin(phi) + Math.cos(d) * Math.cos(phi) * Math.cos(ha);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / DEG;

  const azimuth =
    (Math.atan2(
      -Math.sin(ha) * Math.cos(d),
      Math.sin(d) * Math.cos(phi) - Math.cos(d) * Math.sin(phi) * Math.cos(ha)
    ) /
      DEG +
      360) %
    360;

  return { altitude, azimuth };
}

export type CardinalPoint =
  | "N"
  | "NE"
  | "E"
  | "SE"
  | "S"
  | "SW"
  | "W"
  | "NW";

const CARDINALS: CardinalPoint[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Azimut en degrés vers l'un des huit points cardinaux. */
export function azimuthToCardinal(azimuth: number): CardinalPoint {
  const normalized = ((azimuth % 360) + 360) % 360;
  return CARDINALS[Math.round(normalized / 45) % 8];
}
