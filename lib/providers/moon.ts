import SunCalc from "suncalc";

/**
 * Éphémérides lunaires — calcul local via suncalc 1.9.0 (Agafonkin, BSD-2).
 * Précision de l'ordre de quelques minutes sur lever/coucher : largement
 * suffisant ici. Exécuté uniquement côté serveur (zéro impact bundle client).
 * NB : suncalc@2.x sur npm est une publication tierce cassée — rester en 1.9.
 *
 * Modèle d'impact horaire (heuristique documentée, pas une photométrie) :
 *   impact(h) = fraction_illuminée × max(0, sin(altitude))^0.5   ∈ [0, 1]
 * — une Lune sous l'horizon n'a pas d'impact, quelle que soit sa phase ;
 * — l'exposant 0.5 fait monter l'impact dès que la Lune est un peu haute.
 * L'altitude lunaire varie de façon négligeable sur ≤ 50 km : on calcule la
 * Lune une seule fois, à la position de l'utilisateur, pour tous les spots.
 */

export const MOONLIGHT_MODEL = {
  /** Exposant appliqué à sin(altitude) dans l'impact horaire. */
  altitudeExponent: 0.5,
  /** Seuils de classification de l'impact max de la nuit. */
  levels: { low: 0.05, moderate: 0.2, high: 0.45 },
  /** Fraction illuminée en dessous de laquelle la nuit est « optimale ». */
  optimalIllumination: 0.1,
} as const;

export type MoonLevel = "none" | "low" | "moderate" | "high";

export interface MoonNight {
  /** Fraction illuminée (0 = nouvelle lune, 1 = pleine lune). */
  illumination: number;
  /** Lever/coucher en heure locale Europe/Paris ("HH:MM"), null si absent ce jour-là. */
  riseLocal: string | null;
  setLocal: string | null;
  /** Impact max sur la fenêtre nocturne analysée. */
  maxImpact: number;
  level: MoonLevel;
  /** Nuit lunaire idéale (nouvelle lune ou impact nul). */
  optimal: boolean;
  /** Impact par heure, aligné sur les heures fournies. */
  hourlyImpact: number[];
}

/**
 * Part d'obscurité astronomique d'une heure, 0 à 1.
 * Le ciel n'est pleinement noir qu'une fois le Soleil sous -18 degrés
 * (crépuscule astronomique) ; entre -12 et -18 il s'éclaircit progressivement.
 * Sans ce facteur, le moteur pouvait recommander une fin de nuit déjà claire.
 */
export function darknessFactor(lat: number, lon: number, date: Date): number {
  const sunAlt = (SunCalc.getPosition(date, lat, lon).altitude * 180) / Math.PI;
  if (sunAlt >= -12) return 0;
  if (sunAlt <= -18) return 1;
  return (-12 - sunAlt) / 6;
}

/** Convertit une heure locale Europe/Paris "YYYY-MM-DDTHH:MM" en Date UTC. */
export function parisDate(isoLocal: string): Date {
  for (const offset of ["+02:00", "+01:00"]) {
    const candidate = new Date(`${isoLocal}:00${offset}`);
    const back = new Intl.DateTimeFormat("fr-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(candidate)
      .replace(", ", "T")
      .replace(" ", "T");
    if (back.startsWith(isoLocal.slice(0, 13))) return candidate;
  }
  return new Date(`${isoLocal}:00+02:00`);
}

function toLocalHHMM(date: Date | undefined): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Calcule l'état lunaire pour une liste d'heures locales ("YYYY-MM-DDTHH:MM").
 */
export function moonForNight(
  lat: number,
  lon: number,
  hoursLocal: string[]
): MoonNight {
  const dates = hoursLocal.map(parisDate);
  const midNight = dates[Math.floor(dates.length / 2)] ?? new Date();

  const illumination = SunCalc.getMoonIllumination(midNight).fraction;

  const hourlyImpact = dates.map((date) => {
    const altitude = SunCalc.getMoonPosition(date, lat, lon).altitude;
    const up = Math.max(0, Math.sin(altitude));
    return illumination * Math.pow(up, MOONLIGHT_MODEL.altitudeExponent);
  });

  const maxImpact = Math.max(0, ...hourlyImpact);
  const { levels } = MOONLIGHT_MODEL;
  const level: MoonLevel =
    maxImpact < levels.low
      ? "none"
      : maxImpact < levels.moderate
        ? "low"
        : maxImpact < levels.high
          ? "moderate"
          : "high";

  // Lever/coucher pertinents pour la nuit : cherchés sur le jour de début et le suivant.
  const startDay = dates[0] ?? midNight;
  const times1 = SunCalc.getMoonTimes(startDay, lat, lon);
  const times2 = SunCalc.getMoonTimes(
    new Date(startDay.getTime() + 24 * 3600 * 1000),
    lat,
    lon
  );
  const windowStart = dates[0]?.getTime() ?? 0;
  const windowEnd = (dates[dates.length - 1]?.getTime() ?? 0) + 3600 * 1000;
  const inWindow = (d: Date | undefined) =>
    d && d.getTime() >= windowStart && d.getTime() <= windowEnd ? d : undefined;

  return {
    illumination: +illumination.toFixed(3),
    riseLocal: toLocalHHMM(inWindow(times1.rise) ?? inWindow(times2.rise)),
    setLocal: toLocalHHMM(inWindow(times1.set) ?? inWindow(times2.set)),
    maxImpact: +maxImpact.toFixed(3),
    level,
    optimal:
      illumination <= MOONLIGHT_MODEL.optimalIllumination || level === "none",
    hourlyImpact,
  };
}
