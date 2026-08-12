import {
  azimuthToCardinal,
  equatorialToHorizontal,
  type CardinalPoint,
} from "@/lib/astro/horizontal";
import { radiantAt, type MeteorShowerEvent } from "@/lib/events/showers";

/**
 * Visibilité d'une pluie de météores en fonction de la hauteur de son radiant.
 *
 * L'IMO calcule le taux zénithal horaire par
 *   ZHR = (cF · N · r^(6.5 − LM)) / (T · sin hR)
 * où hR est la hauteur du radiant. Le taux réellement observé N est donc
 * proportionnel à sin(hR) : c'est cette relation, et non un palier arbitraire,
 * qui est utilisée ici. Sous l'horizon, aucun météore de la pluie n'est
 * observable. L'IMO écarte par ailleurs en pratique les observations dont le
 * radiant est sous 20 degrés environ, seuil retenu ici pour qualifier une
 * période de peu favorable (sans jamais annuler brutalement le facteur).
 *
 * Ce facteur ne dit rien du nombre absolu de météores : il exprime la part de
 * l'activité géométriquement accessible à un instant donné.
 */

export const RADIANT_MODEL = {
  /** En dessous, l'observation est considérée comme peu favorable (usage IMO). */
  lowAltitudeDeg: 20,
  /** Hauteur de regard conseillée, à mi-hauteur du ciel. */
  recommendedViewingAltitudeDeg: 45,
  /**
   * Écart conseillé entre le radiant et le centre du champ de vision.
   * Les recommandations IMO et AMS convergent vers une quarantaine de degrés :
   * les météores proches du radiant paraissent très courts.
   */
  offRadiantDeg: 40,
} as const;

export interface RadiantState {
  altitude: number;
  azimuth: number;
  cardinal: CardinalPoint;
  /** Part de l'activité géométriquement accessible, 0 à 1. */
  factor: number;
  /** Radiant sous l'horizon : la pluie n'est pas observable. */
  belowHorizon: boolean;
  /** Radiant bas : observable, mais nettement moins favorable. */
  low: boolean;
}

export function radiantState(
  shower: MeteorShowerEvent,
  lat: number,
  lon: number,
  date: Date
): RadiantState {
  const { ra, dec } = radiantAt(shower, date);
  const { altitude, azimuth } = equatorialToHorizontal(ra, dec, lat, lon, date);
  const factor = altitude <= 0 ? 0 : Math.sin((altitude * Math.PI) / 180);
  return {
    altitude,
    azimuth,
    cardinal: azimuthToCardinal(azimuth),
    factor,
    belowHorizon: altitude <= 0,
    low: altitude > 0 && altitude < RADIANT_MODEL.lowAltitudeDeg,
  };
}

/**
 * Direction vers laquelle se tourner : le radiant reste dans le champ mais
 * sur le côté, jamais au centre. On décale l'azimut vers le sud, côté où le
 * ciel est le plus dégagé depuis l'hémisphère nord pour un radiant au nord.
 */
export function viewingDirection(radiantAzimuth: number): {
  azimuth: number;
  cardinal: CardinalPoint;
} {
  // Décalage vers le sud : on s'écarte du nord dans le sens qui ouvre le
  // plus grand champ de ciel sombre.
  const offset =
    radiantAzimuth <= 180
      ? RADIANT_MODEL.offRadiantDeg
      : -RADIANT_MODEL.offRadiantDeg;
  const azimuth = ((radiantAzimuth + offset) % 360 + 360) % 360;
  return { azimuth, cardinal: azimuthToCardinal(azimuth) };
}
